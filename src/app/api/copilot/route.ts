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

const copilotQuerySchema = z.object({
  query: z.string().trim().min(1, "Query is required").max(500, "Query cannot exceed 500 characters"),
});

/**
 * Rule-based HR assistant backed strictly by live tenant-scoped Prisma counts.
 * External LLM integration requires DPA, DPIA, and PII redaction prior to enablement.
 */
export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "copilot:use" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, copilotQuerySchema);
  if (parsed.error) return parsed.error;

  const lower = parsed.data.query.toLowerCase();
  const tenantName = ctx.session.activeMembership?.tenant.name || "your organization";

  try {
    let responseText = "";
    let intent = "general";

    if (lower.includes("leave") || lower.includes("balance") || lower.includes("vacation")) {
      intent = "leave_summary";
      const [pending, approved] = await Promise.all([
        prisma.leaveRequest.count({ where: { tenantId: ctx.tenantId, status: "PENDING" } }),
        prisma.leaveRequest.count({ where: { tenantId: ctx.tenantId, status: "APPROVED" } }),
      ]);
      responseText = `Live leave summary for ${tenantName}: ${pending} pending leave request(s) awaiting review and ${approved} approved request(s) recorded. Visit Leave Management to submit or review requests.`;
    } else if (lower.includes("attendance") || lower.includes("clock") || lower.includes("late")) {
      intent = "attendance_summary";
      const today = new Date().toISOString().split("T")[0];
      const countToday = await prisma.attendanceRecord.count({
        where: { tenantId: ctx.tenantId, date: today },
      });
      responseText = `There are ${countToday} attendance check-in record(s) logged today (${today}) in ${tenantName}. Use Attendance & Shifts to clock in/out or submit a regularization request.`;
    } else if (lower.includes("employee") || lower.includes("headcount") || lower.includes("team")) {
      intent = "headcount_summary";
      const [total, active, probation] = await Promise.all([
        prisma.employee.count({ where: { tenantId: ctx.tenantId } }),
        prisma.employee.count({ where: { tenantId: ctx.tenantId, status: "ACTIVE" } }),
        prisma.employee.count({ where: { tenantId: ctx.tenantId, status: "PROBATION" } }),
      ]);
      responseText = `${tenantName} currently has ${total} employee record(s): ${active} active and ${probation} in probation.`;
    } else if (lower.includes("workflow") || lower.includes("approval") || lower.includes("pending")) {
      intent = "workflow_summary";
      const pendingWf = await prisma.workflowItem.count({
        where: { tenantId: ctx.tenantId, status: "PENDING" },
      });
      responseText = `There are ${pendingWf} pending approval item(s) in the workflow queue for ${tenantName}.`;
    } else {
      intent = "help";
      const [empCount, wfCount, holidayCount] = await Promise.all([
        prisma.employee.count({ where: { tenantId: ctx.tenantId } }),
        prisma.workflowItem.count({ where: { tenantId: ctx.tenantId, status: "PENDING" } }),
        prisma.holiday.count({ where: { tenantId: ctx.tenantId } }),
      ]);
      responseText = `I am the PeopleOS live-data HR assistant (rule-based preview; no external LLM connected). For ${tenantName}: ${empCount} employees, ${wfCount} pending approvals, and ${holidayCount} holiday entries. Ask about headcount, leave, attendance, or pending approvals.`;
    }

    // Store intent enum only — never duplicate free-text prompts that may contain PII
    await writeAuditLog(prisma, {
      tenantId: ctx.tenantId,
      actorId: ctx.userId,
      action: "AI_COPILOT_QUERY",
      resource: "Copilot",
      details: { intent },
      req,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      mode: "rule-based-preview",
      reply: responseText,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to process assistant query");
  }
}
