import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, hashToken } from "@/lib/auth";
import { resetPasswordSchema } from "@/lib/validations/auth";
import {
  getTrustedClientIp,
  mapPrismaError,
  parseJsonBody,
  verifyCsrf,
  writeAuditLog,
} from "@/lib/api-guard";
import { checkRateLimit } from "@/lib/rate-limit";

const INVALID_LINK_ERROR =
  "Invalid or expired reset link. Please request a new one.";

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const ipAddress = getTrustedClientIp(req);
  const ipLimit = checkRateLimit(`reset:ip:${ipAddress || "unknown"}`, 10, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
    );
  }

  const parsed = await parseJsonBody(req, resetPasswordSchema);
  if (parsed.error) return parsed.error;

  const { token, password } = parsed.data;
  const tokenHash = hashToken(token);

  try {
    const tokenRecord = await prisma.passwordResetToken.findUnique({
      where: { token: tokenHash },
      select: { id: true, email: true, userId: true },
    });

    if (!tokenRecord) {
      return NextResponse.json({ error: INVALID_LINK_ERROR }, { status: 400 });
    }

    const user = tokenRecord.userId
      ? await prisma.user.findUnique({
          where: { id: tokenRecord.userId },
          select: { id: true, isActive: true },
        })
      : await prisma.user.findUnique({
          where: { email: tokenRecord.email },
          select: { id: true, isActive: true },
        });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: INVALID_LINK_ERROR }, { status: 400 });
    }

    const newPasswordHash = await hashPassword(password);
    const now = new Date();

    // Atomic single-use token consumption inside transaction (prevents TOCTOU race)
    const consumed = await prisma.$transaction(async (tx) => {
      const updatedToken = await tx.passwordResetToken.updateMany({
        where: {
          id: tokenRecord.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (updatedToken.count !== 1) {
        return false;
      }

      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: newPasswordHash },
      });

      await tx.session.deleteMany({
        where: { userId: user.id },
      });

      await writeAuditLog(tx, {
        tenantId: null,
        actorId: user.id,
        action: "PASSWORD_RESET_SUCCESS",
        resource: "User",
        resourceId: user.id,
        req,
      });

      return true;
    });

    if (!consumed) {
      return NextResponse.json({ error: INVALID_LINK_ERROR }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message:
        "Password reset successfully. You can now sign in with your new credentials.",
    });
  } catch (error) {
    return mapPrismaError(error, "Unable to reset password");
  }
}
