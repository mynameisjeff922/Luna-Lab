import { NextResponse } from "next/server";

/**
 * Smoke-test endpoint for the write password-gate: GET is always open, POST
 * only succeeds with a valid session cookie (enforced by src/middleware.ts
 * before this handler ever runs). Doubles as a general health check.
 */

export async function GET() {
  return NextResponse.json({ ok: true });
}

export async function POST() {
  return NextResponse.json({ ok: true, authenticated: true });
}
