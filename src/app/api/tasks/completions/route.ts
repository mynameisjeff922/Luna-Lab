import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { idField, isoDate, readBody } from "@/lib/validate";
import { z } from "zod";

/**
 * Ticking and un-ticking a task for a period.
 *
 * The period key is computed on the client and sent here, because only the
 * client knows the user's local calendar day. Deriving it server-side would
 * use the server's timezone — on Vercel that's UTC, which would roll "today"
 * over at 08:00 Philippine time and tick the wrong day for eight hours daily.
 *
 * Gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const tick = z.object({ taskId: idField, periodStart: isoDate });

/**
 * periodStart is optional on un-tick (no period clears every tick of the
 * task), but when present it must be a real date. A malformed one used to
 * read as "absent" and clear the whole history; now it's refused.
 */
const untick = z.object({ taskId: idField, periodStart: isoDate.nullish() });

/** Tick: insert the completion. Idempotent via UNIQUE (task_id, period_start). */
export async function POST(req: Request) {
  const body = await readBody(req, tick, "Expected { taskId, periodStart: 'yyyy-mm-dd' }.");
  if (!body.ok) return body.response;
  const { taskId, periodStart } = body.data;

  const { error } = await getSupabase()
    .from("task_completions")
    .upsert({ task_id: taskId, period_start: periodStart }, { onConflict: "task_id,period_start" });

  if (error) return serverError("POST /api/tasks/completions", error);
  return NextResponse.json({ ok: true });
}

/**
 * Un-tick. For a `once` task the client sends no periodStart, because the row
 * to remove could carry any date — whichever day it happened to be done.
 */
export async function DELETE(req: Request) {
  const body = await readBody(req, untick, "Expected { taskId, periodStart?: 'yyyy-mm-dd' }.");
  if (!body.ok) return body.response;
  const { taskId, periodStart } = body.data;

  const query = getSupabase().from("task_completions").delete().eq("task_id", taskId);
  const { error } = periodStart ? await query.eq("period_start", periodStart) : await query;

  if (error) return serverError("DELETE /api/tasks/completions", error);
  return NextResponse.json({ ok: true });
}
