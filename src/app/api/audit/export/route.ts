import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isErrorResponse,
  mapPrismaError,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { buildCsv } from "@/lib/url-safety";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "audit:export" });
  if (isErrorResponse(ctx)) return ctx;

  const limit = checkRateLimit(`audit-export:${ctx.userId}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Audit export rate limit exceeded. Please wait and retry." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action")?.trim();
    const resource = searchParams.get("resource")?.trim();

    const logs = await prisma.auditLog.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(action && action !== "ALL" ? { action } : {}),
        ...(resource && resource !== "ALL" ? { resource } : {}),
      },
      include: {
        actor: { select: { firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
    });

    await writeAuditLog(prisma, {
      tenantId: ctx.tenantId,
      actorId: ctx.userId,
      action: "EXPORT_AUDIT",
      resource: "AuditLog",
      details: { rowCount: logs.length },
      req,
    });

    const csv = buildCsv(
      ["Timestamp (UTC)", "Actor", "Action", "Resource", "Resource ID", "IP Address", "Details"],
      logs.map((log) => [
        log.createdAt.toISOString(),
        log.actor
          ? `${log.actor.firstName} ${log.actor.lastName} <${log.actor.email}>`
          : "System",
        log.action,
        log.resource,
        log.resourceId ?? "",
        log.ipAddress ?? "",
        log.details !== null && log.details !== undefined
          ? JSON.stringify(log.details)
          : "",
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="peopleos-audit-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to export audit logs");
  }
}
