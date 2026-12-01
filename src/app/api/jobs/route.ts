import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { addManualJob, readJobBoard } from "@/lib/jobs-server";
import { badRequest, lenient, patchBody, readBody } from "@/lib/validate";

/**
 * Job Hunt's posts. GET is the whole board (posts, fit scores, applications);
 * POST adds a post by link — the way JobStreet posts get in, since that site
 * can't be read automatically; PATCH hides a post ("Not interested") or
 * brings it back. Writes are gated by src/middleware.ts.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await readJobBoard();
  if (error) return serverError("GET /api/jobs", error);
  return NextResponse.json(data);
}

const manualJob = z.object({
  url: z.string({ error: "Paste the link to the job post." }).trim().min(1, { error: "Paste the link to the job post." }),
  title: lenient(z.string().max(300)),
  company: lenient(z.string().max(200)),
  location: lenient(z.string().max(200)),
  salary: lenient(z.string().max(200)),
  workType: lenient(z.string().max(100)),
  description: lenient(z.string().max(30_000)),
});

export async function POST(req: Request) {
  const body = await readBody(req, manualJob);
  if (!body.ok) return body.response;
  const { data, error } = await addManualJob(body.data);
  if (error) return serverError("POST /api/jobs", error);
  // A link that can't be used is the user's to fix, not a server failure.
  if ("problem" in data) return badRequest(data.problem);
  return NextResponse.json(data);
}

const jobPatch = patchBody(z.object({ hidden: lenient(z.boolean()) }));

export async function PATCH(req: Request) {
  const body = await readBody(req, jobPatch, "Expected { id, patch }.");
  if (!body.ok) return body.response;
  const { id, patch } = body.data;
  if (patch.hidden === undefined) return badRequest("Nothing to change.");

  const { error } = await getSupabase().from("job_posts").update({ hidden: patch.hidden }).eq("id", id);
  if (error) return serverError("PATCH /api/jobs", error);
  return NextResponse.json({ ok: true });
}
