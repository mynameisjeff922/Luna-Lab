import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { serverError } from "@/lib/api-errors";
import { readCareerBank, readResumeBuilder, writeResumeBuilder } from "@/lib/jobs-server";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";
import { readBody } from "@/lib/validate";

/**
 * The resume builder's data: the career bank and the saved ticks.
 *
 * GET needs a session, like /api/jobs/tailor — the bank carries contact
 * details and work history, and reads are otherwise open. PUT is gated by
 * src/middleware.ts. The ticks are stored as references to bank lines
 * (`src/lib/resume-builder.ts`), never their wording.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await cookies();
  if (!isValidSession(store.get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "Sign in to build from your career bank." }, { status: 401 });
  }
  const [bank, picks] = await Promise.all([readCareerBank(), readResumeBuilder()]);
  if (bank.error) return serverError("GET /api/jobs/builder", bank.error);
  if (picks.error) return serverError("GET /api/jobs/builder", picks.error);
  if (!bank.data) {
    return NextResponse.json(
      { error: "No career bank yet. Run `node scripts/import-career-bank.mjs --write` on your computer." },
      { status: 404 },
    );
  }
  return NextResponse.json({ bank: bank.data, picks: picks.data });
}

const index = z.number().int().min(0).max(1000).nullable();
const keys = (max: number) => z.array(z.string().max(300)).max(max);

const picksBody = z.object({
  picks: z.object({
    mode: z.enum(["resume", "note"]),
    resume: z.object({
      headline: index,
      summary: index,
      bullets: keys(1000),
      roles: z.array(z.number().int().min(0).max(1000)).max(200),
      skills: keys(1000),
      education: keys(200),
    }),
    note: z.object({
      headline: index,
      bullets: keys(100),
      tools: keys(20),
      title: z.string().max(300),
      company: z.string().max(300),
    }),
  }),
});

export async function PUT(req: Request) {
  const body = await readBody(req, picksBody, "Expected { picks }.");
  if (!body.ok) return body.response;
  const { error } = await writeResumeBuilder(body.data.picks);
  if (error) return serverError("PUT /api/jobs/builder", error);
  return NextResponse.json({ ok: true });
}
