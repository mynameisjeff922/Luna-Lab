import { NextResponse } from "next/server";
import { serverError } from "@/lib/api-errors";
import { readMarketStats } from "@/lib/jobs-server";
import { isJobSource } from "@/lib/jobs";

/**
 * The dashboard's market panel: skills, niches and weekly volume over `?days=`
 * (30, 90, or omitted for everything), from `?sources=onlinejobs,linkedin`
 * (omitted: every platform). Unknown platform names are ignored.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("days");
  const days = raw && /^\d+$/.test(raw) ? Math.min(Number(raw), 3650) : null;
  const sources = (new URL(req.url).searchParams.get("sources") ?? "").split(",").filter(isJobSource);
  const { data, error } = await readMarketStats(days, sources.length ? sources : null);
  if (error) return serverError("GET /api/jobs/insights", error);
  return NextResponse.json(data);
}
