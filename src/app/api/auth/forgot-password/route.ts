import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/auth";
import { forgotPasswordSchema } from "@/lib/validations/auth";
import {
  getTrustedClientIp,
  mapPrismaError,
  parseJsonBody,
  verifyCsrf,
  writeAuditLog,
} from "@/lib/api-guard";
import { checkRateLimit } from "@/lib/rate-limit";

const NEUTRAL_RESPONSE = {
  success: true,
  message:
    "If a registered account matches that work email address, a password reset link has been dispatched.",
};

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const ipAddress = getTrustedClientIp(req);
  const ipLimit = checkRateLimit(`forgot:ip:${ipAddress || "unknown"}`, 10, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many password reset requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
    );
  }

  const parsed = await parseJsonBody(req, forgotPasswordSchema);
  if (parsed.error) return parsed.error;

  const normalizedEmail = parsed.data.email.toLowerCase().trim();
  const emailLimit = checkRateLimit(`forgot:email:${normalizedEmail}`, 3, 60_000);
  if (!emailLimit.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests for this email. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, isActive: true },
    });

    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      // Atomic replacement of unused reset tokens + audit entry
      await prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.deleteMany({
          where: { email: normalizedEmail, usedAt: null },
        });

        await tx.passwordResetToken.create({
          data: {
            userId: user.id,
            email: normalizedEmail,
            token: tokenHash,
            expiresAt,
          },
        });

        await writeAuditLog(tx, {
          tenantId: null,
          actorId: user.id,
          action: "PASSWORD_RESET_REQUEST",
          resource: "User",
          resourceId: user.id,
          req,
        });
      });

      // NOTE: Deliver rawToken exclusively out-of-band via transactional email provider
      // once configured (e.g. RESEND_API_KEY / SMTP). Never return reset tokens in HTTP responses.
    }

    return NextResponse.json(NEUTRAL_RESPONSE);
  } catch (error) {
    return mapPrismaError(error, "Unable to process password reset request");
  }
}
