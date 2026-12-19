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

const REQ_STATUS = z.enum(["DRAFT", "PUBLISHED", "INTERVIEWING", "CLOSED"]);

const createRequisitionSchema = z.object({
  title: z.string().trim().min(2).max(160),
  department: z.string().trim().min(1).max(120),
  legalEntity: z.string().trim().min(1).max(160),
  workLocation: z.string().trim().min(1).max(160).optional().default("Global / Remote"),
});

const patchRequisitionSchema = z.object({
  id: z.string().uuid("Valid requisition ID is required"),
  status: REQ_STATUS,
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "recruitment:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);

    const [requisitions, activeOpenings, interviewingCount, aggregate, totalCount] =
      await Promise.all([
        prisma.jobRequisition.findMany({
          where: { tenantId: ctx.tenantId },
          orderBy: { createdAt: "desc" },
          take,
          skip,
          select: {
            id: true,
            code: true,
            title: true,
            department: true,
            legalEntity: true,
            workLocation: true,
            applicantsCount: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.jobRequisition.count({
          where: { tenantId: ctx.tenantId, status: { not: "CLOSED" } },
        }),
        prisma.jobRequisition.count({
          where: { tenantId: ctx.tenantId, status: "INTERVIEWING" },
        }),
        prisma.jobRequisition.aggregate({
          where: { tenantId: ctx.tenantId },
          _sum: { applicantsCount: true },
        }),
        prisma.jobRequisition.count({ where: { tenantId: ctx.tenantId } }),
      ]);

    return NextResponse.json({
      success: true,
      requisitions,
      totalCount,
      stats: {
        activeOpenings,
        candidatesInPipeline: aggregate._sum.applicantsCount ?? 0,
        interviewsScheduled: interviewingCount,
        offersPending: 0,
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch recruitment data");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "recruitment:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createRequisitionSchema);
  if (parsed.error) return parsed.error;

  const { title, department, legalEntity, workLocation } = parsed.data;

  try {
    const requisition = await prisma.$transaction(async (tx) => {
      const code = await nextTenantCode(tx, ctx.tenantId, "REQ", "REQ", 101, 4);

      const created = await tx.jobRequisition.create({
        data: {
          tenantId: ctx.tenantId,
          code,
          title,
          department,
          legalEntity,
          workLocation,
          applicantsCount: 0,
          status: "PUBLISHED",
        },
        select: {
          id: true,
          code: true,
          title: true,
          department: true,
          legalEntity: true,
          workLocation: true,
          applicantsCount: true,
          status: true,
          createdAt: true,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CREATE_REQUISITION",
        resource: "JobRequisition",
        resourceId: created.id,
        details: { code, department },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Job requisition ${requisition.code} created and published.`,
        requisition,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to create job requisition");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req, { permission: "recruitment:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchRequisitionSchema);
  if (parsed.error) return parsed.error;

  const { id, status } = parsed.data;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // Tenant-scoped update prevents cross-tenant IDOR
      const res = await tx.jobRequisition.updateMany({
        where: { id, tenantId: ctx.tenantId },
        data: { status },
      });

      if (res.count === 0) return null;

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "UPDATE_REQUISITION",
        resource: "JobRequisition",
        resourceId: id,
        details: { status },
        req,
      });

      return tx.jobRequisition.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          code: true,
          title: true,
          department: true,
          legalEntity: true,
          workLocation: true,
          applicantsCount: true,
          status: true,
          updatedAt: true,
        },
      });
    });

    if (!updated) {
      return NextResponse.json({ error: "Requisition not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      requisition: updated,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update requisition");
  }
}
