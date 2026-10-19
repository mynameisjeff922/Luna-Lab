import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { idBody, idField, lenient, patchBody, readBody, text } from "@/lib/validate";
import { z } from "zod";

/**
 * Subtask definitions. Read as part of GET /api/tasks; this route only writes.
 *
 * There is no DELETE-with-history concern here as there is for tasks: a
 * subtask carries no consistency figures of its own, and removing one changes
 * what its group requires going forward. Archiving is still offered so a
 * temporarily dropped exercise can come back without re-typing it.
 *
 * Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

const subtaskCreate = z.object(
  {
    taskId: z.string({ error: "Expected { taskId }." }).min(1, { error: "Expected { taskId }." }),
    title: z.string({ error: "A title is required." }).trim().min(1, { error: "A title is required." }),
    // Sent by the client so a retried create can't make a second row.
    id: lenient(idField),
    groupKey: lenient(text),
    sortOrder: lenient(z.number()),
  },
  { error: "Expected { taskId, title }." },
);

const subtaskPatch = z.object({
  title: lenient(text),
  groupKey: lenient(text),
  sortOrder: lenient(z.number()),
  archived: lenient(z.boolean()),
});

export async function POST(req: Request) {
  const body = await readBody(req, subtaskCreate);
  if (!body.ok) return body.response;
  const b = body.data;

  const row = {
    id: b.id ?? crypto.randomUUID(),
    task_id: b.taskId,
    title: b.title,
    group_key: b.groupKey ?? "main",
    sort_order: b.sortOrder ?? 0,
  };

  const { error } = await getSupabase().from("task_subtasks").insert(row);
  if (error) return serverError("POST /api/tasks/subtasks", error);
  return NextResponse.json({ ok: true, id: row.id });
}

export async function PATCH(req: Request) {
  const body = await readBody(req, patchBody(subtaskPatch), "Expected { id, patch }.");
  if (!body.ok) return body.response;
  const { id, patch } = body.data;

  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.groupKey !== undefined) update.group_key = patch.groupKey;
  if (patch.sortOrder !== undefined) update.sort_order = patch.sortOrder;
  if (patch.archived !== undefined) update.archived = patch.archived;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("task_subtasks").update(update).eq("id", id);
  if (error) return serverError("PATCH /api/tasks/subtasks", error);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await readBody(req, idBody, "Expected { id }.");
  if (!body.ok) return body.response;
  const { id } = body.data;

  const { error } = await getSupabase().from("task_subtasks").delete().eq("id", id);
  if (error) return serverError("DELETE /api/tasks/subtasks", error);
  return NextResponse.json({ ok: true });
}
