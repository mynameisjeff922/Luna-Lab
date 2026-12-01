"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, EyeOff, Eye, ExternalLink, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { KissCv, TailoredResume } from "@/lib/job-tailor";
import { SOURCE_META, timeAgo, type Application, type JobDetail, type JobListing, type JobStatus } from "@/lib/jobs";
import { FitBadge, SkillChips, SourceChip, StatusSelect } from "@/components/jobs/job-bits";
import { jobsApi, saveApplication, unsaveApplication, type ApiResult } from "@/components/jobs/jobs-client";

interface Tailored {
  kiss: KissCv;
  resume: TailoredResume;
  kissText: string;
  resumeText: string;
  importedAt: string;
}

const NOTES_DEBOUNCE_MS = 600;

/**
 * One post in full: its facts, the poster, a link out, tracking, the fit
 * explained, and a KISS CV and resume tailored to it (collapsed until asked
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
  const [tailorState, setTailorState] = useState<"idle" | "loading" | "error" | "auth">("idle");
  const [tailorError, setTailorError] = useState<string | null>(null);
  const [notes, setNotes] = useState(job.application?.notes ?? "");
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  useEffect(() => () => {
    if (notesTimer.current) clearTimeout(notesTimer.current);
  }, []);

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

  const changeNotes = (value: string) => {
    setNotes(value);
    if (notesTimer.current) clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => {
      // Notes on a post you haven't tracked yet start it as Saved.
      void saveApplication(job.id, job.application, { notes: value, ...(job.application ? {} : { status: "saved" }) }, handlers);
    }, NOTES_DEBOUNCE_MS);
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
  const facts: [string, string | null | undefined][] = [
    ["Pay", job.salary],
    ["Type", job.workType],
    ["Location", job.location],
    ["Posted", job.postedAt ? timeAgo(job.postedAt) : d.postedAgo],
    ["Hours / week", d.hoursPerWeek],
    ["Seniority", d.seniority],
    ["Industry", d.industries],
    ["Function", d.jobFunction],
    ["Applicants", d.applicants],
  ];

  return (
    <aside
      aria-label={`Details for ${job.title}`}
      className={cn(
        "fixed inset-0 z-40 animate-fade-in overflow-y-auto bg-[var(--surface-page)] px-4 pb-10 pt-4",
        "lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:max-h-[calc(100dvh-2rem)] lg:animate-none lg:rounded-2xl lg:border lg:border-[var(--border-hairline)] lg:bg-white lg:p-0 lg:shadow-[var(--shadow-card)]",
      )}
    >
      <div className="mx-auto max-w-xl lg:max-w-none">
        {/* Header */}
        <div className="flex items-start gap-3 lg:p-5 lg:pb-0">
          {job.companyLogo ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote logos from the job sites; no optimisation wanted
            <img src={job.companyLogo} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white object-contain" />
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug text-[var(--text-primary)]">{job.title}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
              {detail?.companyUrl ? (
                <a href={detail.companyUrl} target="_blank" rel="noreferrer" className="font-medium underline-offset-2 hover:underline">
                  {job.company ?? "Company"}
                </a>
              ) : (
                <span className="font-medium">{job.company ?? "Company not shown"}</span>
              )}
              <SourceChip source={job.source} />
            </p>
          </div>
          <button onClick={onClose} aria-label="Close details" className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-page)] hover:text-[var(--text-primary)]">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 pt-4 lg:p-5">
          {/* Actions */}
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
            <div className="grid gap-2 sm:grid-cols-[auto_1fr] sm:items-start">
              {job.application.status !== "saved" && (
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Applied on
                  <input
                    type="date"
                    value={job.application.appliedOn ?? ""}
                    onChange={(e) => void saveApplication(job.id, job.application, { appliedOn: e.target.value || null }, handlers)}
                    className="mt-1 block rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1 text-sm text-[var(--text-primary)]"
                  />
                </label>
              )}
              <label className="text-xs font-medium text-[var(--text-secondary)] sm:col-start-2 sm:row-start-1">
                Notes
                <textarea
                  value={notes}
                  onChange={(e) => changeNotes(e.target.value)}
                  rows={2}
                  placeholder="Who you spoke to, what's next…"
                  className="mt-1 block w-full resize-y rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1.5 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          )}

          {/* Facts */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-[var(--surface-page)] p-3 text-sm sm:grid-cols-3">
            {facts
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{k}</dt>
                  <dd className="truncate font-medium text-[var(--text-primary)]" title={v ?? undefined}>
                    {v}
                  </dd>
                </div>
              ))}
          </dl>

          {/* Fit */}
          <section className="flex gap-3 rounded-xl border border-[var(--border-hairline)] p-3">
            <FitBadge score={job.fit.score} size="lg" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-[var(--text-primary)]">
                Fit for you{job.niche ? <span className="font-normal text-[var(--text-secondary)]"> · {job.niche}</span> : null}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {job.fit.matched.length} of the skills it names are in your career bank
                {job.fit.missing.length ? `; ${job.fit.missing.length} aren't` : ""}.
              </p>
              <div className="mt-2">
                <SkillChips matched={job.fit.matched} missing={job.fit.missing} max={12} />
              </div>
            </div>
          </section>

          {/* Poster */}
          <Poster job={job} detail={detail} />

          {/* Tailored CV and resume */}
          <Collapsible title="Short KISS CV" hint="One screen, the essentials" onOpen={loadTailored}>
            <TailoredBody state={tailorState} error={tailorError} text={tailored?.kissText} jobId={job.id}>
              {tailored && <KissView cv={tailored.kiss} />}
            </TailoredBody>
          </Collapsible>
          <Collapsible title="Suggested resume" hint="Full, ordered for this post" onOpen={loadTailored}>
            <TailoredBody state={tailorState} error={tailorError} text={tailored?.resumeText} jobId={job.id}>
              {tailored && <ResumeView resume={tailored.resume} />}
            </TailoredBody>
          </Collapsible>

          {/* Description */}
          <section>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">About the job</h3>
            {detail?.readError && (
              <p className="mt-1 text-xs text-[var(--status-critical)]">Couldn&apos;t read the post just now ({detail.readError}). Open it on {SOURCE_META[job.source].label}.</p>
            )}
            {detailError && <p className="mt-1 text-xs text-[var(--status-critical)]">{detailError}</p>}
            {!detail && !detailError ? (
              <div className="mt-2 space-y-2" aria-label="Loading description">
                {[100, 92, 96, 70].map((w) => (
                  <div key={w} className="h-3 animate-pulse rounded bg-[var(--surface-page)]" style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : detail?.description ? (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">{detail.description}</p>
            ) : detail && !detail.readError ? (
              <p className="mt-1 text-sm text-[var(--text-muted)]">No description stored for this post.</p>
            ) : null}
          </section>
        </div>
      </div>
    </aside>
  );
}

function Poster({ job, detail }: { job: JobListing; detail: JobDetail | null }) {
  const recruiter = detail?.details.recruiter;
  const employerId = detail?.details.employerId;
  if (!job.company && !recruiter) return null;
  return (
    <section className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] p-3 text-sm">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--surface-page)] text-[var(--text-muted)]">
        <UserRound size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Posted by</p>
        {recruiter?.name ? (
          <>
            <p className="font-semibold text-[var(--text-primary)]">
              {recruiter.url ? (
                <a href={recruiter.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                  {recruiter.name}
                </a>
              ) : (
                recruiter.name
              )}
            </p>
            {recruiter.headline && <p className="text-xs text-[var(--text-secondary)]">{recruiter.headline}</p>}
            {job.company && <p className="text-xs text-[var(--text-secondary)]">for {job.company}</p>}
          </>
        ) : (
          <>
            <p className="font-semibold text-[var(--text-primary)]">{job.company}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {job.source === "linkedin" && detail?.companyUrl ? "Company page on LinkedIn" : null}
              {job.source === "onlinejobs" && employerId ? `OnlineJobs.ph employer #${employerId}` : null}
              {job.source === "linkedin" && detail && !recruiter ? " · the poster chose not to show a recruiter" : null}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function Collapsible({ title, hint, onOpen, children }: { title: string; hint: string; onOpen: () => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-xl border border-[var(--border-hairline)] bg-white">
      <button
        onClick={() => {
          if (!open) onOpen();
          setOpen(!open);
        }}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <span>
          <span className="block text-sm font-semibold text-[var(--text-primary)]">{title}</span>
          <span className="block text-xs text-[var(--text-muted)]">{hint}</span>
        </span>
        <ChevronDown size={18} className={cn("text-[var(--text-muted)] transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="animate-reveal border-t border-[var(--border-hairline)] px-3 py-3">{children}</div>}
    </section>
  );
}

function TailoredBody({
  state,
  error,
  text,
  jobId,
  children,
}: {
  state: "idle" | "loading" | "error" | "auth";
  error: string | null;
  text: string | undefined;
  jobId: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  if (state === "loading") return <p className="text-sm text-[var(--text-muted)]">Putting it together from your career bank…</p>;
  if (state === "auth")
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        It carries your contact details, so it&apos;s only shown when signed in.{" "}
        <Link href={`/login?next=${encodeURIComponent(`/jobs?job=${jobId}`)}`} className="font-semibold text-[var(--text-primary)] underline underline-offset-2">
          Sign in
        </Link>
      </p>
    );
  if (state === "error") return <p className="text-sm text-[var(--status-critical)]">{error}</p>;
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          onClick={async () => {
            if (!text) return;
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline-strong)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy as text"}
        </button>
      </div>
      {children}
      <p className="mt-3 text-[11px] text-[var(--text-muted)]">
        Every line is from your career bank, chosen and ordered for this post. Nothing is made up; edit freely before sending.
      </p>
    </div>
  );
}

function KissView({ cv }: { cv: KissCv }) {
  return (
    <div className="space-y-3 text-sm text-[var(--text-secondary)]">
      <div>
        <p className="font-bold uppercase tracking-wide text-[var(--text-primary)]">{cv.name}</p>
        <p className="font-medium text-[var(--text-primary)]">{cv.headline}</p>
        <p className="text-xs">{cv.contact.join(" · ")}</p>
      </div>
      {cv.summary && <p>{cv.summary}</p>}
      <p>
        <span className="font-semibold text-[var(--text-primary)]">Key skills: </span>
        {cv.keySkills.join(", ")}
      </p>
      <Bullets heading="Highlights" items={cv.highlights} />
      <Bullets heading="Experience" items={cv.experience} />
      <Bullets heading="Education" items={cv.education} />
    </div>
  );
}

function ResumeView({ resume }: { resume: TailoredResume }) {
  return (
    <div className="space-y-4 text-sm text-[var(--text-secondary)]">
      <div className="text-center">
        <p className="text-base font-bold uppercase tracking-wide text-[var(--text-primary)]">{resume.name}</p>
        <p className="font-medium text-[var(--text-primary)]">{resume.headline}</p>
        <p className="text-xs">{resume.contact.join(" · ")}</p>
      </div>
      {resume.summary && <p>{resume.summary}</p>}
      <div>
        <ResumeHeading>Skills</ResumeHeading>
        <ul className="space-y-0.5">
          {resume.skills.map((g) => (
            <li key={g.group}>
              <span className="font-semibold text-[var(--text-primary)]">{g.group}: </span>
              {g.items.join(", ")}
            </li>
          ))}
        </ul>
      </div>
      {resume.projects.length > 0 && (
        <div>
          <ResumeHeading>Projects</ResumeHeading>
          {resume.projects.map((p) => (
            <div key={p.name} className="mb-2">
              <p className="font-semibold text-[var(--text-primary)]">
                {p.name}
                {p.when && <span className="font-normal text-[var(--text-muted)]"> · {p.when}</span>}
              </p>
              <BulletList items={p.bullets} />
            </div>
          ))}
        </div>
      )}
      <div>
        <ResumeHeading>Work experience</ResumeHeading>
        {resume.roles.map((r) => (
          <div key={`${r.company}-${r.when}`} className="mb-2">
            <p className="font-semibold text-[var(--text-primary)]">
              {r.title} — {r.company}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {[r.location, r.when].filter(Boolean).join(" · ")}
            </p>
            <BulletList items={r.bullets} />
          </div>
        ))}
      </div>
      <Bullets heading="Education" items={resume.education} />
    </div>
  );
}

function ResumeHeading({ children }: { children: React.ReactNode }) {
  return <p className="mb-1 border-b border-[var(--border-hairline)] pb-0.5 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">{children}</p>;
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="mt-1 list-disc space-y-0.5 pl-5">
      {items.map((b) => (
        <li key={b}>{b}</li>
      ))}
    </ul>
  );
}

function Bullets({ heading, items }: { heading: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="font-semibold text-[var(--text-primary)]">{heading}</p>
      <BulletList items={items} />
    </div>
  );
}
