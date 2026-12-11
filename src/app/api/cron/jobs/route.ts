import { NextResponse } from "next/server";
import { serverError } from "@/lib/api-errors";
import { refreshJobs } from "@/lib/jobs-server";

/**
 * The 30-minute OnlineJobs.ph check: collect new posts, then send any that fit
 * 85+ to Telegram (src/lib/job-alerts.ts). Called by Supabase's pg_cron
 * (migration 0022) with the cron secret, which src/middleware.ts checks.
 * LinkedIn isn't asked: it answers 429 to anything this frequent, so it stays
 * on the page's refresh.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const { data, error } = await refreshJobs({ sites: ["onlinejobs"], appUrl: new URL(req.url).origin });
  if (error) return serverError("POST /api/cron/jobs", error);
  return NextResponse.json(data);
}
