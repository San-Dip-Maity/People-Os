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

const createHolidaySchema = z.object({
  calendarCode: z
    .string()
    .trim()
    .min(2)
    .max(12)
    .regex(/^[A-Za-z0-9_-]+$/, "Calendar code must be alphanumeric"),
  name: z.string().trim().min(2).max(160),
  date: z.string().trim().min(4).max(64),
  type: z.string().trim().min(2).max(80).optional().default("Statutory Public"),
  daysCount: z.number().finite().min(0.5).max(30).optional().default(1),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "holidays:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 100, 200);
    const calendar = searchParams.get("calendar")?.trim().toUpperCase();

    const where = {
      tenantId: ctx.tenantId,
      ...(calendar && calendar !== "ALL" ? { calendarCode: calendar } : {}),
    };

    const [holidays, totalCount] = await Promise.all([
      prisma.holiday.findMany({
        where,
        orderBy: [{ calendarCode: "asc" }, { date: "asc" }],
        take,
        skip,
        select: {
          id: true,
          calendarCode: true,
          name: true,
          date: true,
          type: true,
          daysCount: true,
          createdAt: true,
        },
      }),
      prisma.holiday.count({ where }),
    ]);

    // Group dynamically so non-UAE/IND/USA calendar codes are never dropped
    const grouped: Record<string, typeof holidays> = {
      UAE: [],
      IND: [],
      USA: [],
    };
    for (const h of holidays) {
      if (!grouped[h.calendarCode]) {
        grouped[h.calendarCode] = [];
      }
      grouped[h.calendarCode].push(h);
    }

    return NextResponse.json({
      success: true,
      holidays,
      grouped,
      totalCount,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch holidays");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "holidays:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createHolidaySchema);
  if (parsed.error) return parsed.error;

  const { name, date, type, daysCount } = parsed.data;
  const calendarCode = parsed.data.calendarCode.toUpperCase();

  try {
    const holiday = await prisma.$transaction(async (tx) => {
      const created = await tx.holiday.create({
        data: {
          tenantId: ctx.tenantId,
          calendarCode,
          name,
          date,
          type,
          daysCount,
        },
        select: {
          id: true,
          calendarCode: true,
          name: true,
          date: true,
          type: true,
          daysCount: true,
          createdAt: true,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CREATE_HOLIDAY",
        resource: "Holiday",
        resourceId: created.id,
        details: { calendarCode, date },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Holiday "${name}" added to ${calendarCode} calendar.`,
        holiday,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to add holiday");
  }
}

export async function DELETE(req: Request) {
  const ctx = await requireApiContext(req, { permission: "holidays:write" });
  if (isErrorResponse(ctx)) return ctx;

  const { searchParams } = new URL(req.url);
  const idCheck = z.string().uuid().safeParse(searchParams.get("id")?.trim());
  if (!idCheck.success) {
    return NextResponse.json({ error: "Valid holiday ID is required" }, { status: 400 });
  }

  try {
    const count = await prisma.$transaction(async (tx) => {
      const deleted = await tx.holiday.deleteMany({
        where: { id: idCheck.data, tenantId: ctx.tenantId },
      });
      if (deleted.count > 0) {
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "DELETE_HOLIDAY",
          resource: "Holiday",
          resourceId: idCheck.data,
          req,
        });
      }
      return deleted.count;
    });

    if (count === 0) {
      return NextResponse.json({ error: "Holiday not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Holiday removed." });
  } catch (error) {
    return mapPrismaError(error, "Failed to delete holiday");
  }
}
