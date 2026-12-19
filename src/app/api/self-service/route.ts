import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  isErrorResponse,
  mapPrismaError,
  nextTenantCode,
  parseJsonBody,
  requireApiContext,
  writeAuditLog,
} from "@/lib/api-guard";

const selfServiceRequestSchema = z.object({
  category: z.enum([
    "Salary Certificate",
    "NOC Letter",
    "Employment Verification",
    "Expense Reimbursement",
    "Air Entitlement Claim",
    "General HR Inquiry",
  ]),
  details: z.string().trim().min(5).max(500),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "self_service:use" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const [employee, leaveHistory, attendanceLogs] = await Promise.all([
      prisma.employee.findFirst({
        where: {
          tenantId: ctx.tenantId,
          OR: [{ userId: ctx.userId }, { email: ctx.session.user.email }],
        },
        select: {
          id: true,
          code: true,
          name: true,
          email: true,
          department: true,
          designation: true,
          legalEntity: true,
          workLocation: true,
          employmentType: true,
          status: true,
          joinDate: true,
          manager: true,
        },
      }),
      prisma.leaveRequest.findMany({
        where: { tenantId: ctx.tenantId, employeeName: ctx.userFullName },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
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
        take: 10,
        select: {
          id: true,
          date: true,
          checkIn: true,
          checkOut: true,
          totalDuration: true,
          status: true,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      profile: employee || {
        name: ctx.userFullName,
        email: ctx.session.user.email,
        code: null,
        designation: ctx.role,
        department: null,
        legalEntity: ctx.session.activeMembership?.tenant.name || "Organization",
        workLocation: null,
        status: "ACTIVE",
        joinDate: null,
      },
      leaveHistory,
      attendanceLogs,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch self-service data");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "self_service:use" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, selfServiceRequestSchema);
  if (parsed.error) return parsed.error;

  const { category, details } = parsed.data;
  const tenantName = ctx.session.activeMembership?.tenant.name || "Organization";

  try {
    const wf = await prisma.$transaction(async (tx) => {
      const code = await nextTenantCode(tx, ctx.tenantId, "WF", "WF", 1100, 4);

      const created = await tx.workflowItem.create({
        data: {
          tenantId: ctx.tenantId,
          code,
          title: `HR Request: ${category}`,
          type: category,
          employee: ctx.userFullName,
          details,
          entity: tenantName,
          level: "HR Operations",
          sourceType: "SelfService",
          status: "PENDING",
        },
        select: { id: true, code: true, title: true, status: true, createdAt: true },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "SELF_SERVICE_REQUEST",
        resource: "WorkflowItem",
        resourceId: created.id,
        details: { category, code: created.code },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Your ${category} request (${wf.code}) has been routed to HR.`,
        workflow: wf,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to submit self-service request");
  }
}
