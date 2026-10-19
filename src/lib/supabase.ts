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
    global: { fetch: fetchWithTimeout },
  });
  return client;
}

/**
 * supabase-js sets no timeout, so a stalled connection held the request open
 * until the platform killed the whole function. This fails it with an error
 * the route can report instead. Generous enough for the sync's single
 * all-rows RPC; every other call here finishes in well under a second.
 */
const REQUEST_TIMEOUT_MS = 20_000;

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
}

/** PostgREST caps a single response at 1000 rows, whether or not you asked. */
const PAGE_SIZE = 1000;

interface PageResult {
  data: unknown[] | null;
  error: { message: string } | null;
}

/**
 * Read every row a query matches, a page at a time.
 *
 * A plain `select()` silently returns the first 1000 rows and no indication
 * that it stopped there, which has now caused four real bugs in this app —
 * the transactions import, getTransactions, the tasks GET and the itinerary
 * GET. Silent truncation is the failure mode: the page still renders, it is
 * just quietly missing data.
 *
 * Takes a callback rather than a query, because each caller needs its own
 * columns, filters and ordering; only the ranging is shared. The result keeps
 * Supabase's `{ data, error }` shape so call sites read exactly as they did
 * with a single select.
 */
export async function selectAll<T>(
  page: (from: number, to: number) => PromiseLike<PageResult>,
): Promise<{ data: T[]; error: null } | { data: null; error: { message: string } }> {
  const all: T[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };

    const rows = (data ?? []) as T[];
    all.push(...rows);
    // A short page is the last page. Ordering must be stable for this to be
    // correct across pages, so every caller orders by something.
    if (rows.length < PAGE_SIZE) break;
  }

  return { data: all, error: null };
}

/** What the shared server readers (`*-server.ts`) return: Supabase's own shape. */
export type ReadResult<T> = { data: T; error: null } | { data: null; error: { message: string } };
