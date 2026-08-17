import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { isCadence, rowToCompletion, rowToTask, type CompletionRow, type TaskRow } from "@/lib/tasks";

/**
 * Task definitions. GET returns tasks plus their completion history in one
 * round trip — every consistency figure needs both, and splitting them would
 * mean the UI could render a streak against a stale task list.
 *
 * Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

/** Completions older than this aren't needed: the widest stat window is 30 months. */
const HISTORY_DAYS = 400;

export async function GET() {
  const supabase = getSupabase();
  const since = new Date();
  since.setDate(since.getDate() - HISTORY_DAYS);
  const sinceIso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`;

  const [tasks, completions] = await Promise.all([
    supabase.from("tasks").select("id, title, cadence, link, sort_order, archived").order("sort_order"),
    supabase.from("task_completions").select("task_id, period_start, completed_at").gte("period_start", sinceIso),
  ]);

  if (tasks.error) return NextResponse.json({ error: tasks.error.message }, { status: 500 });
  if (completions.error) return NextResponse.json({ error: completions.error.message }, { status: 500 });

  return NextResponse.json({
    tasks: (tasks.data as TaskRow[]).map(rowToTask),
    completions: (completions.data as CompletionRow[]).map(rowToCompletion),
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";

  if (!title) return NextResponse.json({ error: "A title is required." }, { status: 400 });
  if (!isCadence(body?.cadence)) return NextResponse.json({ error: "Unknown cadence." }, { status: 400 });

  const row = {
    id: typeof body.id === "string" ? body.id : crypto.randomUUID(),
    title,
    cadence: body.cadence,
    link: typeof body.link === "string" && body.link.trim() ? body.link.trim() : null,
    sort_order: typeof body.sortOrder === "number" ? body.sortOrder : 0,
  };

  const { error } = await getSupabase().from("tasks").insert(row);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: row.id });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id || typeof body?.patch !== "object" || body.patch === null) {
    return NextResponse.json({ error: "Expected { id, patch }." }, { status: 400 });
  }

  const patch = body.patch as Record<string, unknown>;
  const update: Record<string, unknown> = {};
  if (typeof patch.title === "string" && patch.title.trim()) update.title = patch.title.trim();
  if (isCadence(patch.cadence)) update.cadence = patch.cadence;
  if (patch.link === null || typeof patch.link === "string") update.link = patch.link || null;
  if (typeof patch.sortOrder === "number") update.sort_order = patch.sortOrder;
  if (typeof patch.archived === "boolean") update.archived = patch.archived;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("tasks").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/**
 * There is deliberately no DELETE. Removing a task would cascade its
 * completions away (task_completions.task_id ... on delete cascade) and
 * silently rewrite past consistency figures. Retiring a task from the routine
 * is `PATCH { archived: true }`, which keeps the history intact and is
 * reversible. If a row ever genuinely needs destroying, that's a deliberate
 * act for the Supabase dashboard, not a button in the UI.
 */
