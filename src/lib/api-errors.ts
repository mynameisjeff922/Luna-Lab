import { NextResponse } from "next/server";
import { logError } from "@/lib/log";

/**
 * The 500 every route returns when Supabase reports an error: log it, then
 * answer with the same message the client already shows. Before this, a failed
 * write reached the browser and nowhere else, so nothing was left to look back
 * at once the tab closed.
 */
export function serverError(operation: string, error: { message: string }, status = 500) {
  logError(operation, error);
  return NextResponse.json({ error: error.message }, { status });
}
