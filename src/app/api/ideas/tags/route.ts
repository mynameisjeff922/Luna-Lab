import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { badRequest, readBody } from "@/lib/validate";
import { z } from "zod";

/** The user's custom tag names (defaults live in code, not the DB). */

export const dynamic = "force-dynamic";

/** A usable tag: a string with something other than spaces in it. Stored as sent. */
const tagName = z.string().refine((t) => t.trim().length > 0);
const tagsBody = z.object({ tag: z.unknown().optional(), tags: z.unknown().optional() });

export async function POST(req: Request) {
  // `{ tag }` or `{ tags: [...] }`. Blank or non-string entries are skipped
  // rather than failing the batch; only a request with no usable tag is refused.
  const body = await readBody(req, tagsBody, "Expected { tag } or { tags }.");
  if (!body.ok) return body.response;
  const incoming: unknown[] = Array.isArray(body.data.tags) ? body.data.tags : [body.data.tag];
  const tags = incoming.filter((t): t is string => tagName.safeParse(t).success);

  if (tags.length === 0) return badRequest("Expected { tag } or { tags }.");

  const { error } = await getSupabase()
    .from("idea_board_tags")
    .upsert(tags.map((tag) => ({ tag })));

  if (error) return serverError("POST /api/ideas/tags", error);
  return NextResponse.json({ ok: true, count: tags.length });
}
