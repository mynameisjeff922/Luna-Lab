import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { tailorFor } from "@/lib/jobs-server";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";
import { badRequest } from "@/lib/validate";

/**
 * The KISS note and suggested resume for a post in the list.
 *
 * Unlike every other read in the app, this one needs a session: its answer
 * carries the career bank's contact details and work history, and reads are
 * otherwise open to anyone with the link.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const store = await cookies();
  if (!isValidSession(store.get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "Sign in to see your tailored note and resume." }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("Expected ?id=.");

  const post = await getSupabase().from("job_posts").select("title, company, skills, niche").eq("id", id).maybeSingle();
  if (post.error) return serverError("GET /api/jobs/tailor", post.error);
  if (!post.data) return NextResponse.json({ error: "That post is no longer stored." }, { status: 404 });

  const { data, error } = await tailorFor({
    title: post.data.title as string,
    company: post.data.company as string | null,
    skills: (post.data.skills as string[]) ?? [],
    niche: post.data.niche as string | null,
  });
  if (error) return serverError("GET /api/jobs/tailor", error);
  if ("problem" in data) return NextResponse.json({ error: data.problem }, { status: 404 });
  return NextResponse.json(data);
}
