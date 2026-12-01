import { NextResponse } from "next/server";
import { serverError } from "@/lib/api-errors";
import { readJobDetail } from "@/lib/jobs-server";
import { badRequest } from "@/lib/validate";

/**
 * A post's full text and poster, for the detail panel. The first time a post
 * is opened its page is read from the site and stored, so later opens are a
 * plain read; that write is a cache of public text, which is why a GET may
 * make it.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("Expected ?id=.");
  const { data, error } = await readJobDetail(id);
  if (error) return serverError("GET /api/jobs/detail", error);
  if (!data) return NextResponse.json({ error: "That post is no longer stored." }, { status: 404 });
  return NextResponse.json(data);
}
