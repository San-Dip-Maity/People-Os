import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "peopleos_session";

const AUTH_PAGES = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
]);

const PUBLIC_PAGES = new Set(["/", "/privacy", "/terms"]);

const STATIC_EXTENSION_RE =
  /\.(?:ico|png|jpg|jpeg|gif|svg|webp|woff|woff2|ttf|otf|css|js|map|json|txt|xml|webmanifest)$/i;

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. Skip Next.js internals, ALL API routes (route handlers return 401 JSON), and static assets
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname === "/favicon.ico" ||
    STATIC_EXTENSION_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 2. Never 307-redirect router prefetch requests (protects cacheComponents/partialPrefetching cache)
  const isPrefetch =
    req.headers.get("next-router-prefetch") === "1" ||
    req.headers.get("purpose") === "prefetch" ||
    req.headers.get("x-middleware-prefetch") === "1";

  const hasSessionCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  const isAuthPage = AUTH_PAGES.has(pathname);
  const isPublicPage = PUBLIC_PAGES.has(pathname);

  // 3. Authenticated visitors hitting login/signup go to /dashboard
  if (hasSessionCookie && isAuthPage && !isPrefetch) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // 4. Allow public landing, legal, and auth pages
  if (isPublicPage || isAuthPage) {
    return NextResponse.next();
  }

  // 5. Cookie-presence gate for portal navigations (PortalLayout validates DB session)
  if (!hasSessionCookie) {
    if (isPrefetch) {
      return NextResponse.next();
    }
    const loginUrl = new URL("/login", req.url);
    if (pathname !== "/dashboard") {
      loginUrl.searchParams.set("returnUrl", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
