import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidCronAuth, isValidSession } from "@/lib/session";

// Node runtime (not Edge) so session.ts can use Node's `crypto` module directly.
export const runtime = "nodejs";

/** Write endpoints that must stay reachable without a session (you need them to *get* a session). */
const UNPROTECTED_WRITE_PATHS = new Set(["/api/auth/login", "/api/auth/logout"]);

/**
 * Password gate for Supabase writes: reads (GET/HEAD) are always open,
 * matching the "single-user, no auth anywhere" scope; every other method
 * under /api/* requires the signed session cookie set by /api/auth/login.
 */
export function middleware(req: NextRequest) {
  // Scheduled jobs answer to the cron secret, whatever the method, so no
  // route under /api/cron can run on an open URL.
  if (req.nextUrl.pathname.startsWith("/api/cron/")) {
    if (isValidCronAuth(req.headers.get("authorization"))) return NextResponse.next();
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (req.method === "GET" || req.method === "HEAD") return NextResponse.next();
  if (UNPROTECTED_WRITE_PATHS.has(req.nextUrl.pathname)) return NextResponse.next();

  const session = req.cookies.get(SESSION_COOKIE)?.value;
  if (!isValidSession(session)) {
    return NextResponse.json(
      { error: "Unauthorized — sign in at /login." },
      { status: 401 },
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
