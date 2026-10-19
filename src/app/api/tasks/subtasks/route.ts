import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";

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

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const taskId = typeof body?.taskId === "string" ? body.taskId : null;
  const title = typeof body?.title === "string" ? body.title.trim() : "";

  if (!taskId) return NextResponse.json({ error: "Expected { taskId }." }, { status: 400 });
  if (!title) return NextResponse.json({ error: "A title is required." }, { status: 400 });

  const row = {
    id: typeof body.id === "string" ? body.id : crypto.randomUUID(),
    task_id: taskId,
    title,
    group_key: typeof body.groupKey === "string" && body.groupKey.trim() ? body.groupKey.trim() : "main",
    sort_order: typeof body.sortOrder === "number" ? body.sortOrder : 0,
  };

  const { error } = await getSupabase().from("task_subtasks").insert(row);
  if (error) return serverError("POST /api/tasks/subtasks", error);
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
  if (typeof patch.groupKey === "string" && patch.groupKey.trim()) update.group_key = patch.groupKey.trim();
  if (typeof patch.sortOrder === "number") update.sort_order = patch.sortOrder;
  if (typeof patch.archived === "boolean") update.archived = patch.archived;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("task_subtasks").update(update).eq("id", id);
  if (error) return serverError("PATCH /api/tasks/subtasks", error);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Expected { id }." }, { status: 400 });

  const { error } = await getSupabase().from("task_subtasks").delete().eq("id", id);
  if (error) return serverError("DELETE /api/tasks/subtasks", error);
  return NextResponse.json({ ok: true });
}
