import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import {
  isCadence,
  periodStartFor,
  rowToCompletion,
  rowToSubtask,
  rowToSubtaskCompletion,
  rowToTask,
  todayInAppZone,
  type Cadence,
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
  // for that week's Monday and would silently find nothing. Re-key the history
  // to the new cadence so it keeps counting.
  let rekeyed = 0;
  if (typeof update.cadence === "string") {
    const current = await supabase.from("tasks").select("cadence").eq("id", id).maybeSingle();
    if (current.error) return NextResponse.json({ error: current.error.message }, { status: 500 });

    if (current.data && current.data.cadence !== update.cadence) {
      const nextCadence = update.cadence as Cadence;
      // This MUST page. Everything read here is deleted and rewritten below,
      // so a plain select would read the first 1000 completions, delete all
      // of them however many there are, and re-insert only the 1000 it saw —
      // permanently destroying the rest of a history this app is otherwise
      // careful never to delete.
      const existing = await selectAll<{ period_start: string; completed_at: string | null }>((from, to) =>
        supabase
          .from("task_completions")
          .select("period_start, completed_at")
          .eq("task_id", id)
          .order("period_start")
          .order("id")
          .range(from, to),
      );
      if (existing.error) return NextResponse.json({ error: existing.error.message }, { status: 500 });

      const rows = existing.data;
      if (rows.length > 0) {
        // Re-bucket on when it was actually done, then dedupe: several daily
        // ticks inside one week legitimately collapse to a single weekly tick.
        const periods = new Map<string, string | null>();
        for (const row of rows) {
          const when = row.completed_at ? new Date(row.completed_at) : null;
          const day = when && !Number.isNaN(when.getTime()) ? todayInAppZone(when) : null;
          const key = day ? periodStartFor(nextCadence, day) : row.period_start;
          // Keep the earliest tick when several collapse into one bucket, so
          // completed_at still points at when the work actually happened.
          const prev = periods.get(key);
          if (prev === undefined || (row.completed_at && prev && row.completed_at < prev)) {
            periods.set(key, row.completed_at);
          }
        }

        const del = await supabase.from("task_completions").delete().eq("task_id", id);
        if (del.error) return NextResponse.json({ error: del.error.message }, { status: 500 });

        const ins = await supabase
          .from("task_completions")
          .insert(
            Array.from(periods, ([period_start, completed_at]) => ({
              task_id: id,
              period_start,
              ...(completed_at ? { completed_at } : {}),
            })),
          );
        if (ins.error) return NextResponse.json({ error: ins.error.message }, { status: 500 });
        rekeyed = periods.size;
      }
    }
  }

  const { error } = await supabase.from("tasks").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, rekeyed });
}

/**
 * There is deliberately no DELETE. Removing a task would cascade its
 * completions away (task_completions.task_id ... on delete cascade) and
 * silently rewrite past consistency figures. Retiring a task from the routine
 * is `PATCH { archived: true }`, which keeps the history intact and is
 * reversible. If a row ever genuinely needs destroying, that's a deliberate
 * act for the Supabase dashboard, not a button in the UI.
 */
