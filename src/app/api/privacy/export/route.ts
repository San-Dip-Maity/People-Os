import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isErrorResponse,
  mapPrismaError,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * GDPR Art. 15 / Art. 20 Self-Service Personal Data Export (JSON).
 * Returns strictly the authenticated user's own data within the active tenant.
 */
export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "privacy:export" });
  if (isErrorResponse(ctx)) return ctx;

  const limit = checkRateLimit(`privacy-export:${ctx.userId}`, 5, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Export rate limit exceeded. Please wait before requesting another copy." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const [user, employee, leaveRequests, attendanceRecords, timesheets, notifications, acceptances] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: ctx.userId },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            createdAt: true,
            memberships: {
              where: { tenantId: ctx.tenantId },
              select: { role: true, isActive: true, createdAt: true },
            },
          },
        }),
        prisma.employee.findFirst({
          where: {
            tenantId: ctx.tenantId,
            OR: [{ userId: ctx.userId }, { email: ctx.session.user.email }],
          },
          select: {
            code: true,
            name: true,
            email: true,
            phone: true,
            department: true,
            designation: true,
            legalEntity: true,
            workLocation: true,
            employmentType: true,
            status: true,
            joinDate: true,
            manager: true,
            processingRestricted: true,
          },
        }),
        prisma.leaveRequest.findMany({
          where: { tenantId: ctx.tenantId, employeeName: ctx.userFullName },
          orderBy: { createdAt: "desc" },
          select: {
            type: true,
            startDate: true,
            endDate: true,
            daysCount: true,
            status: true,
            createdAt: true,
          },
        }),
        prisma.attendanceRecord.findMany({
          where: { tenantId: ctx.tenantId, employeeName: ctx.userFullName },
          orderBy: { createdAt: "desc" },
          select: {
            date: true,
            checkIn: true,
            checkOut: true,
            totalDuration: true,
            status: true,
          },
        }),
        prisma.timesheet.findMany({
          where: {
            tenantId: ctx.tenantId,
            OR: [{ userId: ctx.userId }, { employeeName: ctx.userFullName }],
          },
          orderBy: { createdAt: "desc" },
          select: {
            weekNumber: true,
            weekRange: true,
            totalHours: true,
            status: true,
          },
        }),
        prisma.notification.findMany({
          where: { tenantId: ctx.tenantId, userId: ctx.userId },
          orderBy: { createdAt: "desc" },
          select: {
            title: true,
            description: true,
            category: true,
            isRead: true,
            createdAt: true,
          },
        }),
        prisma.policyAcceptance.findMany({
          where: { userId: ctx.userId },
          orderBy: { acceptedAt: "desc" },
          select: {
            documentType: true,
            version: true,
            method: true,
            acceptedAt: true,
          },
        }),
      ]);

    await writeAuditLog(prisma, {
      tenantId: ctx.tenantId,
      actorId: ctx.userId,
      action: "EXPORT_PERSONAL_DATA",
      resource: "User",
      resourceId: ctx.userId,
      req,
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      organization: ctx.session.activeMembership?.tenant.name,
      user,
      employee,
      leaveRequests,
      attendanceRecords,
      timesheets,
      notifications,
      policyAcceptances: acceptances,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="peopleos-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to export personal data");
  }
}
