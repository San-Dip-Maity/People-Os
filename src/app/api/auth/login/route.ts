import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  verifyPassword,
  verifyDummyPassword,
  createSession,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validations/auth";
import {
  getTrustedClientIp,
  getUserAgent,
  mapPrismaError,
  parseJsonBody,
  verifyCsrf,
  writeAuditLog,
} from "@/lib/api-guard";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const ipAddress = getTrustedClientIp(req);
  const ipLimit = checkRateLimit(`login:ip:${ipAddress || "unknown"}`, 20, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
    );
  }

  const parsed = await parseJsonBody(req, loginSchema);
  if (parsed.error) return parsed.error;

  const { email, password, rememberMe } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const acctLimit = checkRateLimit(`login:email:${normalizedEmail}`, 8, 60_000);
  if (!acctLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts for this account. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(acctLimit.retryAfterSeconds) } }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        firstName: true,
        lastName: true,
        isActive: true,
        isSuperAdmin: true,
        memberships: {
          where: { isActive: true, tenant: { isActive: true } },
          orderBy: { createdAt: "asc" },
          select: {
            tenantId: true,
            role: true,
            tenant: { select: { name: true, slug: true } },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      // Constant-time mitigation to prevent email enumeration via timing
      await verifyDummyPassword(password);
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      await writeAuditLog(prisma, {
        actorId: user.id,
        tenantId: user.memberships[0]?.tenantId ?? null,
        action: "LOGIN_FAILED",
        resource: "User",
        resourceId: user.id,
        req,
      }).catch(() => {});

      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const userAgent = getUserAgent(req);
    const initialTenantId = user.memberships[0]?.tenantId ?? null;

    await createSession(user.id, userAgent, ipAddress, rememberMe, initialTenantId);

    await writeAuditLog(prisma, {
      actorId: user.id,
      tenantId: initialTenantId,
      action: "LOGIN",
      resource: "User",
      resourceId: user.id,
      req,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        isSuperAdmin: user.isSuperAdmin,
        activeTenantId: initialTenantId,
        memberships: user.memberships.map((m) => ({
          tenantId: m.tenantId,
          tenantName: m.tenant.name,
          role: m.role,
        })),
      },
    });
  } catch (error) {
    return mapPrismaError(error, "Unable to complete sign-in");
  }
}
