import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BlobBackground } from "@/components/fx/blob-background";
import { JobHunt } from "@/components/jobs/job-hunt";
import { readJobBoard, readMarketStats } from "@/lib/jobs-server";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";
import { logError } from "@/lib/log";

export const metadata: Metadata = {
  title: "Job Hunt",
  description: "OnlineJobs.ph and LinkedIn posts scored against the career bank, with applications and market trends",
};

// Reads Supabase on every request, so the page arrives with its data.
export const dynamic = "force-dynamic";

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ tab?: string; job?: string; view?: string; check?: string }> }) {
  const [{ tab, job, view, check }, store, board, stats] = await Promise.all([
    searchParams,
    cookies(),
    readJobBoard(),
    readMarketStats(30),
  ]);
  if (board.error) logError("page /jobs", board.error);
  if (stats.error) logError("page /jobs (market)", stats.error);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground colors={["#b9cdf2", "#c8e6dc", "#e6d9f5"]} />
      <JobHunt
        initial={board.data}
        initialStats={stats.data}
        initialTab={tab === "dashboard" || tab === "builder" ? tab : "jobs"}
        initialCheck={check ?? null}
        initialJobId={job ?? null}
        initialView={view === "market" ? "market" : "hunt"}
        signedIn={isValidSession(store.get(SESSION_COOKIE)?.value)}
      />
    </div>
  );
}
