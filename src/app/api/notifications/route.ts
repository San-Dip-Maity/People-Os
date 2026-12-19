import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getPaginationParams,
  isErrorResponse,
  mapPrismaError,
  parseJsonBody,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { sanitizeSafeLink } from "@/lib/url-safety";

const CATEGORY_ENUM = z.enum(["APPROVALS", "SYSTEM", "PAYROLL", "COMPLIANCE"]);

const createNotificationSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(500),
  category: CATEGORY_ENUM.optional().default("SYSTEM"),
  link: z.string().trim().max(500).optional().nullable(),
  userId: z.string().uuid().optional().nullable(),
});

const patchNotificationSchema = z.object({
  id: z.string().uuid().optional(),
  all: z.boolean().optional(),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "notifications:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const rawCategory = searchParams.get("category")?.trim().toUpperCase();
    const parsedCategory =
      rawCategory && rawCategory !== "ALL"
        ? CATEGORY_ENUM.safeParse(rawCategory)
        : null;

    if (parsedCategory && !parsedCategory.success) {
      return NextResponse.json({ error: "Invalid notification category" }, { status: 400 });
    }

    const baseWhere = {
      tenantId: ctx.tenantId,
      OR: [{ userId: null }, { userId: ctx.userId }],
    };

    const listWhere = {
      ...baseWhere,
      ...(parsedCategory?.success ? { category: parsedCategory.data } : {}),
    };

    const [notifications, unreadCount, totalCount] = await Promise.all([
      prisma.notification.findMany({
        where: listWhere,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          isRead: true,
          link: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { ...baseWhere, isRead: false },
      }),
      prisma.notification.count({ where: listWhere }),
    ]);

    return NextResponse.json({
      success: true,
      notifications,
      unreadCount,
      totalCount,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch notifications");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req, { permission: "notifications:read" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchNotificationSchema);
  if (parsed.error) return parsed.error;

  const { id, all } = parsed.data;

  try {
    if (all) {
      const result = await prisma.notification.updateMany({
        where: {
          tenantId: ctx.tenantId,
          isRead: false,
          OR: [{ userId: null }, { userId: ctx.userId }],
        },
        data: { isRead: true },
      });

      return NextResponse.json({
        success: true,
        updatedCount: result.count,
        message: "All notifications marked as read.",
      });
    }

    if (id) {
      // Tenant + ownership scoped update prevents cross-tenant/cross-user IDOR
      const result = await prisma.notification.updateMany({
        where: {
          id,
          tenantId: ctx.tenantId,
          OR: [{ userId: null }, { userId: ctx.userId }],
        },
        data: { isRead: true },
      });

      if (result.count === 0) {
        return NextResponse.json({ error: "Notification not found" }, { status: 404 });
      }

      const notification = await prisma.notification.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          isRead: true,
          link: true,
          createdAt: true,
        },
      });

      return NextResponse.json({
        success: true,
        notification,
      });
    }

    return NextResponse.json({ error: "ID or all flag required" }, { status: 400 });
  } catch (error) {
    return mapPrismaError(error, "Failed to update notification");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "notifications:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createNotificationSchema);
  if (parsed.error) return parsed.error;

  const { title, description, category, link, userId } = parsed.data;
  const safeLink = link ? sanitizeSafeLink(link) : null;
  if (link && !safeLink) {
    return NextResponse.json(
      { error: "Link must be a relative path or an https:// URL" },
      { status: 400 }
    );
  }

  try {
    const notification = await prisma.$transaction(async (tx) => {
      if (userId) {
        const targetMember = await tx.userMembership.findUnique({
          where: { tenantId_userId: { tenantId: ctx.tenantId, userId } },
          select: { id: true },
        });
        if (!targetMember) {
          throw Object.assign(new Error("Target user not in tenant"), { code: "P2025" });
        }
      }

      const created = await tx.notification.create({
        data: {
          tenantId: ctx.tenantId,
          userId: userId ?? null,
          title,
          description,
          category,
          link: safeLink,
          isRead: false,
        },
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          isRead: true,
          link: true,
          createdAt: true,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CREATE_NOTIFICATION",
        resource: "Notification",
        resourceId: created.id,
        details: { category, targeted: Boolean(userId) },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        notification,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to create notification");
  }
}
