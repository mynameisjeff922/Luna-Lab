import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";

/** The user's custom tag names (defaults live in code, not the DB). */

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const incoming: unknown[] = Array.isArray(body?.tags) ? body.tags : [body?.tag];
  const tags = incoming.filter((t): t is string => typeof t === "string" && t.trim().length > 0);

  if (tags.length === 0) {
    return NextResponse.json({ error: "Expected { tag } or { tags }." }, { status: 400 });
  }

  const { error } = await getSupabase()
    .from("idea_board_tags")
    .upsert(tags.map((tag) => ({ tag })));

  if (error) return serverError("POST /api/ideas/tags", error);
  return NextResponse.json({ ok: true, count: tags.length });
}
