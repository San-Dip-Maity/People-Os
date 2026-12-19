import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { getCurrentSession, type ActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, type Permission } from "@/lib/permissions";

export type DbClient = Prisma.TransactionClient | typeof prisma;

export interface GuardContext {
  session: ActiveSession;
  tenantId: string;
  role: string;
  userId: string;
  userFullName: string;
}

/**
 * Extracts a normalized client IP from forwarding headers.
 * Takes only the first hop and caps length. Note: edge proxy must overwrite/strip
 * untrusted client-supplied forwarding headers in production.
 */
export function getTrustedClientIp(req: Request): string | undefined {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : undefined;
}

export function getUserAgent(req: Request): string | undefined {
  const ua = req.headers.get("user-agent")?.trim();
  return ua ? ua.slice(0, 256) : undefined;
}

/**
 * Validates same-origin request headers on state-changing HTTP methods
 * to mitigate CSRF alongside SameSite=Lax session cookies.
 */
export function verifyCsrf(req: Request): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return NextResponse.json(
      { error: "Cross-site request blocked" },
      { status: 403 }
    );
  }

  const origin = req.headers.get("origin");
  if (origin === "null") {
    return NextResponse.json({ error: "Null Origin blocked" }, { status: 403 });
  }
  if (origin) {
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json(
            { error: "Cross-origin request blocked" },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json({ error: "Invalid Origin header" }, { status: 403 });
      }
    }
  }

  return null;
}

/**
 * Centralized authentication + tenant resolution + CSRF + optional permission check.
 * Deny-by-default: returns a NextResponse on failure, or a verified GuardContext.
 */
export async function requireApiContext(
  req: Request,
  options: {
    permission?: Permission;
    anyOfPermissions?: Permission[];
    skipCsrf?: boolean;
  } = {}
): Promise<GuardContext | NextResponse> {
  if (!options.skipCsrf) {
    const csrfError = verifyCsrf(req);
    if (csrfError) return csrfError;
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const membership = session.activeMembership;
  const tenantId = membership?.tenantId;
  if (!tenantId || !membership) {
    return NextResponse.json(
      { error: "Active tenant membership required" },
      { status: 403 }
    );
  }

  const role = membership.role;
  const isSuperAdmin = session.user.isSuperAdmin;

  if (options.permission && !hasPermission(role, options.permission, isSuperAdmin)) {
    return NextResponse.json(
      { error: "Insufficient permissions for this action" },
      { status: 403 }
    );
  }

  if (
    options.anyOfPermissions &&
    options.anyOfPermissions.length > 0 &&
    !options.anyOfPermissions.some((perm) => hasPermission(role, perm, isSuperAdmin))
  ) {
    return NextResponse.json(
      { error: "Insufficient permissions for this action" },
      { status: 403 }
    );
  }

  return {
    session,
    tenantId,
    role,
    userId: session.user.id,
    userFullName: `${session.user.firstName} ${session.user.lastName}`.trim(),
  };
}

export function isErrorResponse(value: GuardContext | NextResponse): value is NextResponse {
  return value instanceof NextResponse;
}

/**
 * Safely parses and Zod-validates a JSON request body.
 * Returns HTTP 400 on malformed JSON instead of throwing a 500 SyntaxError.
 */
export async function parseJsonBody<T>(
  req: Request,
  schema: z.ZodType<T>
): Promise<{ data: T; error?: never } | { data?: never; error: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      error: NextResponse.json(
        { error: "Invalid or empty JSON request body" },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      ),
    };
  }

  return { data: parsed.data };
}

/**
 * Maps known Prisma error codes to clean HTTP responses.
 */
export function mapPrismaError(
  error: unknown,
  fallbackMessage = "Internal server error"
): NextResponse {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "A record with this unique identifier already exists" },
        { status: 409 }
      );
    }
    if (code === "P2025") {
      return NextResponse.json(
        { error: "Requested record was not found" },
        { status: 404 }
      );
    }
    if (code === "P2003") {
      return NextResponse.json(
        { error: "Referenced record does not exist or is still in use" },
        { status: 409 }
      );
    }
  }

  console.error(fallbackMessage, error instanceof Error ? error.message : "Unknown error");
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

/**
 * Parses bounded pagination parameters from URL search params.
 */
export function getPaginationParams(
  searchParams: URLSearchParams,
  defaultLimit = 50,
  maxLimit = 100
): { take: number; skip: number } {
  const rawLimit = Number(searchParams.get("limit"));
  const rawPage = Number(searchParams.get("page"));

  const take =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;

  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  return { take, skip: (page - 1) * take };
}

/**
 * Writes an audit event with actor derived strictly from the server session.
 * Pass `tx` inside `$transaction` so audit entries stay atomic with mutations.
 */
export async function writeAuditLog(
  db: DbClient,
  params: {
    tenantId: string | null;
    actorId: string | null;
    action: string;
    resource: string;
    resourceId?: string | null;
    details?: Prisma.InputJsonValue;
    req?: Request;
  }
) {
  return db.auditLog.create({
    data: {
      tenantId: params.tenantId,
      actorId: params.actorId,
      action: params.action,
      resource: params.resource,
      resourceId: params.resourceId ?? null,
      details: params.details,
      ipAddress: params.req ? getTrustedClientIp(params.req) : undefined,
      userAgent: params.req ? getUserAgent(params.req) : undefined,
    },
  });
}

/**
 * Atomically allocates the next sequential code for a tenant/counter key.
 * Gaps are expected if the enclosing transaction rolls back; unique indexes remain the backstop.
 */
export async function nextTenantCode(
  tx: Prisma.TransactionClient,
  tenantId: string,
  key: string,
  prefix: string,
  startAt = 101,
  padWidth = 4
): Promise<string> {
  const counter = await tx.tenantCounter.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: { tenantId, key, value: startAt },
    update: { value: { increment: 1 } },
    select: { value: true },
  });
  return `${prefix}-${String(counter.value).padStart(padWidth, "0")}`;
}
