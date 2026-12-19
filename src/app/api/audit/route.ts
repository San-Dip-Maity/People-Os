import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getPaginationParams,
  isErrorResponse,
  mapPrismaError,
  requireApiContext,
} from "@/lib/api-guard";

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "audit:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const action = searchParams.get("action")?.trim();
    const resource = searchParams.get("resource")?.trim();

    const where = {
      tenantId: ctx.tenantId,
      ...(action && action !== "ALL" ? { action } : {}),
      ...(resource && resource !== "ALL" ? { resource } : {}),
    };

    const [auditLogs, totalCount] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          actor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const formatted = auditLogs.map((log) => ({
      id: log.id,
      actor: log.actor
        ? `${log.actor.firstName} ${log.actor.lastName} (${log.actor.email})`
        : "System Background / API",
      action: log.action,
      resource: log.resourceId
        ? `${log.resource} (${log.resourceId.slice(0, 8)})`
        : log.resource,
      details:
        log.details !== null && log.details !== undefined
          ? typeof log.details === "object"
            ? JSON.stringify(log.details)
            : String(log.details)
          : "Action executed",
      ip: log.ipAddress || "Internal RPC",
      time: log.createdAt.toISOString().replace("T", " ").slice(0, 19) + " UTC",
      badge:
        log.action.includes("APPROV") || log.action === "LOGIN"
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
          : log.action.includes("REJECT") ||
              log.action.includes("DELETE") ||
              log.action.includes("FAILED")
            ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
            : log.action.includes("AI") || log.action.includes("COPILOT")
              ? "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300"
              : "bg-[#B9E4E8] text-[#071B2B]",
    }));

    return NextResponse.json({
      success: true,
      logs: formatted,
      totalCount,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch audit logs");
  }
}

/**
 * Audit entries must be generated server-side by authorized domain operations.
 * Direct client-driven audit log creation is disallowed to protect trail integrity.
 */
export async function POST() {
  return NextResponse.json(
    { error: "Direct client creation of audit records is disabled" },
    { status: 405 }
  );
}
