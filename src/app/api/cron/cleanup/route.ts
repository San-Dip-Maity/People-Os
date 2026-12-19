import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";

/**
 * Scheduled retention cleanup endpoint (expired sessions & reset tokens).
 * Protected by CRON_SECRET Bearer token — fails closed (503) if CRON_SECRET is unset.
 */
export async function POST(req: Request) {
  const configuredSecret = process.env.CRON_SECRET;
  if (!configuredSecret || configuredSecret.length < 16) {
    return NextResponse.json(
      { error: "Cron cleanup is not configured" },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const expectedBuf = Buffer.from(configuredSecret);
  const providedBuf = Buffer.from(provided);

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const [sessions, resetTokens] = await Promise.all([
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.passwordResetToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }],
      },
    }),
  ]);

  return NextResponse.json(
    {
      success: true,
      purgedSessions: sessions.count,
      purgedResetTokens: resetTokens.count,
      timestamp: now.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
