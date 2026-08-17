import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client using the service-role key, so it bypasses RLS
 * entirely. Never import this from a "use client" component or expose the
 * key to the browser — reads happen in server components, writes go through
 * API routes gated by src/middleware.ts + the shared-password session cookie
 * (src/lib/session.ts). No tables exist yet; this is the foundation the
 * per-feature migrations build on.
 */

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set. Add them to .env.local (see .env.example).",
    );
  }

  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  return client;
}
