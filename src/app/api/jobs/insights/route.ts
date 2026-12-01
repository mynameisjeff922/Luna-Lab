import { NextResponse } from "next/server";
import { serverError } from "@/lib/api-errors";
import { readMarketStats } from "@/lib/jobs-server";

/** The dashboard's market panel: skills, niches and weekly volume over `?days=` (30, 90, or omitted for everything). */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("days");
  const days = raw && /^\d+$/.test(raw) ? Math.min(Number(raw), 3650) : null;
  const { data, error } = await readMarketStats(days);
  if (error) return serverError("GET /api/jobs/insights", error);
  return NextResponse.json(data);
}
