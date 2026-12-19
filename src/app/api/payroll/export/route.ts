import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  isErrorResponse,
  mapPrismaError,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { buildCsv } from "@/lib/url-safety";

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "payroll:export" });
  if (isErrorResponse(ctx)) return ctx;

  const { searchParams } = new URL(req.url);
  const runIdParam = searchParams.get("runId")?.trim();
  if (runIdParam && !z.string().uuid().safeParse(runIdParam).success) {
    return NextResponse.json({ error: "Invalid runId parameter" }, { status: 400 });
  }

  try {
    const run = await prisma.payrollRun.findFirst({
      where: {
        tenantId: ctx.tenantId,
        ...(runIdParam ? { id: runIdParam } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        records: {
          orderBy: { employeeName: "asc" },
          select: {
            employeeName: true,
            legalEntity: true,
            currency: true,
            baseSalary: true,
            allowances: true,
            deductions: true,
            netPayable: true,
          },
        },
      },
    });

    if (!run) {
      return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });
    }

    await writeAuditLog(prisma, {
      tenantId: ctx.tenantId,
      actorId: ctx.userId,
      action: "DOWNLOAD_PAYROLL_EXPORT",
      resource: "PayrollRun",
      resourceId: run.id,
      details: { cycle: run.cycleName, recordCount: run.records.length },
      req,
    });

    const csv = buildCsv(
      [
        "Cycle",
        "Employee Name",
        "Legal Entity",
        "Currency",
        "Base Salary",
        "Allowances",
        "Deductions",
        "Net Payable",
      ],
      run.records.map((r) => [
        run.cycleName,
        r.employeeName,
        r.legalEntity,
        r.currency,
        r.baseSalary.toString(),
        r.allowances.toString(),
        r.deductions.toString(),
        r.netPayable.toString(),
      ])
    );

    const safeCycle = run.cycleName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="payroll-${safeCycle}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to export payroll run");
  }
}
