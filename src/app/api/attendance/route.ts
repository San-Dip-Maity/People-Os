import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getPaginationParams,
  getTrustedClientIp,
  isErrorResponse,
  mapPrismaError,
  nextTenantCode,
  parseJsonBody,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { hasPermission } from "@/lib/permissions";

const attendanceActionSchema = z.object({
  action: z.enum(["clockIn", "clockOut", "regularize"]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  checkIn: z.string().trim().max(20).optional(),
  checkOut: z.string().trim().max(20).optional(),
  reason: z.string().trim().max(300).optional(),
});

function formatDurationMs(diffMs: number): string {
  const totalMinutes = Math.max(0, Math.floor(diffMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m`;
}

function formatUtcTime(date: Date): string {
  return date.toISOString().slice(11, 16) + " UTC";
}

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, {
    anyOfPermissions: ["attendance:read:all", "attendance:read:self"],
  });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const canReadAll = hasPermission(
      ctx.role,
      "attendance:read:all",
      ctx.session.user.isSuperAdmin
    );
    const today = new Date().toISOString().split("T")[0];

    const where = canReadAll
      ? { tenantId: ctx.tenantId }
      : { tenantId: ctx.tenantId, employeeName: ctx.userFullName };

    const [records, todayRecord, totalCount] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          employeeName: true,
          date: true,
          checkIn: true,
          checkOut: true,
          totalDuration: true,
          status: true,
          shift: true,
          createdAt: true,
        },
      }),
      prisma.attendanceRecord.findFirst({
        where: {
          tenantId: ctx.tenantId,
          employeeName: ctx.userFullName,
          date: today,
        },
        select: {
          id: true,
          employeeName: true,
          date: true,
          checkIn: true,
          checkOut: true,
          totalDuration: true,
          status: true,
          shift: true,
        },
      }),
      prisma.attendanceRecord.count({ where }),
    ]);

    return NextResponse.json({
      records,
      totalCount,
      today: todayRecord || {
        date: today,
        checkIn: null,
        checkOut: null,
        totalDuration: "00h 00m",
        status: "ABSENT",
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch attendance");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "attendance:write:self" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, attendanceActionSchema);
  if (parsed.error) return parsed.error;

  const { action, date, checkIn, checkOut, reason } = parsed.data;
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  const nowTime = formatUtcTime(now);
  const ipAddress = getTrustedClientIp(req);

  try {
    if (action === "regularize") {
      if (!date || !reason) {
        return NextResponse.json(
          { error: "Date and reason are required for regularization" },
          { status: 400 }
        );
      }
      const tenantName = ctx.session.activeMembership?.tenant.name || "Organization";
      const wf = await prisma.$transaction(async (tx) => {
        const code = await nextTenantCode(tx, ctx.tenantId, "WF", "WF", 1100, 4);
        const created = await tx.workflowItem.create({
          data: {
            tenantId: ctx.tenantId,
            code,
            title: `Attendance Regularization (${date})`,
            type: "Attendance Regularization",
            employee: ctx.userFullName,
            details: `${checkIn || "N/A"} - ${checkOut || "N/A"} | ${reason}`,
            entity: tenantName,
            level: "L1 Manager Approval",
            sourceType: "AttendanceRecord",
            status: "PENDING",
          },
          select: { id: true, code: true },
        });
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "REGULARIZE_ATTENDANCE",
          resource: "WorkflowItem",
          resourceId: created.id,
          details: { date, code: created.code },
          req,
        });
        return created;
      });

      return NextResponse.json(
        {
          success: true,
          message: `Regularization request ${wf.code} submitted for approval.`,
          workflowCode: wf.code,
        },
        { status: 201 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.attendanceRecord.findFirst({
        where: {
          tenantId: ctx.tenantId,
          employeeName: ctx.userFullName,
          date: today,
        },
      });

      if (action === "clockIn") {
        if (existing) {
          return { kind: "already_clocked_in" as const };
        }
        const linkedEmployee = await tx.employee.findFirst({
          where: {
            tenantId: ctx.tenantId,
            OR: [{ userId: ctx.userId }, { email: ctx.session.user.email }],
          },
          select: { id: true },
        });
        const record = await tx.attendanceRecord.create({
          data: {
            tenantId: ctx.tenantId,
            employeeId: linkedEmployee?.id ?? null,
            employeeName: ctx.userFullName,
            date: today,
            checkIn: nowTime,
            checkInAt: now,
            totalDuration: "00h 00m",
            status: "PRESENT",
            ipAddress,
          },
          select: {
            id: true,
            date: true,
            checkIn: true,
            checkOut: true,
            totalDuration: true,
            status: true,
          },
        });
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "CLOCK_IN",
          resource: "AttendanceRecord",
          resourceId: record.id,
          req,
        });
        return { kind: "ok" as const, record, message: `Clocked in at ${nowTime}.` };
      }

      // action === "clockOut"
      if (!existing) {
        return { kind: "not_clocked_in" as const };
      }
      if (existing.checkOut) {
        return { kind: "already_clocked_out" as const };
      }

      const startMs = existing.checkInAt ? existing.checkInAt.getTime() : now.getTime();
      const totalDuration = formatDurationMs(now.getTime() - startMs);

      const record = await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: { checkOut: nowTime, checkOutAt: now, totalDuration },
        select: {
          id: true,
          date: true,
          checkIn: true,
          checkOut: true,
          totalDuration: true,
          status: true,
        },
      });
      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CLOCK_OUT",
        resource: "AttendanceRecord",
        resourceId: record.id,
        details: { totalDuration },
        req,
      });
      return {
        kind: "ok" as const,
        record,
        message: `Clocked out at ${nowTime}. Total duration: ${totalDuration}.`,
      };
    });

    if (result.kind === "already_clocked_in") {
      return NextResponse.json({ error: "Already clocked in for today" }, { status: 409 });
    }
    if (result.kind === "not_clocked_in") {
      return NextResponse.json({ error: "Cannot clock out before clocking in" }, { status: 409 });
    }
    if (result.kind === "already_clocked_out") {
      return NextResponse.json({ error: "Already clocked out for today" }, { status: 409 });
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      record: result.record,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update attendance");
  }
}
