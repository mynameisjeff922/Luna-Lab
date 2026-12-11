import { NextResponse } from "next/server";
import { z } from "zod";
import { serverError } from "@/lib/api-errors";
import { refreshJobs } from "@/lib/jobs-server";
import { lenient, readBody } from "@/lib/validate";

/**
 * Collect new posts from OnlineJobs.ph and LinkedIn: the page's Refresh
 * button, and the automatic refresh when /jobs opens with a stale list.
 * Gated by src/middleware.ts like every write, so an open URL can never make
 * the app hammer the sites. Without `force`, a refresh within ten minutes of
 * the last one returns that one instead.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const refreshBody = z.object({ force: lenient(z.boolean()) }).catch({ force: undefined });

export async function POST(req: Request) {
  const body = await readBody(req, refreshBody);
  const force = body.ok ? body.data.force === true : false;
  const { data, error } = await refreshJobs({ force, appUrl: new URL(req.url).origin });
  if (error) return serverError("POST /api/jobs/refresh", error);
  return NextResponse.json(data);
}
