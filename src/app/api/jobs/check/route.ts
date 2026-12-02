import { NextResponse } from "next/server";
import { z } from "zod";
import { serverError } from "@/lib/api-errors";
import { checkLink } from "@/lib/jobs-server";
import { badRequest, lenient, readBody } from "@/lib/validate";

/**
 * Score and tailor a post from its link without adding it to the list (the
 * /jobs/check page). A POST, so src/middleware.ts requires a session — the
 * answer carries the career bank's contact details — and so pasted post text
 * can travel in the body.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const checkBody = z.object({
  url: z.string({ error: "Paste the link to the job post." }).trim().min(1, { error: "Paste the link to the job post." }),
  title: lenient(z.string().max(300)),
  company: lenient(z.string().max(200)),
  salary: lenient(z.string().max(200)),
  description: lenient(z.string().max(30_000)),
});

export async function POST(req: Request) {
  const body = await readBody(req, checkBody);
  if (!body.ok) return body.response;
  const { data, error } = await checkLink(body.data);
  if (error) return serverError("POST /api/jobs/check", error);
  if ("problem" in data) return badRequest(data.problem);
  return NextResponse.json(data);
}
