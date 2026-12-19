import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  isErrorResponse,
  mapPrismaError,
  parseJsonBody,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";

const payrollActionSchema = z.object({
  action: z.enum(["lock", "unlock", "export"]),
  runId: z.string().uuid().optional(),
});

function formatDecimal(val: { toString(): string } | string | number): string {
  return val.toString();
}

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "payroll:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const payrollRun = await prisma.payrollRun.findFirst({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: "desc" },
      include: {
        records: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            employeeId: true,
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

    if (!payrollRun) {
      return NextResponse.json({ success: true, payrollRun: null });
    }

    return NextResponse.json({
      success: true,
      payrollRun: {
        ...payrollRun,
        grossAmount: formatDecimal(payrollRun.grossAmount),
        statutoryDeductions: formatDecimal(payrollRun.statutoryDeductions),
        netAmount: formatDecimal(payrollRun.netAmount),
        records: payrollRun.records.map((r) => ({
          ...r,
          baseSalary: formatDecimal(r.baseSalary),
          allowances: formatDecimal(r.allowances),
          deductions: formatDecimal(r.deductions),
          netPayable: formatDecimal(r.netPayable),
        })),
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch payroll data");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, {
    anyOfPermissions: ["payroll:manage", "payroll:export"],
  });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, payrollActionSchema);
  if (parsed.error) return parsed.error;

  const { action, runId } = parsed.data;

  try {
    const targetRun = await prisma.payrollRun.findFirst({
      where: {
        tenantId: ctx.tenantId,
        ...(runId ? { id: runId } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, cycleName: true, status: true, locked: true },
    });

    if (!targetRun) {
      return NextResponse.json({ error: "No active payroll run found" }, { status: 404 });
    }

    if (action === "export") {
      await writeAuditLog(prisma, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "EXPORT_WPS",
        resource: "PayrollRun",
        resourceId: targetRun.id,
        details: { format: "CSV", cycle: targetRun.cycleName },
        req,
      });

      return NextResponse.json({
        success: true,
        message: "Payroll export authorized and ready for download.",
        downloadUrl: `/api/payroll/export?runId=${encodeURIComponent(targetRun.id)}`,
      });
    }

    // lock / unlock require payroll:manage
    if (action === "lock") {
      if (targetRun.status === "PAID") {
        return NextResponse.json(
          { error: "Paid payroll runs cannot be modified" },
          { status: 409 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.payrollRun.updateMany({
          where: { id: targetRun.id, tenantId: ctx.tenantId, locked: false },
          data: {
            locked: true,
            status: "FINALIZED",
            lockedAt: new Date(),
            lockedBy: ctx.userFullName,
          },
        });
        if (res.count === 0) return null;

        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "LOCK_PAYROLL",
          resource: "PayrollRun",
          resourceId: targetRun.id,
          details: { cycle: targetRun.cycleName, status: "FINALIZED" },
          req,
        });

        return tx.payrollRun.findFirst({
          where: { id: targetRun.id, tenantId: ctx.tenantId },
          include: { records: { orderBy: { createdAt: "asc" } } },
        });
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Payroll run is already locked" },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `${targetRun.cycleName} cycle finalized and locked for disbursement.`,
        payrollRun: {
          ...updated,
          grossAmount: formatDecimal(updated.grossAmount),
          statutoryDeductions: formatDecimal(updated.statutoryDeductions),
          netAmount: formatDecimal(updated.netAmount),
          records: updated.records.map((r) => ({
            ...r,
            baseSalary: formatDecimal(r.baseSalary),
            allowances: formatDecimal(r.allowances),
            deductions: formatDecimal(r.deductions),
            netPayable: formatDecimal(r.netPayable),
          })),
        },
      });
    }

    // action === "unlock"
    if (targetRun.status === "PAID") {
      return NextResponse.json(
        { error: "Paid payroll runs cannot be reopened" },
        { status: 409 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.payrollRun.updateMany({
        where: {
          id: targetRun.id,
          tenantId: ctx.tenantId,
          locked: true,
          status: { not: "PAID" },
        },
        data: {
          locked: false,
          status: "PREVIEW",
          lockedAt: null,
          lockedBy: null,
        },
      });
      if (res.count === 0) return null;

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "UNLOCK_PAYROLL",
        resource: "PayrollRun",
        resourceId: targetRun.id,
        details: { cycle: targetRun.cycleName, status: "PREVIEW" },
        req,
      });

      return tx.payrollRun.findFirst({
        where: { id: targetRun.id, tenantId: ctx.tenantId },
        include: { records: { orderBy: { createdAt: "asc" } } },
      });
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Payroll run is not currently locked" },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `${targetRun.cycleName} cycle reopened for adjustments.`,
      payrollRun: {
        ...updated,
        grossAmount: formatDecimal(updated.grossAmount),
        statutoryDeductions: formatDecimal(updated.statutoryDeductions),
        netAmount: formatDecimal(updated.netAmount),
        records: updated.records.map((r) => ({
          ...r,
          baseSalary: formatDecimal(r.baseSalary),
          allowances: formatDecimal(r.allowances),
          deductions: formatDecimal(r.deductions),
          netPayable: formatDecimal(r.netPayable),
        })),
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update payroll run");
  }
}
