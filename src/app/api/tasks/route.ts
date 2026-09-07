import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import {
  isCadence,
  rowToCompletion,
  rowToSubtask,
  rowToSubtaskCompletion,
  rowToTask,
  type CompletionRow,
  type SubtaskCompletionRow,
  type SubtaskRow,
  type TaskRow,
} from "@/lib/tasks";

/**
 * Task definitions. GET returns tasks plus their completion history in one
 * round trip — every consistency figure needs both, and splitting them would
 * mean the UI could render a streak against a stale task list.
 *
 * Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

/**
 * Covers the widest stat window: 30 monthly periods is ~30 months, so 400 days
 * silently capped monthly consistency at roughly 13 of 30 periods.
 */
const HISTORY_DAYS = 1000;

export async function GET() {
  const supabase = getSupabase();
  const since = new Date();
  since.setDate(since.getDate() - HISTORY_DAYS);
  const sinceIso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`;

  // Every one of these pages. The two completion tables always did; `tasks`
  // and `task_subtasks` did not, and would have started silently truncating
  // the moment either passed 1000 rows.
  //
  // Each orders by `id` last. `sort_order` and `period_start` both tie freely
  // — a whole month of ticks shares very few distinct period_starts — and
  // paging over a non-deterministic order can hand back one row twice and
  // skip another, which would corrupt every streak and percentage on the
  // board without erroring anywhere.
  const [tasks, completions, subtasks, subtaskCompletions] = await Promise.all([
    selectAll<TaskRow>((from, to) =>
      supabase
        .from("tasks")
        .select("id, title, cadence, link, sort_order, archived, created_at, due_date")
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    selectAll<CompletionRow>((from, to) =>
      supabase
        .from("task_completions")
        .select("task_id, period_start, completed_at")
        .gte("period_start", sinceIso)
        .order("period_start")
        .order("id")
        .range(from, to),
    ),
    selectAll<SubtaskRow>((from, to) =>
      supabase
        .from("task_subtasks")
        .select("id, task_id, title, group_key, sort_order, archived")
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    selectAll<SubtaskCompletionRow>((from, to) =>
      supabase
        .from("subtask_completions")
        .select("subtask_id, period_start")
        .gte("period_start", sinceIso)
        .order("period_start")
        .order("id")
        .range(from, to),
    ),
  ]);

  if (tasks.error) return NextResponse.json({ error: tasks.error.message }, { status: 500 });
  if (completions.error) return NextResponse.json({ error: completions.error.message }, { status: 500 });
  if (subtasks.error) return NextResponse.json({ error: subtasks.error.message }, { status: 500 });
  if (subtaskCompletions.error) {
    return NextResponse.json({ error: subtaskCompletions.error.message }, { status: 500 });
  }

  return NextResponse.json({
    tasks: tasks.data.map(rowToTask),
    completions: completions.data.map(rowToCompletion),
    subtasks: subtasks.data.map(rowToSubtask),
    subtaskCompletions: subtaskCompletions.data.map(rowToSubtaskCompletion),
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
        due_date:
      typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ? body.dueDate : null,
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
    // null clears a deadline; a yyyy-mm-dd string sets one. Anything else is ignored.
  if (patch.dueDate === null) update.due_date = null;
  else if (typeof patch.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate)) {
    update.due_date = patch.dueDate;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const supabase = getSupabase();

  // A cadence change reinterprets every existing completion: a daily task done
  // on a Tuesday is keyed to that date, but as a weekly task the lookup asks
  // for that week's Monday and would silently find nothing. So the history has
  // to be rebuilt, and the rebuild has to be all-or-nothing.
  //
  // rekey_task_cadence (migration 0016) does the whole thing in one
  // transaction: it locks the task, rebuilds its completions AND its subtasks'
  // completions, and applies the cadence. Previously this was a read, a
  // delete-everything and an insert as three separate requests, so a failure
  // between the last two emptied the history outright, and a tick arriving
  // mid-flight was deleted without being re-keyed. Neither is reachable now —
  // the database either commits all of it or none of it.
  let rekeyed = 0;
  let subtaskRekeyed = 0;
  if (typeof update.cadence === "string") {
    const { data, error } = await supabase.rpc("rekey_task_cadence", {
      p_task_id: id,
      p_cadence: update.cadence,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const result = (data ?? {}) as { rekeyed?: number; subtaskRekeyed?: number };
    rekeyed = result.rekeyed ?? 0;
    subtaskRekeyed = result.subtaskRekeyed ?? 0;

    // The function applied the cadence itself, inside that same transaction.
    // Writing it again here would be redundant, and would reintroduce the gap
    // between "history rebuilt" and "cadence changed" that it exists to close.
    delete update.cadence;
  }

  // Only cadence was patched, and the function already handled it.
  if (Object.keys(update).length > 0) {
    const { error } = await supabase.from("tasks").update(update).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, rekeyed, subtaskRekeyed });
}

/**
 * There is deliberately no DELETE. Removing a task would cascade its
 * completions away (task_completions.task_id ... on delete cascade) and
 * silently rewrite past consistency figures. Retiring a task from the routine
 * is `PATCH { archived: true }`, which keeps the history intact and is
 * reversible. If a row ever genuinely needs destroying, that's a deliberate
 * act for the Supabase dashboard, not a button in the UI.
 */
