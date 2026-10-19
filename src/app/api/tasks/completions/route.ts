import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";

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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Tick: insert the completion. Idempotent via UNIQUE (task_id, period_start). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const taskId = typeof body?.taskId === "string" ? body.taskId : null;
  const periodStart = typeof body?.periodStart === "string" ? body.periodStart : null;

  if (!taskId || !periodStart || !ISO_DATE.test(periodStart)) {
    return NextResponse.json({ error: "Expected { taskId, periodStart: 'yyyy-mm-dd' }." }, { status: 400 });
  }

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
  const body = await req.json().catch(() => null);
  const taskId = typeof body?.taskId === "string" ? body.taskId : null;
  const periodStart = typeof body?.periodStart === "string" ? body.periodStart : null;

  if (!taskId) return NextResponse.json({ error: "Expected { taskId }." }, { status: 400 });
  if (periodStart && !ISO_DATE.test(periodStart)) {
    return NextResponse.json({ error: "periodStart must be yyyy-mm-dd." }, { status: 400 });
  }

  const query = getSupabase().from("task_completions").delete().eq("task_id", taskId);
  const { error } = periodStart ? await query.eq("period_start", periodStart) : await query;

  if (error) return serverError("DELETE /api/tasks/completions", error);
  return NextResponse.json({ ok: true });
}
