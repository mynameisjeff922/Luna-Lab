"use client";

import { useEffect, useState } from "react";
import { EyeOff, Eye, ExternalLink, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo, type Application, type JobDetail, type JobListing, type JobStatus, type Tailored } from "@/lib/jobs";
import { SourceChip, StatusSelect } from "@/components/jobs/job-bits";
import { jobsApi, saveApplication, unsaveApplication, type ApiResult } from "@/components/jobs/jobs-client";
import {
  Description,
  FactsGrid,
  FitCard,
  Poster,
  TailoredSections,
  TrackingFields,
  type TailorState,
} from "@/components/jobs/job-report";

/**
 * One post in full: its facts, the poster, a link out, tracking, the fit
 * explained, and a KISS note and resume tailored to it (collapsed until asked
 * for). A sticky side panel on a wide screen, a full-screen sheet on a phone.
 */
export function JobDetailPanel({
  job,
  onClose,
  onPatchJob,
  onApplication,
  onReload,
  onError,
}: {
  job: JobListing;
  onClose: () => void;
  onPatchJob: (id: string, patch: Partial<JobListing>) => void;
  onApplication: (id: string, application: Application | null) => void;
  onReload: () => Promise<void>;
  onError: (res: ApiResult<unknown>) => void;
}) {
  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [tailored, setTailored] = useState<Tailored | null>(null);
  const [tailorState, setTailorState] = useState<TailorState>("idle");
  const [tailorError, setTailorError] = useState<string | null>(null);
  const handlers = { onApplication, onReload, onError };

  useEffect(() => {
    let live = true;
    void jobsApi<JobDetail>(`/api/jobs/detail?id=${encodeURIComponent(job.id)}`).then((res) => {
      if (!live) return;
      if (res.ok && res.data) setDetail(res.data);
      else setDetailError(res.error);
    });
    return () => {
      live = false;
    };
  }, [job.id]);

  const loadTailored = async () => {
    if (tailored || tailorState === "loading") return;
    setTailorState("loading");
    const res = await jobsApi<Tailored>(`/api/jobs/tailor?id=${encodeURIComponent(job.id)}`);
    if (res.ok && res.data) {
      setTailored(res.data);
      setTailorState("idle");
    } else {
      setTailorError(res.error);
      setTailorState(res.status === 401 ? "auth" : "error");
    }
  };

  const changeStatus = (status: JobStatus | null) => {
    if (status === null) {
      if (job.application?.status === "saved") void unsaveApplication(job.id, handlers);
      return;
    }
    void saveApplication(job.id, job.application, { status }, handlers);
  };

  const toggleHidden = async () => {
    const hidden = !job.hidden;
    onPatchJob(job.id, { hidden });
    const res = await jobsApi("/api/jobs", { method: "PATCH", body: JSON.stringify({ id: job.id, patch: { hidden } }) });
    if (!res.ok) {
      onError(res);
      await onReload();
    }
  };

  const d = detail?.details ?? {};

  return (
    <aside
      aria-label={`Details for ${job.title}`}
      className={cn(
        "fixed inset-0 z-40 animate-fade-in overflow-y-auto bg-[var(--surface-page)] px-4 pb-10 pt-4",
        "lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:max-h-[calc(100dvh-2rem)] lg:animate-none lg:rounded-2xl lg:border lg:border-[var(--border-hairline)] lg:bg-white lg:p-0 lg:shadow-[var(--shadow-card)]",
      )}
    >
      <div className="mx-auto max-w-xl lg:max-w-none">
        <div className="flex items-start gap-3 lg:p-5 lg:pb-0">
          {job.companyLogo ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote logos from the job sites; no optimisation wanted
            <img src={job.companyLogo} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white object-contain" />
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug text-[var(--text-primary)]">{job.title}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
              <span className="font-medium">{job.company ?? "Company not shown"}</span>
              <SourceChip source={job.source} />
            </p>
          </div>
          <button onClick={onClose} aria-label="Close details" className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-page)] hover:text-[var(--text-primary)]">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 pt-4 lg:p-5">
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
            <StatusSelect value={job.application?.status ?? null} onChange={changeStatus} label={`Status for ${job.title}`} />
            <button
              onClick={toggleHidden}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2.5 py-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {job.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
              {job.hidden ? "Show again" : "Not interested"}
            </button>
          </div>

          {job.application && (
            <TrackingFields
              key={job.id}
              jobId={job.id}
              application={job.application}
              handlers={handlers}
              hints={{ contact: d.recruiter?.name ?? job.recruiterName, hoursPerWeek: job.hoursPerWeek, pay: job.salary }}
            />
          )}

          <FactsGrid
            facts={[
              ["Pay", job.salary],
              ["Type", job.workType],
              ["Location", job.location],
              ["Posted", job.postedAt ? timeAgo(job.postedAt) : d.postedAgo],
              ["Hours / week", d.hoursPerWeek],
              ["Seniority", d.seniority],
              ["Industry", d.industries],
              ["Function", d.jobFunction],
              ["Applicants", d.applicants],
            ]}
          />
          <FitCard fit={job.fit} niche={job.niche} />
          <Poster source={job.source} company={job.company} detail={detail} />
          <TailoredSections
            tailored={tailored}
            state={tailorState}
            error={tailorError}
            onOpen={loadTailored}
            signInNext={`/jobs?job=${job.id}`}
            company={job.company}
            title={job.title}
          />
          <Description detail={detail} error={detailError} source={job.source} />
        </div>
      </div>
    </aside>
  );
}
