import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * Password-gate session for Supabase writes (see AGENTS.md's Supabase access
 * rule: reads stay open, writes require this cookie). Not full auth — a
 * single shared password, checked here and set as a signed, expiring cookie
 * so we don't need a sessions table just to gate writes.
 */

export const SESSION_COOKIE = "dashboard_session";
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value) {
    throw new Error("SESSION_SECRET is not set. Add it to .env.local (see .env.example).");
  }
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("hex");
}

/** Constant-time string comparison — used for both the password and the signature check. */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Compares a submitted password against `DASHBOARD_PASSWORD` in constant time. */
export function passwordMatches(candidate: string): boolean {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) return false;
  return safeEqual(candidate, expected);
}

/** New signed cookie value, valid for SESSION_TTL_MS from now. */
export function createSessionValue(): string {
  const expires = Date.now() + SESSION_TTL_MS;
  return `${expires}.${sign(String(expires))}`;
}

/** Verifies a cookie value's signature and that it hasn't expired. */
export function isValidSession(value: string | undefined): boolean {
  if (!value) return false;
  const [expiresRaw, signature] = value.split(".");
  if (!expiresRaw || !signature) return false;

  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || Date.now() > expires) return false;

  return safeEqual(signature, sign(expiresRaw));
}

export const SESSION_MAX_AGE_SECONDS = SESSION_TTL_MS / 1000;

/**
 * Scheduled calls (POST /api/cron/*) carry `Authorization: Bearer <CRON_SECRET>`
 * instead of the session cookie: Supabase's pg_cron makes them, and it has no
 * way to sign in. Refused outright when the secret is unset or too short to
 * be a secret.
 */
export function isValidCronAuth(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !header) return false;
  return safeEqual(header, `Bearer ${secret}`);
}
