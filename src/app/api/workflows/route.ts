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
import { hasPermission } from "@/lib/permissions";

const patchWorkflowSchema = z.object({
  id: z.string().trim().min(1).max(120),
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, {
    anyOfPermissions: ["workflows:read:all", "workflows:read:self"],
  });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const canReadAll = hasPermission(
      ctx.role,
      "workflows:read:all",
      ctx.session.user.isSuperAdmin
    );

    const where = canReadAll
      ? { tenantId: ctx.tenantId }
      : { tenantId: ctx.tenantId, employee: ctx.userFullName };

    const [workflows, totalCount] = await Promise.all([
      prisma.workflowItem.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          code: true,
          title: true,
          type: true,
          employee: true,
          details: true,
          entity: true,
          level: true,
          sourceType: true,
          sourceId: true,
          status: true,
          approvedBy: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.workflowItem.count({ where }),
    ]);

    return NextResponse.json({ workflows, totalCount });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch workflows");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req, { permission: "workflows:approve" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchWorkflowSchema);
  if (parsed.error) return parsed.error;

  const { id, decision } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.workflowItem.findFirst({
        where: {
          tenantId: ctx.tenantId,
          OR: [{ id }, { code: id }],
        },
        select: { id: true, code: true, status: true, sourceType: true, sourceId: true },
      });

      if (!existing) return { kind: "not_found" as const };
      if (existing.status !== "PENDING") return { kind: "conflict" as const };

      const updatedCount = await tx.workflowItem.updateMany({
        where: { id: existing.id, tenantId: ctx.tenantId, status: "PENDING" },
        data: { status: decision, approvedBy: ctx.userFullName },
      });
      if (updatedCount.count === 0) return { kind: "conflict" as const };

      // Keep linked source record synchronized atomically
      if (existing.sourceType === "LeaveRequest" && existing.sourceId) {
        await tx.leaveRequest.updateMany({
          where: { id: existing.sourceId, tenantId: ctx.tenantId, status: "PENDING" },
          data: { status: decision, approvedBy: ctx.userFullName },
        });
      } else if (existing.sourceType === "Timesheet" && existing.sourceId) {
        await tx.timesheet.updateMany({
          where: { id: existing.sourceId, tenantId: ctx.tenantId, status: "SUBMITTED" },
          data: { status: decision },
        });
      }

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: decision === "APPROVED" ? "APPROVE" : "REJECT",
        resource: "WorkflowItem",
        resourceId: existing.id,
        details: { code: existing.code, decision },
        req,
      });

      const updated = await tx.workflowItem.findFirst({
        where: { id: existing.id, tenantId: ctx.tenantId },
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
          approvedBy: true,
          updatedAt: true,
        },
      });

      return { kind: "ok" as const, updated };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Workflow item not found" }, { status: 404 });
    }
    if (result.kind === "conflict") {
      return NextResponse.json(
        { error: "Workflow item has already been processed" },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Workflow ${result.updated?.code} ${decision.toLowerCase()} successfully.`,
      workflow: result.updated,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update workflow item");
  }
}
