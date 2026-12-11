"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BarChart3, Briefcase, FilePen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Application, JobBoard, JobListing, MarketStats, RefreshSummary } from "@/lib/jobs";
import { JobList } from "@/components/jobs/job-list";
import { JobsDashboard, type DashboardView } from "@/components/jobs/jobs-dashboard";
import { jobsApi, type ApiResult } from "@/components/jobs/jobs-client";
import { CheckJob } from "@/components/jobs/check-job";
import { ResumeBuilder } from "@/components/jobs/resume-builder";

export type Tab = "jobs" | "dashboard" | "builder";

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
  initialCheck,
  signedIn,
}: {
  /** `?check=` — the Check a link pop-up is open, on this link ("" for none yet). */
  initialCheck: string | null;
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
  const [checkUrl, setCheckUrl] = useState<string | null>(initialCheck);
  /** Bumped on every opening, so the pop-up starts fresh each time. */
  const [checkKey, setCheckKey] = useState(0);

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

  // Check a link is a pop-up with a history entry of its own, so the phone's
  // Back button closes it instead of leaving Job Hunt.
  const openCheck = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("check", "");
    window.history.pushState({ ...window.history.state, jobsCheck: true }, "", url);
    setCheckKey((k) => k + 1);
    setCheckUrl("");
  };

  const closeCheck = useCallback(() => {
    if (window.history.state?.jobsCheck) {
      window.history.back(); // popstate below closes it
      return;
    }
    // Opened straight from a link (e.g. after signing in): no entry to go back to.
    const url = new URL(window.location.href);
    url.searchParams.delete("check");
    window.history.replaceState(window.history.state, "", url);
    setCheckUrl(null);
    void reload(); // a post tracked in there belongs in the list now
  }, [reload]);

  const checkOpen = useRef(false);
  checkOpen.current = checkUrl !== null;

  useEffect(() => {
    const onPop = () => {
      const check = new URL(window.location.href).searchParams.get("check");
      if (checkOpen.current && check === null) void reload();
      setCheckUrl(check);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [reload]);

  const keepCheckUrl = (link: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("check", link);
    window.history.replaceState(window.history.state, "", url);
  };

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
                ["builder", "Builder", FilePen],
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
          onCheckLink={openCheck}
          signedIn={signedIn}
        />
      ) : tab === "builder" ? (
        <ResumeBuilder jobs={board.jobs} />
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

      {checkUrl !== null && (
        <CheckPopup onClose={closeCheck}>
          <CheckJob key={checkKey} initialUrl={checkUrl} onClose={closeCheck} onUrl={keepCheckUrl} />
        </CheckPopup>
      )}
    </div>
  );
}

/** A full-height sheet over the list; Escape and the backdrop close it, and the page behind doesn't scroll. */
function CheckPopup({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50">
      <div className="no-press absolute inset-0 animate-fade-in bg-[#0b1a4a]/30" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="check-job-title"
        className="absolute inset-0 animate-dialog-in overflow-y-auto overscroll-contain bg-[var(--surface-page)] sm:inset-4 sm:rounded-2xl sm:shadow-[var(--shadow-card-hover)] lg:inset-x-8 lg:inset-y-6"
      >
        {children}
      </div>
    </div>
  );
}
