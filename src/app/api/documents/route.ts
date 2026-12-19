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
import { sanitizeSafeLink } from "@/lib/url-safety";

const createDocumentSchema = z.object({
  title: z.string().trim().min(2).max(200),
  category: z.enum([
    "Policies & Handbooks",
    "Contracts & Letters",
    "IDs & Compliance",
    "Other",
  ]),
  fileSize: z.string().trim().min(1).max(64).optional().default("Metadata only"),
  scope: z.string().trim().min(1).max(120).optional().default("All Employees"),
  expiresAt: z.string().trim().max(64).optional().default("Permanent"),
  fileUrl: z.string().trim().max(500).optional(),
});

export async function GET(req: Request) {
  const ctx = await requireApiContext(req, { permission: "documents:read" });
  if (isErrorResponse(ctx)) return ctx;

  try {
    const { searchParams } = new URL(req.url);
    const { take, skip } = getPaginationParams(searchParams, 50, 100);
    const category = searchParams.get("category")?.trim();

    const where = {
      tenantId: ctx.tenantId,
      ...(category && category !== "ALL" ? { category } : {}),
    };

    const [documents, totalCount] = await Promise.all([
      prisma.documentRecord.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          title: true,
          category: true,
          fileSize: true,
          scope: true,
          expiresAt: true,
          fileUrl: true,
          storageKey: true,
          mimeType: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.documentRecord.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      documents,
      totalCount,
      hasObjectStorage: false,
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to fetch documents");
  }
}

export async function POST(req: Request) {
  const ctx = await requireApiContext(req, { permission: "documents:write" });
  if (isErrorResponse(ctx)) return ctx;

  const parsed = await parseJsonBody(req, createDocumentSchema);
  if (parsed.error) return parsed.error;

  const { title, category, fileSize, scope, expiresAt, fileUrl } = parsed.data;
  const safeFileUrl = fileUrl ? sanitizeSafeLink(fileUrl) : null;
  if (fileUrl && !safeFileUrl) {
    return NextResponse.json(
      { error: "fileUrl must be a relative path or an https:// URL" },
      { status: 400 }
    );
  }

  try {
    const doc = await prisma.$transaction(async (tx) => {
      const created = await tx.documentRecord.create({
        data: {
          tenantId: ctx.tenantId,
          title,
          category,
          fileSize,
          scope,
          expiresAt,
          fileUrl: safeFileUrl,
        },
        select: {
          id: true,
          title: true,
          category: true,
          fileSize: true,
          scope: true,
          expiresAt: true,
          fileUrl: true,
          storageKey: true,
          createdAt: true,
        },
      });

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actorId: ctx.userId,
        action: "CREATE_DOCUMENT",
        resource: "DocumentRecord",
        resourceId: created.id,
        details: { category, scope },
        req,
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: `Document metadata "${title}" registered. File binary upload requires object storage configuration.`,
        document: doc,
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Failed to register document");
  }
}

export async function DELETE(req: Request) {
  const ctx = await requireApiContext(req, { permission: "documents:delete" });
  if (isErrorResponse(ctx)) return ctx;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim();
  const uuidCheck = z.string().uuid().safeParse(id);

  if (!uuidCheck.success) {
    return NextResponse.json({ error: "Valid document ID required" }, { status: 400 });
  }

  try {
    const deletedCount = await prisma.$transaction(async (tx) => {
      // Tenant-scoped delete prevents cross-tenant IDOR
      const result = await tx.documentRecord.deleteMany({
        where: { id: uuidCheck.data, tenantId: ctx.tenantId },
      });

      if (result.count > 0) {
        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          action: "DELETE_DOCUMENT",
          resource: "DocumentRecord",
          resourceId: uuidCheck.data,
          req,
        });
      }

      return result.count;
    });

    if (deletedCount === 0) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Document removed from vault.",
    });
  } catch (error) {
    return mapPrismaError(error, "Failed to delete document");
  }
}
