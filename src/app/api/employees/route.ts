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

const EMPLOYEE_STATUS = z.enum(["ACTIVE", "PROBATION", "NOTICE", "TERMINATED"]);

const createEmployeeSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().toLowerCase().email("Invalid corporate email address").max(160),
  department: z.string().trim().min(1, "Department is required").max(120),
  designation: z.string().trim().min(1, "Designation is required").max(120),
  grade: z.string().trim().max(40).optional(),
  legalEntity: z.string().trim().min(1, "Legal Entity is required").max(160),
  workLocation: z.string().trim().min(1, "Work Location is required").max(160),
  phone: z.string().trim().max(40).optional(),
  employmentType: z.string().trim().min(1).max(80).optional().default("Full-Time Permanent"),
  status: EMPLOYEE_STATUS.optional().default("PROBATION"),
  manager: z.string().trim().max(120).optional(),
});

const patchEmployeeSchema = z.object({
  id: z.string().uuid("Valid employee ID is required"),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  department: z.string().trim().min(1).max(120).optional(),
  designation: z.string().trim().min(1).max(120).optional(),
  grade: z.string().trim().max(40).optional().nullable(),
  legalEntity: z.string().trim().min(1).max(160).optional(),
  workLocation: z.string().trim().min(1).max(160).optional(),
  employmentType: z.string().trim().min(1).max(80).optional(),
  status: EMPLOYEE_STATUS.optional(),
  manager: z.string().trim().max(120).optional().nullable(),
  processingRestricted: z.boolean().optional(),
  eventNote: z.string().trim().max(300).optional(),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "employees:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const statusParam = searchParams.get("status")?.trim().toUpperCase();
    const department = searchParams.get("department")?.trim();
    const search = searchParams.get("q")?.trim();

    const parsedStatus =
      statusParam && statusParam !== "ALL"
        ? EMPLOYEE_STATUS.safeParse(statusParam)
        : null;
    if (parsedStatus && !parsedStatus.success) {
      return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
    }

    const where = {
      tenantId: ctx.tenantId,
      ...(parsedStatus?.success ? { status: parsedStatus.data } : {}),
      ...(department && department !== "ALL" ? { department } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { code: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [employees, totalCount] = await Promise.all([
      prisma.employee.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          code: true,
          name: true,
          email: true,
          phone: true,
          department: true,
          designation: true,
          grade: true,
          legalEntity: true,
          workLocation: true,
          employmentType: true,
          status: true,
          joinDate: true,
          manager: true,
          avatar: true,
          processingRestricted: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.employee.count({ where }),
    ]);

    return NextResponse.json({ employees, totalCount });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch employees");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "employees:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createEmployeeSchema);
  if (parsed.error) return parsed.error;

  const {
    name,
    email,
    department,
    designation,
    grade,
    legalEntity,
    workLocation,
    phone,
    employmentType,
    status,
    manager,
  } = parsed.data;

  const normalizedEmail = email.toLowerCase();
  const avatar = name
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  const joinDate = new Date().toISOString().split("T")[0];

  try {
    const employee = await prisma.$transaction(async (tx) => {
      const code = await nextTenantCode(tx, ctx.tenantId, "EMP", "EMP", 101, 4);

      const created = await tx.employee.create({
        data: {
          tenantId: ctx.tenantId,
          code,
          name,
          email: normalizedEmail,
          phone: phone || null,
          department,
          designation,
          grade: grade || null,
          legalEntity,
          workLocation,
          employmentType,
          status,
          joinDate,
          manager: manager || ctx.userFullName,
          avatar,
        },
        select: {
          id: true,
          code: true,
          name: true,
          email: true,
          phone: true,
          department: true,
          designation: true,
          grade: true,
          legalEntity: true,
          workLocation: true,
          employmentType: true,
          status: true,
          joinDate: true,
          manager: true,
          avatar: true,
          createdAt: true,
        },
      });

      await tx.employmentEvent.create({
        data: {
          tenantId: ctx.tenantId,
          employeeId: created.id,
          type: "ONBOARDING",
          effectiveDate: joinDate,
          summary: `Employee onboarded into ${department} as ${designation}`,
          newValue: status,
          actorId: ctx.userId,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CREATE",
        resource: "Employee",
        resourceId: created.id,
        details: { code, department, status },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Employee ${employee.name} (${employee.code}) onboarded successfully.`,
        employee,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to onboard employee");
  }
}

export async function PATCH(req: Request) {
  const ctx = await requireApiContext(req, { permission: "employees:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, patchEmployeeSchema);
  if (parsed.error) return parsed.error;

  const { id, eventNote, ...updates } = parsed.data;

  try {
    const employee = await prisma.$transaction(async (tx) => {
      const existing = await tx.employee.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: {
          id: true,
          status: true,
          department: true,
          designation: true,
          workLocation: true,
          legalEntity: true,
        },
      });

      if (!existing) return null;

      const updated = await tx.employee.update({
        where: { id },
        data: updates,
        select: {
          id: true,
          code: true,
          name: true,
          email: true,
          phone: true,
          department: true,
          designation: true,
          grade: true,
          legalEntity: true,
          workLocation: true,
          employmentType: true,
          status: true,
          joinDate: true,
          manager: true,
          avatar: true,
          processingRestricted: true,
          updatedAt: true,
        },
      });

      if (updates.status && updates.status !== existing.status) {
        await tx.employmentEvent.create({
          data: {
            tenantId: ctx.tenantId,
            employeeId: id,
            type:
              updates.status === "TERMINATED"
                ? "TERMINATION"
                : updates.status === "ACTIVE" && existing.status === "PROBATION"
                  ? "CONFIRMATION"
                  : "STATUS_CHANGE",
            effectiveDate: new Date().toISOString().split("T")[0],
            summary:
              eventNote || `Status changed from ${existing.status} to ${updates.status}`,
            previousValue: existing.status,
            newValue: updates.status,
            actorId: ctx.userId,
          },
        });
      }

      if (
        (updates.department && updates.department !== existing.department) ||
        (updates.workLocation && updates.workLocation !== existing.workLocation) ||
        (updates.legalEntity && updates.legalEntity !== existing.legalEntity)
      ) {
        await tx.employmentEvent.create({
          data: {
            tenantId: ctx.tenantId,
            employeeId: id,
            type: "TRANSFER",
            effectiveDate: new Date().toISOString().split("T")[0],
            summary: eventNote || "Assignment transfer updated",
            previousValue: `${existing.legalEntity} / ${existing.department} / ${existing.workLocation}`,
            newValue: `${updated.legalEntity} / ${updated.department} / ${updated.workLocation}`,
            actorId: ctx.userId,
          },
        });
      }

      if (updates.designation && updates.designation !== existing.designation) {
        await tx.employmentEvent.create({
          data: {
            tenantId: ctx.tenantId,
            employeeId: id,
            type: "PROMOTION",
            effectiveDate: new Date().toISOString().split("T")[0],
            summary:
              eventNote ||
              `Designation changed from ${existing.designation} to ${updates.designation}`,
            previousValue: existing.designation,
            newValue: updates.designation,
            actorId: ctx.userId,
          },
        });
      }

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "UPDATE",
        resource: "Employee",
        resourceId: id,
        details: { updatedFields: Object.keys(updates) },
        req,
      });

      return updated;
    });

    if (!employee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, employee });
  } catch (error) {
    return mapPrismaError(error, "Failed to update employee");
  }
}
