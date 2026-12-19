import { NextResponse } from "next/server";
import { z } from "zod";
import { rotateSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getTrustedClientIp,
  getUserAgent,
  isErrorResponse,
  mapPrismaError,
  parseJsonBody,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { checkRateLimit } from "@/lib/rate-limit";

const switchTenantSchema = z.object({
  tenantId: z.string().uuid("Valid tenant ID is required"),
});

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "tenant:switch" });
  if (isErrorResponse(ctx)) return ctx;

  const limit = checkRateLimit(`switch-tenant:${ctx.userId}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many organization switches. Please wait and retry." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const parsed = await parseJsonBody(req, switchTenantSchema);
  if (parsed.error) return parsed.error;

  const { tenantId: targetTenantId } = parsed.data;

  const membership = ctx.session.user.memberships.find(
    (m) => m.tenantId === targetTenantId && m.tenant.isActive
  );

  if (!membership) {
    return NextResponse.json(
      { error: "You do not have active access to the requested organization" },
      { status: 403 }
    );
  }

  try {
    await rotateSession(ctx.session.id, ctx.userId, {
      activeTenantId: targetTenantId,
      ipAddress: getTrustedClientIp(req),
      userAgent: getUserAgent(req),
    });

    await writeAuditLog(prisma, {
      tenantId: targetTenantId,
      actorId: ctx.userId,
      action: "SWITCH_TENANT",
      resource: "Session",
      resourceId: ctx.session.id,
      details: { previousTenantId: ctx.tenantId, targetTenantId },
      req,
    });

    return NextResponse.json({
      success: true,
      activeTenant: {
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
        role: membership.role,
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to switch organization");
  }
}
