import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";

/**
 * Ticking a subtask for a period. Mirrors /api/tasks/completions exactly: the
 * period key is computed client-side and sent here, because only the client
 * knows the user's Manila calendar day — deriving it from the server clock
 * would mis-file every tick made before 08:00 PH time.
 *
 * The parent's completion is NOT written here. It is derived from these rows
 * (derivedParentCompletions in src/lib/tasks.ts), so there is exactly one
 * source of truth and no way for parent and children to disagree.
 *
 * Gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const subtaskId = typeof body?.subtaskId === "string" ? body.subtaskId : null;
  const periodStart = typeof body?.periodStart === "string" ? body.periodStart : null;

  if (!subtaskId || !periodStart || !ISO_DATE.test(periodStart)) {
    return NextResponse.json({ error: "Expected { subtaskId, periodStart: 'yyyy-mm-dd' }." }, { status: 400 });
  }

  const { error } = await getSupabase()
    .from("subtask_completions")
    .upsert({ subtask_id: subtaskId, period_start: periodStart }, { onConflict: "subtask_id,period_start" });

  if (error) return serverError("POST /api/tasks/subtasks/completions", error);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const subtaskId = typeof body?.subtaskId === "string" ? body.subtaskId : null;
  const periodStart = typeof body?.periodStart === "string" ? body.periodStart : null;

  if (!subtaskId || !periodStart || !ISO_DATE.test(periodStart)) {
    return NextResponse.json({ error: "Expected { subtaskId, periodStart: 'yyyy-mm-dd' }." }, { status: 400 });
  }

  const { error } = await getSupabase()
    .from("subtask_completions")
    .delete()
    .eq("subtask_id", subtaskId)
    .eq("period_start", periodStart);

  if (error) return serverError("DELETE /api/tasks/subtasks/completions", error);
  return NextResponse.json({ ok: true });
}
