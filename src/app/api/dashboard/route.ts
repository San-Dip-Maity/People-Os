import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isErrorResponse,
  mapPrismaError,
  requireApiContext,
} from "@/lib/api-guard";
import { hasPermission } from "@/lib/permissions";

/**
 * Single parallelized summary endpoint for /dashboard
 * (replaces the 3-request client waterfall and synthetic 1243+n headcount).
 */
export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "dashboard:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const today = new Date().toISOString().split("T")[0];
    const canReadAllWorkflows = hasPermission(
      ctx.role,
      "workflows:read:all",
      ctx.session.user.isSuperAdmin
    );

    const canReadPayroll = hasPermission(
      ctx.role,
      "payroll:read",
      ctx.session.user.isSuperAdmin
    );

    const wfWhere = canReadAllWorkflows
      ? { tenantId: ctx.tenantId, status: "PENDING" }
      : { tenantId: ctx.tenantId, status: "PENDING", employee: ctx.userFullName };

    const [
      employeeCount,
      pendingLeaveCount,
      openRequisitionCount,
      pendingWorkflows,
      todayAttendance,
      recentLeaveCount,
      pendingWorkflowCount,
      checkedInToday,
      legalEntities,
      latestPayroll,
    ] = await Promise.all([
      prisma.employee.count({ where: { tenantId: ctx.tenantId } }),
      prisma.leaveRequest.count({ where: { tenantId: ctx.tenantId, status: "PENDING" } }),
      prisma.jobRequisition.count({
        where: { tenantId: ctx.tenantId, status: { not: "CLOSED" } },
      }),
      prisma.workflowItem.findMany({
        where: wfWhere,
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          code: true,
          title: true,
          type: true,
          employee: true,
          details: true,
          entity: true,
          level: true,
          status: true,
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
          date: true,
          checkIn: true,
          checkOut: true,
          totalDuration: true,
          status: true,
        },
      }),
      prisma.leaveRequest.count({ where: { tenantId: ctx.tenantId } }),
      prisma.workflowItem.count({ where: wfWhere }),
      prisma.attendanceRecord.count({
        where: { tenantId: ctx.tenantId, date: today, checkIn: { not: null } },
      }),
      prisma.employee.groupBy({ by: ["legalEntity"], where: { tenantId: ctx.tenantId } }),
      canReadPayroll
        ? prisma.payrollRun.findFirst({
            where: { tenantId: ctx.tenantId },
            orderBy: { createdAt: "desc" },
            select: { cycleName: true, status: true },
          })
        : null,
    ]);

    return NextResponse.json({
      success: true,
      stats: {
        employeeCount,
        pendingLeaveCount,
        openRequisitionCount,
        pendingWorkflowCount,
        checkedInToday,
        legalEntityCount: legalEntities.length,
        totalLeaveRequests: recentLeaveCount,
      },
      tenantName: ctx.session.activeMembership?.tenant.name ?? null,
      canReadPayroll,
      latestPayroll,
      pendingWorkflows,
      todayAttendance: todayAttendance || {
        date: today,
        checkIn: null,
        checkOut: null,
        totalDuration: "00h 00m",
        status: "ABSENT",
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch dashboard summary");
  }
}
