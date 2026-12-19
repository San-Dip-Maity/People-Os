import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getPaginationParams,
  isErrorResponse,
  mapPrismaError,
  nextTenantCode,
  parseJsonBody,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { hasPermission } from "@/lib/permissions";

const createTimesheetSchema = z.object({
  weekNumber: z.number().int().min(1).max(53).optional(),
  weekRange: z.string().trim().min(3).max(80).optional(),
  totalHours: z.number().finite().min(0.5).max(168).optional().default(40),
  reviewer: z.string().trim().max(120).optional(),
});

const patchTimesheetSchema = z.object({
  id: z.string().uuid("Valid timesheet ID is required"),
  decision: z.enum(["APPROVED", "REJECTED"]),
});

function getIsoWeekNumber(date: Date): number {
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, {
    anyOfPermissions: ["timesheets:read:all", "timesheets:read:self"],
  });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const canReadAll = hasPermission(
      ctx.role,
      "timesheets:read:all",
      ctx.session.user.isSuperAdmin
    );

    const where = canReadAll
      ? { tenantId: ctx.tenantId }
      : { tenantId: ctx.tenantId, OR: [{ userId: ctx.userId }, { employeeName: ctx.userFullName }] };

    const [timesheets, totalCount] = await Promise.all([
      prisma.timesheet.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          employeeName: true,
          weekNumber: true,
          weekRange: true,
          totalHours: true,
          status: true,
          reviewer: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.timesheet.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      timesheets,
      totalCount,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch timesheets");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "timesheets:create" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createTimesheetSchema);
  if (parsed.error) return parsed.error;

  const now = new Date();
  const weekNumber = parsed.data.weekNumber ?? getIsoWeekNumber(now);
  const weekRange = parsed.data.weekRange ?? `Week ${weekNumber}, ${now.getUTCFullYear()}`;
  const totalHours = parsed.data.totalHours;
  const tenantName = ctx.session.activeMembership?.tenant.name || "Organization";

  try {
    const { timesheet, wfCode } = await prisma.$transaction(async (tx) => {
      const code = await nextTenantCode(tx, ctx.tenantId, "WF", "WF", 1100, 4);

      const workflowItem = await tx.workflowItem.create({
        data: {
          tenantId: ctx.tenantId,
          code,
          title: `Timesheet Review (Week ${weekNumber})`,
          type: "Timesheet Approval",
          employee: ctx.userFullName,
          details: `${totalHours} billable hours (${weekRange})`,
          entity: tenantName,
          level: "L1 Manager Approval",
          sourceType: "Timesheet",
          status: "PENDING",
        },
        select: { id: true, code: true },
      });

      const created = await tx.timesheet.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          workflowItemId: workflowItem.id,
          employeeName: ctx.userFullName,
          weekNumber,
          weekRange,
          totalHours,
          status: "SUBMITTED",
          reviewer: parsed.data.reviewer || "Reporting Manager",
        },
        select: {
          id: true,
          employeeName: true,
          weekNumber: true,
          weekRange: true,
          totalHours: true,
          status: true,
          reviewer: true,
          createdAt: true,
        },
      });

      await tx.workflowItem.update({
        where: { id: workflowItem.id },
        data: { sourceId: created.id },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "SUBMIT_TIMESHEET",
        resource: "Timesheet",
        resourceId: created.id,
        details: { weekNumber, totalHours, wfCode: workflowItem.code },
        req,
      });

      return { timesheet: created, wfCode: workflowItem.code };
    });

    return NextResponse.json(
      {
        success: true,
        message: `Weekly timesheet (${timesheet.totalHours}h) submitted for review. Created approval item ${wfCode}.`,
        timesheet,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to submit timesheet");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req, { permission: "timesheets:approve" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchTimesheetSchema);
  if (parsed.error) return parsed.error;

  const { id, decision } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.timesheet.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: { id: true, status: true, userId: true, workflowItemId: true },
      });

      if (!existing) {
        return { kind: "not_found" as const };
      }

      if (existing.status !== "SUBMITTED") {
        return { kind: "conflict" as const };
      }

      const updated = await tx.timesheet.updateMany({
        where: { id, tenantId: ctx.tenantId, status: "SUBMITTED" },
        data: { status: decision },
      });

      if (updated.count === 0) {
        return { kind: "conflict" as const };
      }

      if (existing.workflowItemId) {
        await tx.workflowItem.updateMany({
          where: { id: existing.workflowItemId, tenantId: ctx.tenantId, status: "PENDING" },
          data: { status: decision, approvedBy: ctx.userFullName },
        });
      }

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: decision === "APPROVED" ? "APPROVE_TIMESHEET" : "REJECT_TIMESHEET",
        resource: "Timesheet",
        resourceId: id,
        details: { decision },
        req,
      });

      const timesheet = await tx.timesheet.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          employeeName: true,
          weekNumber: true,
          weekRange: true,
          totalHours: true,
          status: true,
          reviewer: true,
          updatedAt: true,
        },
      });

      return { kind: "ok" as const, timesheet };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Timesheet not found" }, { status: 404 });
    }
    if (result.kind === "conflict") {
      return NextResponse.json(
        { error: "Timesheet has already been decided" },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      timesheet: result.timesheet,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update timesheet");
  }
}
