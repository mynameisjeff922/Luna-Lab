import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import { isValidItem, itemToRow, rowToItem, type IdeaRow } from "@/lib/ideas";

/**
 * Idea Board persistence. GET is public (reads are open app-wide); POST/PATCH/
 * DELETE are gated by src/middleware.ts, which requires the shared-password
 * session cookie before the handler ever runs.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getSupabase();

  // Paged, with `id` breaking ties: several ideas captured in the same second
  // share a created_at, and paging over a non-unique order can repeat one row
  // and drop another.
  const [items, tags] = await Promise.all([
    selectAll<IdeaRow>((from, to) =>
      supabase
        .from("idea_board_items")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    selectAll<{ tag: string }>((from, to) =>
      supabase.from("idea_board_tags").select("tag").order("tag").range(from, to),
    ),
  ]);

  if (items.error) return NextResponse.json({ error: items.error.message }, { status: 500 });
  if (tags.error) return NextResponse.json({ error: tags.error.message }, { status: 500 });

  return NextResponse.json({
    items: items.data.map(rowToItem),
    tags: tags.data.map((t) => t.tag),
  });
}

/** Create one item, or bulk-insert many (used by the one-time localStorage import). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const incoming = Array.isArray(body?.items) ? body.items : [body?.item];

  if (incoming.length === 0 || !incoming.every(isValidItem)) {
    return NextResponse.json({ error: "Invalid idea payload." }, { status: 400 });
  }

  const { error } = await getSupabase()
    .from("idea_board_items")
    .upsert(incoming.map(itemToRow));

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, count: incoming.length });
}

/** Partial update of a single item. */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id || typeof body?.patch !== "object" || body.patch === null) {
    return NextResponse.json({ error: "Expected { id, patch }." }, { status: 400 });
  }

  // Whitelist the mutable columns so a stray client field can't touch id/created_at.
  const patch = body.patch as Record<string, unknown>;
  const update: Record<string, unknown> = {};
  if (typeof patch.title === "string") update.title = patch.title;
  if (typeof patch.notes === "string") update.notes = patch.notes;
  if (Array.isArray(patch.tags) && patch.tags.every((t) => typeof t === "string")) update.tags = patch.tags;
  if (patch.priority === "high" || patch.priority === "medium" || patch.priority === "low") {
    update.priority = patch.priority;
  }
  if (patch.status === "idea" || patch.status === "planned" || patch.status === "done") {
    update.status = patch.status;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No updatable fields in patch." }, { status: 400 });
  }

  const { error } = await getSupabase().from("idea_board_items").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : null;
  if (!id) return NextResponse.json({ error: "Expected { id }." }, { status: 400 });

  const { error } = await getSupabase().from("idea_board_items").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
