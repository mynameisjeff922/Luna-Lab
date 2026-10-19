import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { isCadence, type Cadence } from "@/lib/tasks";
import { readTaskBoard } from "@/lib/tasks-server";
import { idField, isoDate, lenient, patchBody, readBody, text } from "@/lib/validate";
import { z } from "zod";

/**
 * Task definitions. GET returns tasks plus their completion history in one
 * round trip — every consistency figure needs both, and splitting them would
 * mean the UI could render a streak against a stale task list.
 *
 * Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const cadence = z.custom<Cadence>(isCadence);

const taskCreate = z.object(
  {
    title: z.string({ error: "A title is required." }).trim().min(1, { error: "A title is required." }),
    cadence: z.custom<Cadence>(isCadence, { error: "Unknown cadence." }),
    // Sent by the client so a retried create can't make a second row.
    id: lenient(idField),
    link: lenient(text),
    sortOrder: lenient(z.number()),
    dueDate: lenient(isoDate),
  },
  { error: "Expected { title, cadence }." },
);

const taskPatch = z.object({
  title: lenient(text),
  cadence: lenient(cadence),
  link: lenient(z.string().nullable()),
  sortOrder: lenient(z.number()),
  archived: lenient(z.boolean()),
  dueDate: lenient(isoDate.nullable()),
});

export async function GET() {
  const { data, error } = await readTaskBoard();
  if (error) return serverError("GET /api/tasks", error);
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const body = await readBody(req, taskCreate);
  if (!body.ok) return body.response;
  const b = body.data;

  const row = {
    id: b.id ?? crypto.randomUUID(),
    title: b.title,
    cadence: b.cadence,
    link: b.link ?? null,
    sort_order: b.sortOrder ?? 0,
    due_date: b.dueDate ?? null,
  };

  const { error } = await getSupabase().from("tasks").insert(row);
  if (error) return serverError("POST /api/tasks", error);
  return NextResponse.json({ ok: true, id: row.id });
}

export async function PATCH(req: Request) {
  const body = await readBody(req, patchBody(taskPatch), "Expected { id, patch }.");
  if (!body.ok) return body.response;
  const { id, patch } = body.data;

  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.cadence !== undefined) update.cadence = patch.cadence;
  if (patch.link !== undefined) update.link = patch.link || null;
  if (patch.sortOrder !== undefined) update.sort_order = patch.sortOrder;
  if (patch.archived !== undefined) update.archived = patch.archived;
  // null clears a deadline; a yyyy-mm-dd string sets one. Anything else is ignored.
  if (patch.dueDate !== undefined) update.due_date = patch.dueDate;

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
    if (error) return serverError("PATCH /api/tasks", error);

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
    if (error) return serverError("PATCH /api/tasks", error);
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
