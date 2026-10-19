/**
 * Structured error logging. One JSON line per failure, so Vercel's log search
 * can filter on `operation` and the lines read the same wherever they come from.
 *
 * Deliberately no "use client" and no server-only imports: route handlers,
 * instrumentation and client error boundaries all use it.
 *
 * What it never writes: request bodies, cookies, headers, env values, or a
 * Postgres error's `details` — on a constraint violation that field quotes the
 * failing row ("Failing row contains (…)"), which here means real balances and
 * descriptions. Callers pass only the context they choose, as plain scalars.
 */

type Context = Record<string, string | number | boolean | null | undefined>;

interface Described {
  message: string;
  code?: string;
  name?: string;
  stack?: string;
}

/** Pull the safe parts out of whatever was thrown or returned. */
function describe(error: unknown): Described {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return {
      name: error.name,
      message: error.message,
      code: typeof code === "string" ? code : undefined,
      stack: error.stack,
    };
  }
  // Supabase/PostgREST hand back plain { message, code, details, hint } objects.
  if (typeof error === "object" && error !== null) {
    const { message, code } = error as { message?: unknown; code?: unknown };
    return {
      message: typeof message === "string" ? message : "Unknown error",
      code: typeof code === "string" ? code : undefined,
    };
  }
  return { message: typeof error === "string" ? error : "Unknown error" };
}

export function logError(operation: string, error: unknown, context: Context = {}): void {
  console.error(
    JSON.stringify({
      level: "error",
      time: new Date().toISOString(),
      operation,
      ...describe(error),
      ...context,
    }),
  );
}
