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
    ]);

    return NextResponse.json({
      success: true,
      stats: {
        employeeCount,
        pendingLeaveCount,
        openRequisitionCount,
        pendingWorkflowCount: pendingWorkflows.length,
        totalLeaveRequests: recentLeaveCount,
      },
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
