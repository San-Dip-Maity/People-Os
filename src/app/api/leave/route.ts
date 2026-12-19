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

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00Z`)), "Invalid calendar date");

const createLeaveSchema = z.object({
  employeeName: z.string().trim().min(1).max(120).optional(),
  department: z.string().trim().min(1).max(120).optional(),
  type: z.enum(["Annual Leave", "Sick Leave", "Casual Leave", "Remote Work"]),
  startDate: isoDate,
  endDate: isoDate,
  reason: z.string().trim().max(500).optional(),
  medicalCertProvided: z.boolean().optional().default(false),
});

const patchLeaveSchema = z.object({
  id: z.string().uuid("Valid leave request ID is required"),
  decision: z.enum(["APPROVED", "REJECTED", "CANCELLED"]),
  decisionNotes: z.string().trim().max(500).optional(),
});

function calculateCalendarDays(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  const diff = Math.floor((end - start) / 86_400_000) + 1;
  return Math.max(1, diff);
}

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, {
    anyOfPermissions: ["leave:read:all", "leave:read:self"],
  });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const canReadAll = hasPermission(
      ctx.role,
      "leave:read:all",
      ctx.session.user.isSuperAdmin
    );

    const where = canReadAll
      ? { tenantId: ctx.tenantId }
      : { tenantId: ctx.tenantId, employeeName: ctx.userFullName };

    const [leaveRequests, totalCount] = await Promise.all([
      prisma.leaveRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          employeeId: true,
          employeeName: true,
          department: true,
          type: true,
          startDate: true,
          endDate: true,
          daysCount: true,
          medicalCertProvided: true,
          // Art. 9 minimization: only return reason/decisionNotes to privileged readers
          reason: canReadAll,
          decisionNotes: canReadAll,
          status: true,
          approvedBy: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.leaveRequest.count({ where }),
    ]);

    return NextResponse.json({ leaveRequests, totalCount });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch leave requests");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "leave:create" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createLeaveSchema);
  if (parsed.error) return parsed.error;

  const { type, startDate, endDate, reason, medicalCertProvided } = parsed.data;
  if (Date.parse(`${startDate}T00:00:00Z`) > Date.parse(`${endDate}T00:00:00Z`)) {
    return NextResponse.json(
      { error: "Start date cannot be after end date" },
      { status: 400 }
    );
  }

  // Only HR/admin roles may submit leave on behalf of another employee
  const canCreateForOthers = hasPermission(
    ctx.role,
    "employees:write",
    ctx.session.user.isSuperAdmin
  );
  const employeeName = canCreateForOthers && parsed.data.employeeName
    ? parsed.data.employeeName
    : ctx.userFullName;
  const department = canCreateForOthers && parsed.data.department
    ? parsed.data.department
    : "General";
  const daysCount = calculateCalendarDays(startDate, endDate);
  const tenantName = ctx.session.activeMembership?.tenant.name || "Organization";

  // GDPR Art. 9 minimization: do not force/retain clinical text on Sick Leave
  const storedReason =
    type === "Sick Leave" ? null : reason?.trim() || null;

  try {
    const leaveRequest = await prisma.$transaction(async (tx) => {
      const wfCode = await nextTenantCode(tx, ctx.tenantId, "WF", "WF", 1100, 4);

      const workflowItem = await tx.workflowItem.create({
        data: {
          tenantId: ctx.tenantId,
          code: wfCode,
          title: `${type} Request`,
          type,
          employee: employeeName,
          details: `${daysCount} day(s) (${startDate} to ${endDate})`,
          entity: tenantName,
          level: "L1 Manager Approval",
          sourceType: "LeaveRequest",
          status: "PENDING",
        },
        select: { id: true, code: true },
      });

      const linkedEmployee = await tx.employee.findFirst({
        where: {
          tenantId: ctx.tenantId,
          OR: [{ userId: ctx.userId }, { email: ctx.session.user.email }],
        },
        select: { id: true, department: true },
      });

      const created = await tx.leaveRequest.create({
        data: {
          tenantId: ctx.tenantId,
          employeeId: canCreateForOthers ? null : linkedEmployee?.id ?? null,
          workflowItemId: workflowItem.id,
          employeeName,
          department:
            canCreateForOthers && parsed.data.department
              ? parsed.data.department
              : linkedEmployee?.department || department,
          type,
          startDate,
          endDate,
          daysCount,
          reason: storedReason,
          medicalCertProvided: type === "Sick Leave" ? medicalCertProvided : false,
          status: "PENDING",
        },
        select: {
          id: true,
          employeeName: true,
          department: true,
          type: true,
          startDate: true,
          endDate: true,
          daysCount: true,
          medicalCertProvided: true,
          status: true,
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
        action: "CREATE",
        resource: "LeaveRequest",
        resourceId: created.id,
        details: { type, daysCount, startDate, endDate, wfCode: workflowItem.code },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Leave application for ${daysCount} day(s) submitted successfully.`,
        leaveRequest,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to submit leave request");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req);
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchLeaveSchema);
  if (parsed.error) return parsed.error;

  const { id, decision, decisionNotes } = parsed.data;
  const isApprover = hasPermission(
    ctx.role,
    "leave:approve",
    ctx.session.user.isSuperAdmin
  );

  if (decision !== "CANCELLED" && !isApprover) {
    return NextResponse.json(
      { error: "Insufficient permissions to approve or reject leave requests" },
      { status: 403 }
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.leaveRequest.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          status: true,
          employeeName: true,
          workflowItemId: true,
        },
      });

      if (!existing) return { kind: "not_found" as const };

      if (decision === "CANCELLED" && !isApprover && existing.employeeName !== ctx.userFullName) {
        return { kind: "forbidden" as const };
      }

      if (existing.status !== "PENDING") {
        return { kind: "conflict" as const };
      }

      const updatedCount = await tx.leaveRequest.updateMany({
        where: { id, tenantId: ctx.tenantId, status: "PENDING" },
        data: {
          status: decision,
          approvedBy: ctx.userFullName,
          decisionNotes: decisionNotes || null,
        },
      });

      if (updatedCount.count === 0) {
        return { kind: "conflict" as const };
      }

      if (existing.workflowItemId) {
        await tx.workflowItem.updateMany({
          where: { id: existing.workflowItemId, tenantId: ctx.tenantId, status: "PENDING" },
          data: {
            status: decision === "CANCELLED" ? "REJECTED" : decision,
            approvedBy: ctx.userFullName,
          },
        });
      }

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: decision === "APPROVED" ? "APPROVE" : decision === "CANCELLED" ? "CANCEL" : "REJECT",
        resource: "LeaveRequest",
        resourceId: id,
        details: { decision },
        req,
      });

      const leaveRequest = await tx.leaveRequest.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          employeeName: true,
          department: true,
          type: true,
          startDate: true,
          endDate: true,
          daysCount: true,
          status: true,
          approvedBy: true,
          updatedAt: true,
        },
      });

      return { kind: "ok" as const, leaveRequest };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
    }
    if (result.kind === "forbidden") {
      return NextResponse.json({ error: "Cannot cancel another employee's leave request" }, { status: 403 });
    }
    if (result.kind === "conflict") {
      return NextResponse.json({ error: "Leave request has already been processed" }, { status: 409 });
    }

    return NextResponse.json({
      success: true,
      message: `Leave request ${decision.toLowerCase()} successfully.`,
      leaveRequest: result.leaveRequest,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update leave request");
  }
}
