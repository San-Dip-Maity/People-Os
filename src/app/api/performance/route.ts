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

const GOAL_STATUS = z.enum(["ON_TRACK", "AT_RISK", "BEHIND", "COMPLETED"]);
const GOAL_CATEGORY = z.enum(["COMPANY", "DEPARTMENT", "INDIVIDUAL"]);

const createGoalSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: GOAL_CATEGORY.optional().default("DEPARTMENT"),
  owner: z.string().trim().min(1).max(120).optional(),
  department: z.string().trim().min(1).max(120),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Target date must be YYYY-MM-DD")
    .optional()
    .default("2026-12-31"),
});

const patchGoalSchema = z.object({
  id: z.string().uuid("Valid goal ID is required"),
  progress: z.number().finite().min(0).max(100).optional(),
  status: GOAL_STATUS.optional(),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "performance:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);

    const [goals, totalCount] = await Promise.all([
      prisma.goalOKR.findMany({
        where: { tenantId: ctx.tenantId },
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          title: true,
          category: true,
          owner: true,
          department: true,
          progress: true,
          targetDate: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.goalOKR.count({ where: { tenantId: ctx.tenantId } }),
    ]);

    return NextResponse.json({
      success: true,
      cycle: {
        name: "Annual Performance Cycle 2026 (H2 Review)",
        phase: "Self-Assessments & Manager Check-ins",
        status: "ACTIVE",
      },
      goals,
      totalCount,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch performance goals");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "performance:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createGoalSchema);
  if (parsed.error) return parsed.error;

  const { title, category, owner, department, targetDate } = parsed.data;

  try {
    const goal = await prisma.$transaction(async (tx) => {
      const created = await tx.goalOKR.create({
        data: {
          tenantId: ctx.tenantId,
          title,
          category,
          owner: owner || ctx.userFullName,
          department,
          progress: 0,
          targetDate,
          status: "ON_TRACK",
        },
        select: {
          id: true,
          title: true,
          category: true,
          owner: true,
          department: true,
          progress: true,
          targetDate: true,
          status: true,
          createdAt: true,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CREATE_GOAL",
        resource: "GoalOKR",
        resourceId: created.id,
        details: { category, department },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Goal "${title}" defined successfully.`,
        goal,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to create goal");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req, { permission: "performance:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchGoalSchema);
  if (parsed.error) return parsed.error;

  const { id, progress, status } = parsed.data;
  if (progress === undefined && !status) {
    return NextResponse.json(
      { error: "Provide progress or status to update" },
      { status: 400 }
    );
  }

  try {
    const updatedGoal = await prisma.$transaction(async (tx) => {
      // Tenant-scoped update prevents cross-tenant IDOR
      const res = await tx.goalOKR.updateMany({
        where: { id, tenantId: ctx.tenantId },
        data: {
          ...(progress !== undefined ? { progress: Math.round(progress) } : {}),
          ...(status ? { status } : {}),
        },
      });

      if (res.count === 0) return null;

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "UPDATE_GOAL",
        resource: "GoalOKR",
        resourceId: id,
        details: {
          ...(progress !== undefined ? { progress: Math.round(progress) } : {}),
          ...(status ? { status } : {}),
        },
        req,
      });

      return tx.goalOKR.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          title: true,
          category: true,
          owner: true,
          department: true,
          progress: true,
          targetDate: true,
          status: true,
          updatedAt: true,
        },
      });
    });

    if (!updatedGoal) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      goal: updatedGoal,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to update goal");
  }
}
