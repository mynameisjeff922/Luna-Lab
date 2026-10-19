import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { itemToRow, type IdeaItem } from "@/lib/ideas";
import { serverError } from "@/lib/api-errors";
import { readIdeaBoard } from "@/lib/ideas-server";
import { idBody, lenient, patchBody, readBody } from "@/lib/validate";
import { z } from "zod";

/**
 * Idea Board persistence. GET is public (reads are open app-wide); POST/PATCH/
 * DELETE are gated by src/middleware.ts, which requires the shared-password
 * session cookie before the handler ever runs.
 */

export const dynamic = "force-dynamic";

const priority = z.enum(["high", "medium", "low"]);
const status = z.enum(["idea", "planned", "done"]);

/** A whole idea, as the client creates it (and as the one-time import sends them). */
const ideaItem = z.object({
  id: z.string(),
  title: z.string(),
  notes: z.string(),
  tags: z.array(z.string()),
  priority,
  status,
  createdAt: z.number(),
}) satisfies z.ZodType<IdeaItem>;

/** `{ item }`, or `{ items: [...] }` for the bulk import. */
const ideasCreate = z.union([z.object({ items: z.array(ideaItem).min(1) }), z.object({ item: ideaItem })]);

const ideaPatch = z.object({
  title: lenient(z.string()),
  notes: lenient(z.string()),
  tags: lenient(z.array(z.string())),
  priority: lenient(priority),
  status: lenient(status),
});

export async function GET() {
  const { data, error } = await readIdeaBoard();
  if (error) return serverError("GET /api/ideas", error);
  return NextResponse.json(data);
}

/** Create one item, or bulk-insert many (used by the one-time localStorage import). */
export async function POST(req: Request) {
  const body = await readBody(req, ideasCreate, "Invalid idea payload.");
  if (!body.ok) return body.response;
  const incoming = "items" in body.data ? body.data.items : [body.data.item];

  const { error } = await getSupabase()
    .from("idea_board_items")
    .upsert(incoming.map(itemToRow));

  if (error) return serverError("POST /api/ideas", error);
  return NextResponse.json({ ok: true, count: incoming.length });
}

/** Partial update of a single item. */
export async function PATCH(req: Request) {
  const body = await readBody(req, patchBody(ideaPatch), "Expected { id, patch }.");
  if (!body.ok) return body.response;
  const { id, patch } = body.data;

  // The schema whitelists the mutable columns, so a stray client field can't
  // touch id/created_at.
  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.notes !== undefined) update.notes = patch.notes;
  if (patch.tags !== undefined) update.tags = patch.tags;
  if (patch.priority !== undefined) update.priority = patch.priority;
  if (patch.status !== undefined) update.status = patch.status;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("idea_board_items").update(update).eq("id", id);
  if (error) return serverError("PATCH /api/ideas", error);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await readBody(req, idBody, "Expected { id }.");
  if (!body.ok) return body.response;
  const { id } = body.data;

  const { error } = await getSupabase().from("idea_board_items").delete().eq("id", id);
  if (error) return serverError("DELETE /api/ideas", error);
  return NextResponse.json({ ok: true });
}
