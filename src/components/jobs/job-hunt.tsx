"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, BarChart3, Briefcase } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Application, JobBoard, JobListing, MarketStats, RefreshSummary } from "@/lib/jobs";
import { JobList } from "@/components/jobs/job-list";
import { JobsDashboard, type DashboardView } from "@/components/jobs/jobs-dashboard";
import { jobsApi, type ApiResult } from "@/components/jobs/jobs-client";

type Tab = "jobs" | "dashboard";

/** A refresh runs by itself when the page opens and the last one is older than this. */
const AUTO_REFRESH_MS = 6 * 60 * 60_000;

/**
 * Job Hunt: posts collected from OnlineJobs.ph and LinkedIn (plus any added by
 * link), scored against the career bank, and a dashboard of applications and
 * of what the market asks for. Two tabs, both with their data already here,
 * so switching is client state kept in the URL with replaceState.
 */
export function JobHunt({
  initial,
  initialStats,
  initialTab,
  initialJobId,
  initialView,
  signedIn,
}: {
  initial: JobBoard | null;
  initialStats: MarketStats | null;
  initialTab: Tab;
  /** `?job=` — the post to open, e.g. after signing in from its panel. */
  initialJobId: string | null;
  /** `?view=market` — which of the dashboard's two views to open on. */
  initialView: DashboardView;
  signedIn: boolean;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [board, setBoard] = useState<JobBoard | null>(initial);
  const [selectedId, setSelectedId] = useState<string | null>(initialJobId);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const report = useCallback((res: ApiResult<unknown>) => {
    if (res.ok) return;
    setError(res.status === 401 ? "Sign in to make changes." : res.error);
    setNeedsAuth(res.status === 401);
  }, []);

  const reload = useCallback(async () => {
    const res = await jobsApi<JobBoard>("/api/jobs");
    if (res.ok && res.data) setBoard(res.data);
    else report(res);
  }, [report]);

  // The server read failed: try once more from here.
  useEffect(() => {
    if (!initial) void reload();
  }, [initial, reload]);

  const refresh = useCallback(
    async (force: boolean) => {
      setRefreshing(true);
      const res = await jobsApi<RefreshSummary & { skipped?: boolean }>("/api/jobs/refresh", {
        method: "POST",
        body: JSON.stringify({ force }),
      });
      if (res.ok) await reload();
      else report(res);
      setRefreshing(false);
    },
    [reload, report],
  );

  // Collect new posts on open when the last refresh is stale. Only when
  // signed in — without a session the request would just be refused.
  useEffect(() => {
    if (!signedIn || !initial) return;
    const last = initial.lastRefresh?.at;
    if (!last || Date.now() - new Date(last).getTime() > AUTO_REFRESH_MS) void refresh(false);
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchTab = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "jobs") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };

  /** Optimistic local edits; the caller re-syncs with `reload` if its write fails. */
  const patchJob = useCallback((id: string, patch: Partial<JobListing>) => {
    setBoard((b) => (b ? { ...b, jobs: b.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) } : b));
  }, []);

  const setApplication = useCallback(
    (id: string, application: Application | null) => patchJob(id, { application }),
    [patchJob],
  );

  const openJob = (id: string) => {
    setSelectedId(id);
    switchTab("jobs");
  };

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-7 sm:px-6">
      <header>
        <Link
          href="/"
          className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={15} />
          Home
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Job Hunt</h1>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              OnlineJobs.ph and LinkedIn posts, scored against your career bank.
            </p>
          </div>
          <div role="tablist" aria-label="Job Hunt view" className="flex rounded-xl border border-[var(--border-hairline)] bg-white/80 p-1 backdrop-blur">
            {(
              [
                ["jobs", "Jobs", Briefcase],
                ["dashboard", "Dashboard", BarChart3],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                onClick={() => switchTab(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  tab === key
                    ? "bg-[var(--sidebar-bg)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-page)] hover:text-[var(--text-primary)]",
                )}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href="/login?next=/jobs" className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
          <button onClick={() => setError(null)} className="ml-auto text-xs font-medium underline underline-offset-2">
            Dismiss
          </button>
        </div>
      )}

      {board && !board.hasCareerBank && (
        <p className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 py-2.5 text-sm text-[var(--text-secondary)]">
          No career bank imported yet, so every fit score is 0. Run{" "}
          <code className="rounded bg-[var(--surface-page)] px-1">node scripts/import-career-bank.mjs --write</code> on your computer.
        </p>
      )}

      {!board ? (
        <p className="mt-10 text-center text-sm text-[var(--text-secondary)]">Loading jobs…</p>
      ) : tab === "jobs" ? (
        <JobList
          board={board}
          selectedId={selectedId}
          onSelect={setSelectedId}
          refreshing={refreshing}
          onRefresh={() => refresh(true)}
          onPatchJob={patchJob}
          onApplication={setApplication}
          onReload={reload}
          onError={report}
          signedIn={signedIn}
        />
      ) : (
        <JobsDashboard
          jobs={board.jobs}
          initialStats={initialStats}
          initialView={initialView}
          onOpenJob={openJob}
          onApplication={setApplication}
          onReload={reload}
          onError={report}
        />
      )}
    </div>
  );
}
