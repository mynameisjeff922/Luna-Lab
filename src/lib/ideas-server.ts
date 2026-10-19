import "server-only";
import { getSupabase, selectAll, type ReadResult } from "@/lib/supabase";
import { rowToItem, type IdeaItem, type IdeaRow } from "@/lib/ideas";

/**
 * The Idea Board's data, shared by GET /api/ideas and the /ideas page, which
 * renders it on the server so the board arrives filled in. Server-only: it
 * goes through the service-role client.
 */

export interface IdeaBoardData {
  items: IdeaItem[];
  tags: string[];
}

export async function readIdeaBoard(): Promise<ReadResult<IdeaBoardData>> {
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

  if (items.error) return { data: null, error: items.error };
  if (tags.error) return { data: null, error: tags.error };

  return {
    data: { items: items.data.map(rowToItem), tags: tags.data.map((t) => t.tag) },
    error: null,
  };
}
