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

const createOrgItemSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("ENTITY"),
    name: z.string().trim().min(2).max(160),
    jurisdiction: z.string().trim().min(2).max(120),
    regNumber: z.string().trim().max(80).optional(),
    currency: z.string().trim().min(3).max(8).optional().default("USD"),
    statutoryScheme: z.string().trim().max(200).optional(),
  }),
  z.object({
    type: z.literal("LOCATION"),
    name: z.string().trim().min(2).max(160),
    address: z.string().trim().max(300).optional(),
    timezone: z.string().trim().min(2).max(64).optional().default("UTC"),
    calendarCode: z.string().trim().min(2).max(12).optional().default("GLOBAL"),
    shiftLabel: z.string().trim().max(100).optional().default("General (09:00 - 18:00)"),
  }),
  z.object({
    type: z.literal("DEPARTMENT"),
    name: z.string().trim().min(2).max(120),
    leadName: z.string().trim().max(120).optional(),
  }),
  z.object({
    type: z.literal("DESIGNATION"),
    title: z.string().trim().min(2).max(120),
    grade: z.string().trim().max(40).optional(),
  }),
]);

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "organization:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const [
      entities,
      locations,
      departments,
      designations,
      transfers,
      entityCounts,
      departmentCounts,
    ] = await Promise.all([
      prisma.legalEntity.findMany({
        where: { tenantId: ctx.tenantId, isActive: true },
        orderBy: { name: "asc" },
      }),
      prisma.workLocation.findMany({
        where: { tenantId: ctx.tenantId, isActive: true },
        orderBy: { name: "asc" },
      }),
      prisma.department.findMany({
        where: { tenantId: ctx.tenantId, isActive: true },
        orderBy: { name: "asc" },
      }),
      prisma.designation.findMany({
        where: { tenantId: ctx.tenantId, isActive: true },
        orderBy: { title: "asc" },
      }),
      prisma.employmentEvent.findMany({
        where: { tenantId: ctx.tenantId, type: "TRANSFER" },
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          employee: { select: { name: true, code: true } },
        },
      }),
      prisma.employee.groupBy({
        by: ["legalEntity"],
        where: { tenantId: ctx.tenantId },
        _count: { _all: true },
      }),
      prisma.employee.groupBy({
        by: ["department"],
        where: { tenantId: ctx.tenantId },
        _count: { _all: true },
      }),
    ]);

    const entityCountMap = new Map(
      entityCounts.map((c) => [c.legalEntity, c._count._all])
    );
    const deptCountMap = new Map(
      departmentCounts.map((c) => [c.department, c._count._all])
    );

    return NextResponse.json({
      success: true,
      entities: entities.map((e) => ({
        id: e.id,
        code: e.code,
        name: e.name,
        jurisdiction: e.jurisdiction,
        regNumber: e.regNumber || "Pending",
        currency: e.currency,
        statutoryScheme: e.statutoryScheme || "Configured per entity",
        employeesCount: entityCountMap.get(e.name) ?? 0,
      })),
      locations: locations.map((l) => ({
        id: l.id,
        code: l.code,
        name: l.name,
        address: l.address || "Not specified",
        timezone: l.timezone,
        calendar: l.calendarCode,
        shifts: l.shiftLabel,
      })),
      departments: departments.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        lead: d.leadName || "Unassigned",
        count: deptCountMap.get(d.name) ?? 0,
      })),
      designations,
      transfers: transfers.map((t) => ({
        id: t.id,
        employee: `${t.employee.name} (${t.employee.code})`,
        from: t.previousValue || "Initial Assignment",
        to: t.newValue || "Updated Assignment",
        effectiveDate: t.effectiveDate,
        summary: t.summary,
        status: "RECORDED",
      })),
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch organization structure");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "organization:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createOrgItemSchema);
  if (parsed.error) return parsed.error;

  const payload = parsed.data;

  try {
    const created = await prisma.$transaction(async (tx) => {
      if (payload.type === "ENTITY") {
        const code = await nextTenantCode(tx, ctx.tenantId, "ENT", "ENT", 1, 3);
        const record = await tx.legalEntity.create({
          data: {
            tenantId: ctx.tenantId,
            code,
            name: payload.name,
            jurisdiction: payload.jurisdiction,
            regNumber: payload.regNumber || null,
            currency: payload.currency.toUpperCase(),
            statutoryScheme: payload.statutoryScheme || null,
          },
        });
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "ORG_CREATE_ENTITY",
          resource: "LegalEntity",
          resourceId: record.id,
          details: { code },
          req,
        });
        return record;
      }

      if (payload.type === "LOCATION") {
        const code = await nextTenantCode(tx, ctx.tenantId, "LOC", "LOC", 1, 3);
        const record = await tx.workLocation.create({
          data: {
            tenantId: ctx.tenantId,
            code,
            name: payload.name,
            address: payload.address || null,
            timezone: payload.timezone,
            calendarCode: payload.calendarCode.toUpperCase(),
            shiftLabel: payload.shiftLabel,
          },
        });
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "ORG_CREATE_LOCATION",
          resource: "WorkLocation",
          resourceId: record.id,
          details: { code },
          req,
        });
        return record;
      }

      if (payload.type === "DEPARTMENT") {
        const code = await nextTenantCode(tx, ctx.tenantId, "DEPT", "DEPT", 1, 3);
        const record = await tx.department.create({
          data: {
            tenantId: ctx.tenantId,
            code,
            name: payload.name,
            leadName: payload.leadName || null,
          },
        });
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "ORG_CREATE_DEPARTMENT",
          resource: "Department",
          resourceId: record.id,
          details: { code },
          req,
        });
        return record;
      }

      const code = await nextTenantCode(tx, ctx.tenantId, "DES", "DES", 1, 3);
      const record = await tx.designation.create({
        data: {
          tenantId: ctx.tenantId,
          code,
          title: payload.title,
          grade: payload.grade || null,
        },
      });
      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "ORG_CREATE_DESIGNATION",
        resource: "Designation",
        resourceId: record.id,
        details: { code },
        req,
      });
      return record;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Organization record saved successfully.",
        record: created,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to update organization structure");
  }
}
