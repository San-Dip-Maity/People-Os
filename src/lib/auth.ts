import bcrypt from "bcryptjs";
import crypto from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "peopleos_session";
const SESSION_TTL_DAYS = 7;
const SESSION_REMEMBER_TTL_DAYS = 30;

// Pre-computed dummy hash for constant-time login comparison on missing/inactive users
const DUMMY_PASSWORD_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEe.1Y6gR6J0xF2c9J8e7W4mK1Q3vT9zXyW";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_PASSWORD_HASH).catch(() => {});
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export interface SessionMembership {
  id: string;
  tenantId: string;
  role: string;
  tenant: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  };
}

export interface ActiveSession {
  id: string;
  userId: string;
  expiresAt: Date;
  activeTenantId: string | null;
  activeMembership: SessionMembership | null;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    isSuperAdmin: boolean;
    isActive: boolean;
    avatarUrl: string | null;
    memberships: SessionMembership[];
  };
}

export async function createSession(
  userId: string,
  userAgent?: string,
  ipAddress?: string,
  rememberMe?: boolean,
  activeTenantId?: string | null
) {
  const cookieStore = await cookies();
  const previousRawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  // Revoke any pre-existing session cookie on re-login (prevents fixation & stale DB rows)
  if (previousRawToken) {
    const previousHash = hashToken(previousRawToken);
    await prisma.session
      .deleteMany({ where: { token: previousHash } })
      .catch(() => {});
  }

  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const ttlDays = rememberMe ? SESSION_REMEMBER_TTL_DAYS : SESSION_TTL_DAYS;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId,
      token: tokenHash,
      expiresAt,
      userAgent: userAgent ? userAgent.slice(0, 512) : undefined,
      ipAddress: ipAddress ? ipAddress.slice(0, 128) : undefined,
      activeTenantId: activeTenantId ?? null,
    },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      activeTenantId: true,
    },
  });

  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return session;
}

/**
 * Rotates the current session token and optionally updates activeTenantId.
 * Must be called on tenant switch or privilege change to prevent session fixation.
 */
export async function rotateSession(
  currentSessionId: string,
  userId: string,
  options: { activeTenantId?: string | null; userAgent?: string; ipAddress?: string } = {}
) {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const session = await prisma.session.update({
    where: { id: currentSessionId, userId },
    data: {
      token: tokenHash,
      expiresAt,
      ...(options.activeTenantId !== undefined
        ? { activeTenantId: options.activeTenantId }
        : {}),
      ...(options.userAgent ? { userAgent: options.userAgent.slice(0, 512) } : {}),
      ...(options.ipAddress ? { ipAddress: options.ipAddress.slice(0, 128) } : {}),
    },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      activeTenantId: true,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return session;
}

/**
 * Per-request cached session loader.
 * - Uses narrow `select` (never loads `passwordHash` or `Tenant.settings`)
 * - Stores/queries SHA-256 hash of cookie token
 * - Verifies `user.isActive` and `tenant.isActive`
 * - Resolves `activeMembership` deterministically via `activeTenantId` or oldest membership
 * - Lets unexpected DB errors propagate so error boundaries handle outages instead of redirect-looping
 */
export const getCurrentSession = cache(async (): Promise<ActiveSession | null> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!rawToken) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { token: tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      activeTenantId: true,
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          isSuperAdmin: true,
          isActive: true,
          avatarUrl: true,
          memberships: {
            where: {
              isActive: true,
              tenant: { isActive: true },
            },
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              tenantId: true,
              role: true,
              tenant: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  isActive: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  if (new Date() > session.expiresAt || !session.user.isActive) {
    await prisma.session.deleteMany({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  const memberships = session.user.memberships;
  const activeMembership =
    (session.activeTenantId
      ? memberships.find((m) => m.tenantId === session.activeTenantId)
      : undefined) ??
    memberships[0] ??
    null;

  return {
    id: session.id,
    userId: session.userId,
    expiresAt: session.expiresAt,
    activeTenantId: activeMembership?.tenantId ?? null,
    activeMembership,
    user: session.user,
  };
});

export async function destroySession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.session.deleteMany({ where: { token: tokenHash } }).catch(() => {});
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}
