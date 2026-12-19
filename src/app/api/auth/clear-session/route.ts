import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, hashToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sanitizeReturnUrl } from "@/lib/url-safety";

/**
 * Clears ONLY stale/expired/invalid session cookies and redirects to /login.
 * If the caller still holds a valid active session, it redirects safely to /dashboard
 * without logging them out (prevents accidental/cross-site logout via GET prefetch).
 */
export async function GET(req: NextRequest) {
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const existing = await prisma.session
      .findUnique({
        where: { token: tokenHash },
        select: { id: true, expiresAt: true, user: { select: { isActive: true } } },
      })
      .catch(() => null);

    if (existing && existing.expiresAt > new Date() && existing.user.isActive) {
      const safeRes = NextResponse.redirect(new URL("/dashboard", req.url));
      safeRes.headers.set("Cache-Control", "no-store");
      return safeRes;
    }

    if (existing) {
      await prisma.session.deleteMany({ where: { id: existing.id } }).catch(() => {});
    }
  }

  const returnUrl = sanitizeReturnUrl(req.nextUrl.searchParams.get("returnUrl"), "");
  const loginUrl = new URL("/login", req.url);
  if (returnUrl && returnUrl !== "/dashboard") {
    loginUrl.searchParams.set("returnUrl", returnUrl);
  }

  const res = NextResponse.redirect(loginUrl);
  res.headers.set("Cache-Control", "no-store");
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
