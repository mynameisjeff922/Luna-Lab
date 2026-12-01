import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { readCareerBank } from "@/lib/jobs-server";
import { kissCvText, resumeText, tailorKissCv, tailorResume } from "@/lib/job-tailor";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";
import { badRequest } from "@/lib/validate";

/**
 * The KISS CV and suggested resume for one post.
 *
 * Unlike every other read in the app, this one needs a session: its answer
 * carries the career bank's contact details and work history, and reads are
 * otherwise open to anyone with the link.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const store = await cookies();
  if (!isValidSession(store.get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "Sign in to see your tailored CV and resume." }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("Expected ?id=.");

  const [post, bank] = await Promise.all([
    getSupabase().from("job_posts").select("title, skills, niche").eq("id", id).maybeSingle(),
    readCareerBank(),
  ]);
  if (post.error) return serverError("GET /api/jobs/tailor", post.error);
  if (bank.error) return serverError("GET /api/jobs/tailor", bank.error);
  if (!post.data) return NextResponse.json({ error: "That post is no longer stored." }, { status: 404 });
  if (!bank.data) {
    return NextResponse.json(
      { error: "No career bank yet. Run `node scripts/import-career-bank.mjs --write` on your computer." },
      { status: 404 },
    );
  }

  const input = { title: post.data.title as string, skills: (post.data.skills as string[]) ?? [], niche: post.data.niche as string | null };
  const kiss = tailorKissCv(input, bank.data);
  const resume = tailorResume(input, bank.data);
  return NextResponse.json({ kiss, resume, kissText: kissCvText(kiss), resumeText: resumeText(resume), importedAt: bank.data.importedAt });
}
