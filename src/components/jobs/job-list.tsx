"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Plus, RefreshCw, Search, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { FIT_THRESHOLD } from "@/lib/job-fit";
import { SOURCE_META, timeAgo, type Application, type JobBoard, type JobListing, type JobSource } from "@/lib/jobs";
import { FitBadge, SkillChips, SourceChip, StatusChip } from "@/components/jobs/job-bits";
import { JobDetailPanel } from "@/components/jobs/job-detail";
import { AddJobDialog } from "@/components/jobs/add-job-dialog";
import type { ApiResult } from "@/components/jobs/jobs-client";

type View = "foryou" | "all" | "tracked" | "hidden";
type Sort = "fit" | "newest";

const VIEWS: { key: View; label: string }[] = [
  { key: "foryou", label: "For you" },
  { key: "all", label: "All" },
  { key: "tracked", label: "Tracked" },
  { key: "hidden", label: "Hidden" },
];

/** Rows drawn at first; "Show more" adds this many again. */
const PAGE = 60;

const sortTime = (j: JobListing) => new Date(j.postedAt ?? j.firstSeenAt).getTime();

export function JobList({
  board,
  selectedId,
  onSelect,
  refreshing,
  onRefresh,
  onPatchJob,
  onApplication,
  onReload,
  onError,
  signedIn,
}: {
  board: JobBoard;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onPatchJob: (id: string, patch: Partial<JobListing>) => void;
  onApplication: (id: string, application: Application | null) => void;
  onReload: () => Promise<void>;
  onError: (res: ApiResult<unknown>) => void;
  signedIn: boolean;
}) {
  const [view, setView] = useState<View>("foryou");
  const [sort, setSort] = useState<Sort>("fit");
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState<JobSource[]>([]);
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const deferredQuery = useDeferredValue(query);

  const counts = useMemo(() => {
    const visible = board.jobs.filter((j) => !j.hidden);
    return {
      foryou: visible.filter((j) => j.fit.score >= FIT_THRESHOLD).length,
      all: visible.length,
      tracked: board.jobs.filter((j) => j.application).length,
      hidden: board.jobs.filter((j) => j.hidden).length,
    } satisfies Record<View, number>;
  }, [board.jobs]);

  const sourcesPresent = useMemo(
    () => (Object.keys(SOURCE_META) as JobSource[]).filter((s) => board.jobs.some((j) => j.source === s)),
    [board.jobs],
  );

  const list = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const rows = board.jobs.filter((j) => {
      if (view === "hidden" ? !j.hidden : j.hidden && view !== "tracked") return false;
      if (view === "foryou" && j.fit.score < FIT_THRESHOLD) return false;
      if (view === "tracked" && !j.application) return false;
      if (sources.length && !sources.includes(j.source)) return false;
      if (q && !`${j.title} ${j.company ?? ""} ${j.skills.join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return rows.sort((a, b) =>
      sort === "fit" ? b.fit.score - a.fit.score || sortTime(b) - sortTime(a) : sortTime(b) - sortTime(a),
    );
  }, [board.jobs, view, sources, deferredQuery, sort]);

  const selected = board.jobs.find((j) => j.id === selectedId) ?? null;
  const last = board.lastRefresh;

  const toggleSource = (s: JobSource) => {
    setSources((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
    setShown(PAGE);
  };

  return (
    <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
      <section aria-label="Job posts" className="min-w-0">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[var(--border-hairline)] bg-white/80 p-1 backdrop-blur">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                onClick={() => {
                  setView(v.key);
                  setShown(PAGE);
                }}
                aria-pressed={view === v.key}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-sm font-medium transition-colors",
                  view === v.key ? "bg-[var(--sidebar-bg)] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {v.key === "foryou" && <Sparkles size={13} className="-mt-0.5 mr-1 inline" />}
                {v.label}
                <span className={cn("ml-1 text-xs tabular-nums", view === v.key ? "text-white/70" : "text-[var(--text-muted)]")}>
                  {counts[v.key]}
                </span>
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setAdding(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline-strong)] bg-white px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-page)]"
            >
              <Plus size={15} />
              Add a job
            </button>
            <button
              onClick={onRefresh}
              disabled={refreshing}
              title={last ? `Last refreshed ${timeAgo(last.at)}: ${last.added} new of ${last.found} found` : "Never refreshed"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sidebar-bg)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-70"
            >
              <RefreshCw size={15} className={cn(refreshing && "animate-spin")} />
              {refreshing ? "Collecting…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-full sm:basis-56">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              aria-label="Search jobs"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShown(PAGE);
              }}
              placeholder="Title, company or skill"
              className="w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white py-1.5 pl-8 pr-3 text-sm"
            />
          </label>
          {sourcesPresent.length > 1 &&
            sourcesPresent.map((s) => (
              <button
                key={s}
                onClick={() => toggleSource(s)}
                aria-pressed={sources.includes(s)}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  sources.includes(s)
                    ? "border-[var(--sidebar-bg)] bg-[var(--sidebar-bg)] text-white"
                    : "border-[var(--border-hairline-strong)] bg-white text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {SOURCE_META[s].label}
              </button>
            ))}
          <select
            aria-label="Sort jobs"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1.5 text-sm"
          >
            <option value="fit">Best fit</option>
            <option value="newest">Newest</option>
          </select>
        </div>

        <p className="mt-2 text-xs text-[var(--text-muted)]">
          {list.length} {list.length === 1 ? "post" : "posts"}
          {view === "foryou" && ` with a fit of ${FIT_THRESHOLD}+`}
          {last && ` · refreshed ${timeAgo(last.at)}`}
          {last && last.errors.length > 0 && ` · ${last.errors.length} search${last.errors.length === 1 ? "" : "es"} failed`}
          {!signedIn && " · sign in to refresh and track"}
        </p>

        <ul className="mt-2 space-y-2">
          {list.slice(0, shown).map((job) => (
            <li key={job.id}>
              <button
                onClick={() => onSelect(job.id)}
                aria-current={job.id === selectedId}
                className={cn(
                  "flex w-full gap-3 rounded-2xl border bg-white p-3 text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow] hover:shadow-[var(--shadow-card-hover)]",
                  job.id === selectedId ? "border-[#5b95e0] ring-2 ring-[#5b95e0]/25" : "border-[var(--border-hairline)]",
                )}
              >
                <FitBadge score={job.fit.score} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 font-semibold leading-snug text-[var(--text-primary)]">{job.title}</span>
                    {job.application && <StatusChip status={job.application.status} />}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
                    <SourceChip source={job.source} />
                    {job.company && <span className="truncate">{job.company}</span>}
                    {job.salary && <span className="font-medium text-[var(--text-primary)]">{job.salary}</span>}
                    {job.workType && <span>{job.workType}</span>}
                    <span className="text-[var(--text-muted)]">{timeAgo(job.postedAt ?? job.firstSeenAt)}</span>
                  </span>
                  <span className="mt-1.5 block">
                    <SkillChips matched={job.fit.matched} missing={job.fit.missing} max={5} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        {list.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-[var(--border-hairline-strong)] bg-white/60 px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
            {board.jobs.length === 0
              ? "No posts collected yet. Refresh to search OnlineJobs.ph and LinkedIn."
              : view === "foryou"
                ? "Nothing at a fit of 60+ right now. Try All, or Refresh for new posts."
                : "No posts match."}
          </p>
        )}
        {list.length > shown && (
          <button
            onClick={() => setShown((n) => n + PAGE)}
            className="mt-3 w-full rounded-xl border border-[var(--border-hairline-strong)] bg-white py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Show more ({list.length - shown} left)
          </button>
        )}
      </section>

      {selected ? (
        <JobDetailPanel
          key={selected.id}
          job={selected}
          onClose={() => onSelect(null)}
          onPatchJob={onPatchJob}
          onApplication={onApplication}
          onReload={onReload}
          onError={onError}
        />
      ) : (
        <aside className="sticky top-4 hidden rounded-2xl border border-dashed border-[var(--border-hairline-strong)] bg-white/60 p-8 text-center text-sm text-[var(--text-secondary)] lg:block">
          Pick a post to see its full details, the poster, and a CV and resume tailored to it.
        </aside>
      )}

      {adding && (
        <AddJobDialog
          onClose={() => setAdding(false)}
          onAdded={async (id) => {
            setAdding(false);
            await onReload();
            setView("all");
            onSelect(id);
          }}
          onError={onError}
        />
      )}
    </div>
  );
}
