import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword, createSession } from "@/lib/auth";
import { signupSchema } from "@/lib/validations/auth";
import {
  getTrustedClientIp,
  getUserAgent,
  mapPrismaError,
  parseJsonBody,
  verifyCsrf,
  writeAuditLog,
} from "@/lib/api-guard";
import { checkRateLimit } from "@/lib/rate-limit";

function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (base || "org").slice(0, 48);
}

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const ipAddress = getTrustedClientIp(req);
  const ipLimit = checkRateLimit(`signup:ip:${ipAddress || "unknown"}`, 10, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
    );
  }

  const parsed = await parseJsonBody(req, signupSchema);
  if (parsed.error) return parsed.error;

  const { fullName, email, password, organizationName } = parsed.data;
  const normalizedEmail = email.toLowerCase().trim();

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        {
          error:
            "An account with this work email address already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    const nameParts = fullName.trim().split(/\s+/);
    const firstName = nameParts[0] || "User";
    const lastName = nameParts.slice(1).join(" ") || "Admin";
    const baseSlug = slugify(organizationName);
    const passwordHash = await hashPassword(password);
    const userAgent = getUserAgent(req);

    // Retry slug collision atomically inside transaction (handles concurrent signups)
    let created: { user: { id: string; email: string; firstName: string; lastName: string }; tenant: { id: string; name: string; slug: string } } | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const candidateSlug =
        attempt === 0
          ? baseSlug
          : `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
      try {
        created = await prisma.$transaction(async (tx) => {
          const newTenant = await tx.tenant.create({
            data: {
              name: organizationName.trim(),
              slug: candidateSlug,
              isActive: true,
              settings: {
                currency: "USD",
                timezone: "UTC",
                workWeek: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
              },
            },
            select: { id: true, name: true, slug: true },
          });

          const newUser = await tx.user.create({
            data: {
              email: normalizedEmail,
              passwordHash,
              firstName,
              lastName,
              isActive: true,
              isSuperAdmin: false,
            },
            select: { id: true, email: true, firstName: true, lastName: true },
          });

          await tx.userMembership.create({
            data: {
              tenantId: newTenant.id,
              userId: newUser.id,
              role: "ORG_ADMIN",
              isActive: true,
            },
          });

          await tx.policyAcceptance.createMany({
            data: [
              {
                userId: newUser.id,
                tenantId: newTenant.id,
                documentType: "TERMS_OF_SERVICE",
                version: "2026-12",
                method: "SIGNUP_CHECKBOX",
                ipAddress,
              },
              {
                userId: newUser.id,
                tenantId: newTenant.id,
                documentType: "PRIVACY_POLICY",
                version: "2026-12",
                method: "SIGNUP_CHECKBOX",
                ipAddress,
              },
            ],
          });

          await writeAuditLog(tx, {
            actorId: newUser.id,
            tenantId: newTenant.id,
            action: "SIGNUP",
            resource: "Tenant",
            resourceId: newTenant.id,
            details: { organizationName: newTenant.name },
            req,
          });

          return { user: newUser, tenant: newTenant };
        });
        break;
      } catch (err) {
        const code = (err as { code?: string })?.code;
        const target = (err as { meta?: { target?: string[] | string } })?.meta?.target;
        const isSlugConflict =
          code === "P2002" &&
          (Array.isArray(target) ? target.includes("slug") : String(target || "").includes("slug"));
        if (isSlugConflict && attempt < 3) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      return NextResponse.json(
        { error: "Unable to allocate a unique organization identifier" },
        { status: 409 }
      );
    }

    await createSession(
      created.user.id,
      userAgent,
      ipAddress,
      false,
      created.tenant.id
    );

    return NextResponse.json(
      {
        success: true,
        message: "Account and organization created successfully",
        user: {
          id: created.user.id,
          email: created.user.email,
          firstName: created.user.firstName,
          lastName: created.user.lastName,
          organization: created.tenant,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return mapPrismaError(error, "Internal server error during registration");
  }
}
