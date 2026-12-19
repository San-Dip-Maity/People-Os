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

const settingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(120)
    .optional(),
  hq: z.string().trim().max(160).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  workWeek: z.array(z.string().trim().max(16)).max(7).optional(),
  entities: z.array(z.string().trim().max(160)).max(50).optional(),
  workLocations: z.array(z.string().trim().max(160)).max(50).optional(),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "settings:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: {
        id: true,
        slug: true,
        name: true,
        isActive: true,
        settings: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            employees: true,
            users: true,
            leaveRequests: true,
            workflowItems: true,
          },
        },
      },
    });

    if (!tenant) {
      return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
    }

    return NextResponse.json({ tenant });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch tenant settings");
  }
}

export async function PUT(req: Request) {
  const ctx = await requireApiContext(req, { permission: "settings:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, settingsSchema);
  if (parsed.error) return parsed.error;

  const { name, ...settingsPayload } = parsed.data;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const currentTenant = await tx.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: { settings: true },
      });

      const existingSettings =
        currentTenant?.settings && typeof currentTenant.settings === "object"
          ? (currentTenant.settings as Record<string, unknown>)
          : {};

      const updatedSettings = {
        ...existingSettings,
        ...settingsPayload,
        updatedAt: new Date().toISOString(),
      };

      const saved = await tx.tenant.update({
        where: { id: ctx.tenantId },
        data: {
          ...(name ? { name } : {}),
          settings: updatedSettings,
        },
        select: {
          id: true,
          slug: true,
          name: true,
          settings: true,
          updatedAt: true,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "UPDATE",
        resource: "TenantSettings",
        resourceId: ctx.tenantId,
        details: { updatedKeys: Object.keys(parsed.data) },
        req,
      });

      return saved;
    });

    return NextResponse.json({
      success: true,
      message: "Tenant settings saved successfully.",
      tenant: updated,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to save tenant settings");
  }
}
