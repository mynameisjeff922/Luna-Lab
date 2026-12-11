"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Application, CheckResult, CheckedJob, JobStatus } from "@/lib/jobs";
import { SourceChip, StatusSelect } from "@/components/jobs/job-bits";
import { jobsApi, saveApplication, unsaveApplication, type ApiResult } from "@/components/jobs/jobs-client";
import { Description, FactsGrid, FitCard, Poster, TailoredSections, TrackingFields } from "@/components/jobs/job-report";

interface Pasted {
  title: string;
  company: string;
  salary: string;
  description: string;
}

const EMPTY_PASTE: Pasted = { title: "", company: "", salary: "", description: "" };

/**
 * Check a job from its link: the fit, the poster, the KISS note and the
 * resume, without adding the post to the list — the list lags behind the
 * sites. Tracking a post here does add it, since an application needs a post
 * to belong to.
 *
 * Shown as a pop-up over Job Hunt (`onClose` set; `/jobs?check=<link>`), and
 * still as its own page at /jobs/check?url= for old links.
 */
export function CheckJob({
  initialUrl,
  onClose,
  onUrl,
}: {
  initialUrl: string;
  /** Set when shown as a pop-up: the close button calls it. */
  onClose?: () => void;
  /** Told the link being checked, so the pop-up can keep it in the address. */
  onUrl?: (url: string) => void;
}) {
  const dialog = Boolean(onClose);
  /** Where signing in comes back to: this same check. */
  const returnTo = (link: string) => (dialog ? `/jobs?check=${encodeURIComponent(link)}` : `/jobs/check?url=${encodeURIComponent(link)}`);
  const [url, setUrl] = useState(initialUrl);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [paste, setPaste] = useState<Pasted>(EMPTY_PASTE);

  const report = useCallback((res: ApiResult<unknown>) => {
    if (res.ok) return;
    setError(res.status === 401 ? "Sign in to check a job — the note and resume carry your contact details." : res.error);
    setNeedsAuth(res.status === 401);
  }, []);

  const check = useCallback(
    async (link: string, pasted?: Pasted) => {
      if (!link.trim()) return;
      setLoading(true);
      setError(null);
      setNeedsAuth(false);
      const res = await jobsApi<CheckResult>("/api/jobs/check", { method: "POST", body: JSON.stringify({ url: link, ...pasted }) });
      setLoading(false);
      if (res.ok && res.data) setResult(res.data);
      else report(res);
    },
    [report],
  );

  useEffect(() => {
    if (initialUrl) void check(initialUrl);
  }, [initialUrl, check]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onUrl) onUrl(url.trim());
    else {
      const next = new URL(window.location.href);
      next.searchParams.set("url", url.trim());
      window.history.replaceState(window.history.state, "", next);
    }
    setPaste(EMPTY_PASTE);
    void check(url);
  };

  const job = result?.kind === "checked" ? result.job : null;

  return (
    <div className={cn("relative z-10 mx-auto flex max-w-6xl flex-col px-4 sm:px-6", dialog ? "py-5" : "min-h-screen py-7")}>
      <header className="flex items-start justify-between gap-3">
        <div>
          {!dialog && (
            <Link
              href="/jobs"
              className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
            >
              <ArrowLeft size={15} />
              Job Hunt
            </Link>
          )}
          <h1 id="check-job-title" className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Check a job
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            The fit, a short note and a resume for any post — it isn&apos;t added to your list unless you track it.
          </p>
        </div>
        {dialog && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-lg border border-[var(--border-hairline-strong)] bg-white p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X size={18} />
          </button>
        )}
      </header>

      <form onSubmit={submit} className="mt-4 flex gap-2">
        <label className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="url"
            required
            autoFocus={dialog && !initialUrl}
            aria-label="Link to a job post"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="A post on OnlineJobs.ph, LinkedIn, JobStreet or Upwork"
            className="w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white py-2 pl-8 pr-3 text-sm"
          />
        </label>
        <button type="submit" disabled={loading} className="rounded-lg bg-[var(--sidebar-bg)] px-4 py-2 text-sm font-medium text-white disabled:opacity-70">
          {loading ? "Checking…" : "Check"}
        </button>
      </form>

      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href={`/login?next=${encodeURIComponent(returnTo(url))}`} className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
        </div>
      )}

      {loading && !job && <p className="mt-10 text-center text-sm text-[var(--text-secondary)]">Reading the post and scoring it…</p>}

      {result?.kind === "needs-text" && !loading && (
        <PasteForm
          reason={result.reason}
          value={paste}
          onChange={setPaste}
          onSubmit={() => void check(result.url, paste)}
        />
      )}

      {job && result?.kind === "checked" && (
        <CheckedView
          key={job.url}
          job={job}
          result={result}
          onJob={(next) => setResult({ ...result, job: next })}
          onError={report}
          onRecheck={() => check(job.url)}
          signInNext={returnTo(job.url)}
        />
      )}
    </div>
  );
}

function PasteForm({
  reason,
  value,
  onChange,
  onSubmit,
}: {
  reason: string;
  value: Pasted;
  onChange: (v: Pasted) => void;
  onSubmit: () => void;
}) {
  const field = "mt-1 block w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2.5 py-1.5 text-sm text-[var(--text-primary)]";
  const set = (k: keyof Pasted) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="mt-5 max-w-2xl space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-white p-5 shadow-[var(--shadow-card)]"
    >
      <p className="text-sm text-[var(--text-secondary)]">{reason}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Job title
          <input required value={value.title} onChange={set("title")} className={field} />
        </label>
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Company
          <input value={value.company} onChange={set("company")} className={field} />
        </label>
      </div>
      <label className="block text-xs font-medium text-[var(--text-secondary)]">
        Pay
        <input value={value.salary} onChange={set("salary")} placeholder="₱40,000 – ₱55,000 a month" className={field} />
      </label>
      <label className="block text-xs font-medium text-[var(--text-secondary)]">
        Description
        <textarea required value={value.description} onChange={set("description")} rows={8} className={`${field} resize-y`} />
      </label>
      <div className="flex justify-end">
        <button type="submit" className="rounded-lg bg-[var(--sidebar-bg)] px-4 py-1.5 text-sm font-medium text-white">
          Check it
        </button>
      </div>
    </form>
  );
}

function CheckedView({
  job,
  result,
  onJob,
  onError,
  onRecheck,
  signInNext,
}: {
  signInNext: string;
  job: CheckedJob;
  result: Extract<CheckResult, { kind: "checked" }>;
  onJob: (job: CheckedJob) => void;
  onError: (res: ApiResult<unknown>) => void;
  onRecheck: () => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const d = job.detail.details;

  const handlers = {
    onApplication: (_id: string, application: Application | null) => onJob({ ...job, application }),
    onReload: onRecheck,
    onError,
  };

  /** Tracking needs the post in the list: add it first (once), then set the status. */
  const track = async (status: JobStatus | null) => {
    if (status === null) {
      if (job.storedId && job.application?.status === "saved") await unsaveApplication(job.storedId, handlers);
      return;
    }
    let id = job.storedId;
    if (!id) {
      setAdding(true);
      const res = await jobsApi<{ id: string }>("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          url: job.url,
          title: job.title,
          company: job.company ?? undefined,
          salary: job.salary ?? undefined,
          description: job.detail.description ?? undefined,
        }),
      });
      setAdding(false);
      if (!res.ok || !res.data) return onError(res);
      id = res.data.id;
      onJob({ ...job, storedId: id });
    }
    const storedId = id;
    await saveApplication(storedId, job.application, { status }, {
      ...handlers,
      onApplication: (_x, application) => onJob({ ...job, storedId, application }),
    });
  };

  return (
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <div className="flex items-start gap-3">
          {job.companyLogo ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote logos from the job sites; no optimisation wanted
            <img src={job.companyLogo} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white object-contain" />
          ) : null}
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-snug text-[var(--text-primary)]">{job.title}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
              <span className="font-medium">{job.company ?? "Company not shown"}</span>
              <SourceChip source={job.source} />
              {job.storedId && <span className="text-xs text-[var(--text-muted)]">In your list</span>}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={job.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sidebar-bg)] px-3 py-1.5 text-sm font-medium text-white"
          >
            Open job post
            <ExternalLink size={14} />
          </a>
          <StatusSelect value={job.application?.status ?? null} onChange={(s) => void track(s)} label={`Track ${job.title}`} />
          {adding && <span className="text-xs text-[var(--text-muted)]">Adding to your list…</span>}
        </div>

        {job.application && job.storedId && (
          <TrackingFields
            jobId={job.storedId}
            application={job.application}
            handlers={handlers}
            hints={{ contact: d.recruiter?.name ?? null, hoursPerWeek: d.hoursPerWeek ? Number(d.hoursPerWeek) : null, pay: job.salary }}
          />
        )}

        <FactsGrid
          facts={[
            ["Pay", job.salary],
            ["Type", job.workType],
            ["Location", job.location],
            ["Posted", d.postedAgo ?? d.dateUpdated],
            ["Hours / week", d.hoursPerWeek],
            ["Seniority", d.seniority],
            ["Industry", d.industries],
            ["Applicants", d.applicants],
          ]}
        />
        <FitCard fit={job.fit} niche={job.niche} />
        <Poster source={job.source} company={job.company} detail={job.detail} />
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-white p-4">
          <Description detail={job.detail} error={null} source={job.source} />
        </div>
      </div>

      <div className="min-w-0 space-y-3 lg:sticky lg:top-4">
        <TailoredSections
          tailored={result.tailored}
          state={result.tailored ? "idle" : "error"}
          error={result.tailorError}
          defaultOpen
          signInNext={signInNext}
          company={job.company}
          title={job.title}
        />
      </div>
    </div>
  );
}
