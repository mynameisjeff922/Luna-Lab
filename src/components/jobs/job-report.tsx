"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, FileDown, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Fit } from "@/lib/job-fit";
import { formatDuration, type CoverNote, type TailoredResume, type VideoScript } from "@/lib/job-tailor";
import { SOURCE_META, type Application, type JobDetail, type JobSource, type Tailored } from "@/lib/jobs";
import { FitBadge, SkillChips } from "@/components/jobs/job-bits";
import { saveApplication, type ApplicationHandlers } from "@/components/jobs/jobs-client";
import { downloadResumePdf, resumeFileName } from "@/components/jobs/resume-pdf";

/**
 * The parts of a post's write-up shared by the list's detail panel and the
 * /jobs/check page: the facts, the fit, who posted it, the tracking fields,
 * the KISS note and resume, and the description.
 */

const DEBOUNCE_MS = 600;

export function FactsGrid({ facts }: { facts: [string, string | null | undefined][] }) {
  const shown = facts.filter(([, v]) => v);
  if (!shown.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-[var(--surface-page)] p-3 text-sm sm:grid-cols-3">
      {shown.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{k}</dt>
          <dd className="truncate font-medium text-[var(--text-primary)]" title={v ?? undefined}>
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function FitCard({ fit, niche }: { fit: Fit; niche: string | null }) {
  return (
    <section className="flex gap-3 rounded-xl border border-[var(--border-hairline)] bg-white p-3">
      <FitBadge score={fit.score} size="lg" />
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-[var(--text-primary)]">
          Fit for you{niche ? <span className="font-normal text-[var(--text-secondary)]"> · {niche}</span> : null}
        </p>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          {fit.matched.length} of the skills it names are in your career bank
          {fit.missing.length ? `; ${fit.missing.length} aren't` : ""}.
        </p>
        <div className="mt-2">
          <SkillChips matched={fit.matched} missing={fit.missing} max={12} />
        </div>
      </div>
    </section>
  );
}

export function Poster({
  source,
  company,
  detail,
}: {
  source: JobSource;
  company: string | null;
  detail: JobDetail | null;
}) {
  const recruiter = detail?.details.recruiter;
  const employerId = detail?.details.employerId;
  if (!company && !recruiter?.name) return null;
  return (
    <section className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-white p-3 text-sm">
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
            {company && <p className="text-xs text-[var(--text-secondary)]">for {company}</p>}
          </>
        ) : (
          <>
            <p className="font-semibold text-[var(--text-primary)]">
              {detail?.companyUrl ? (
                <a href={detail.companyUrl} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                  {company}
                </a>
              ) : (
                company
              )}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {source === "onlinejobs" && employerId ? `OnlineJobs.ph employer #${employerId}` : null}
              {source === "linkedin" && detail ? "The poster chose not to show a recruiter" : null}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Applied date, contact, hours, pay and notes for a tracked post. Each saves
 * on its own, debounced, so typing in one never resets another.
 */
export function TrackingFields({
  jobId,
  application,
  handlers,
  hints,
}: {
  jobId: string;
  application: Application;
  handlers: ApplicationHandlers;
  /** What the post itself says, shown as each field's placeholder. */
  hints: { contact: string | null; hoursPerWeek: number | null; pay: string | null };
}) {
  const [contact, setContact] = useState(application.contact ?? "");
  const [hours, setHours] = useState(application.hoursPerWeek?.toString() ?? "");
  const [pay, setPay] = useState(application.pay ?? "");
  const [notes, setNotes] = useState(application.notes ?? "");
  const latest = useRef(application);
  latest.current = application;
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  const later = (field: string, patch: Parameters<typeof saveApplication>[2]) => {
    const t = timers.current.get(field);
    if (t) clearTimeout(t);
    timers.current.set(
      field,
      setTimeout(() => void saveApplication(jobId, latest.current, patch, handlers), DEBOUNCE_MS),
    );
  };

  const field = "mt-1 block w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1.5 text-sm text-[var(--text-primary)]";
  const label = "block min-w-0 text-xs font-medium text-[var(--text-secondary)]";

  return (
    <div className="grid gap-2 rounded-xl border border-[var(--border-hairline)] bg-white p-3 sm:grid-cols-2">
      {application.status !== "saved" && (
        <label className={label}>
          Applied on
          <input
            type="date"
            value={application.appliedOn ?? ""}
            onChange={(e) => void saveApplication(jobId, application, { appliedOn: e.target.value || null }, handlers)}
            className={field}
          />
        </label>
      )}
      <label className={label}>
        Contact person
        <input
          value={contact}
          placeholder={hints.contact ?? "Who you're talking to"}
          onChange={(e) => {
            setContact(e.target.value);
            later("contact", { contact: e.target.value });
          }}
          className={field}
        />
      </label>
      <label className={label}>
        Hours a week
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          value={hours}
          placeholder={hints.hoursPerWeek ? `${hints.hoursPerWeek} (from the post)` : "40 if not set"}
          onChange={(e) => {
            setHours(e.target.value);
            const n = Number(e.target.value);
            later("hours", { hoursPerWeek: e.target.value && n > 0 && n <= 100 ? n : null });
          }}
          className={field}
        />
      </label>
      <label className={label}>
        Pay (offered or agreed)
        <input
          value={pay}
          placeholder={hints.pay ?? "$8/hr, ₱40,000 a month…"}
          onChange={(e) => {
            setPay(e.target.value);
            later("pay", { pay: e.target.value });
          }}
          className={field}
        />
      </label>
      <label className={cn(label, "sm:col-span-2")}>
        Notes
        <textarea
          value={notes}
          rows={2}
          placeholder="What's next…"
          onChange={(e) => {
            setNotes(e.target.value);
            later("notes", { notes: e.target.value });
          }}
          className={cn(field, "resize-y")}
        />
      </label>
    </div>
  );
}

export function Collapsible({
  title,
  hint,
  onOpen,
  defaultOpen = false,
  children,
}: {
  title: string;
  hint: string;
  onOpen?: () => void;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl border border-[var(--border-hairline)] bg-white">
      <button
        onClick={() => {
          if (!open) onOpen?.();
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

export type TailorState = "idle" | "loading" | "error" | "auth";

/** The KISS note and the resume, each collapsible, with Copy and (for the resume) PDF. */
export function TailoredSections({
  tailored,
  state,
  error,
  onOpen,
  defaultOpen = false,
  signInNext,
  company,
  title,
}: {
  tailored: Tailored | null;
  state: TailorState;
  error: string | null;
  onOpen?: () => void;
  defaultOpen?: boolean;
  signInNext: string;
  company: string | null;
  title: string;
}) {
  const body = (text: string | undefined, children: React.ReactNode, extra?: React.ReactNode) => {
    if (state === "loading" || (!tailored && state === "idle")) return <p className="text-sm text-[var(--text-muted)]">Putting it together from your career bank…</p>;
    if (state === "auth")
      return (
        <p className="text-sm text-[var(--text-secondary)]">
          It carries your contact details, so it&apos;s only shown when signed in.{" "}
          <Link href={`/login?next=${encodeURIComponent(signInNext)}`} className="font-semibold text-[var(--text-primary)] underline underline-offset-2">
            Sign in
          </Link>
        </p>
      );
    if (state === "error" || !tailored) return <p className="text-sm text-[var(--status-critical)]">{error}</p>;
    return (
      <div>
        <div className="mb-2 flex flex-wrap justify-end gap-2">
          {extra}
          <CopyButton text={text} />
        </div>
        {children}
      </div>
    );
  };

  return (
    <>
      <Collapsible title="Short KISS CV" hint="A few lines to send with your application" onOpen={onOpen} defaultOpen={defaultOpen}>
        {body(
          tailored?.noteText,
          tailored && (
            <>
              {/* Older cached answers may predate subjects. */}
              {tailored.subjects?.length ? <SubjectLines subjects={tailored.subjects} /> : null}
              <NoteView note={tailored.note} />
            </>
          ),
        )}
      </Collapsible>
      <Collapsible title="Suggested resume" hint="Full, ordered for this post" onOpen={onOpen} defaultOpen={defaultOpen}>
        {body(
          tailored?.resumeText,
          tailored && (
            <>
              <ResumeView resume={tailored.resume} />
              <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                Every line is from your career bank, chosen and ordered for this post. Nothing is made up.
              </p>
            </>
          ),
          tailored && <PdfButton resume={tailored.resume} fileName={resumeFileName(tailored.resume, company, title)} />,
        )}
      </Collapsible>
      <Collapsible
        title="Video intro script"
        hint={tailored ? `About ${formatDuration(tailored.script.seconds)} to read aloud · ${tailored.script.words} words` : "A 1–2 minute introduction to record"}
        onOpen={onOpen}
        defaultOpen={defaultOpen}
      >
        {body(tailored?.scriptText, tailored && <ScriptView script={tailored.script} />)}
      </Collapsible>
    </>
  );
}

export function CopyButton({ text }: { text: string | undefined }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        if (!text) return;
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "Copied" : "Copy as text"}
    </button>
  );
}

function PdfButton({ resume, fileName }: { resume: TailoredResume; fileName: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        try {
          await downloadResumePdf(resume, fileName);
        } finally {
          setBusy(false);
        }
      }}
      disabled={busy}
      className="inline-flex items-center gap-1 rounded-lg bg-[var(--sidebar-bg)] px-2 py-1 text-xs font-medium text-white disabled:opacity-70"
    >
      <FileDown size={13} />
      {busy ? "Making PDF…" : "Download PDF"}
    </button>
  );
}

const SUBJECT_STYLES = ["Clear", "Proof", "Personal"];

/** Three subject lines; each is a button that copies itself. */
function SubjectLines({ subjects }: { subjects: string[] }) {
  const [copied, setCopied] = useState<number | null>(null);
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Subject line · tap one to copy</p>
      <ul className="space-y-1.5">
        {subjects.map((s, i) => (
          <li key={s}>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(s);
                setCopied(i);
                setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500);
              }}
              aria-label={`Copy subject line: ${s}`}
              className="flex w-full items-start gap-2 rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2.5 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:border-[#5b95e0] hover:bg-[#f4f8fe]"
            >
              <span className="mt-0.5 w-14 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {SUBJECT_STYLES[i] ?? ""}
              </span>
              <span className="min-w-0 flex-1 font-medium">{s}</span>
              <span className="mt-0.5 shrink-0 text-[var(--text-muted)]">{copied === i ? <Check size={14} /> : <Copy size={14} />}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NoteView({ note }: { note: CoverNote }) {
  return (
    <div className="space-y-3 rounded-lg bg-[var(--surface-page)] p-3 text-sm leading-relaxed text-[var(--text-primary)]">
      {note.paragraphs.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <p className="whitespace-pre-line">{note.signOff.join("\n")}</p>
    </div>
  );
}

/** Read at an easy pace: a heading per part, so the recording can breathe between them. */
function ScriptView({ script }: { script: VideoScript }) {
  return (
    <div className="space-y-3">
      {script.sections.map((s) => (
        <div key={s.label}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{s.label}</p>
          <p className="mt-0.5 text-[15px] leading-relaxed text-[var(--text-primary)]">{s.text}</p>
        </div>
      ))}
      <p className="text-[11px] text-[var(--text-muted)]">
        Timed at 140 words a minute. The facts are lines from your career bank; say them in your own words if that feels more natural.
      </p>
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
            <p className="text-xs text-[var(--text-muted)]">{[r.location, r.when].filter(Boolean).join(" · ")}</p>
            <BulletList items={r.bullets} />
          </div>
        ))}
      </div>
      <div>
        <ResumeHeading>Education</ResumeHeading>
        <BulletList items={resume.education} />
      </div>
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

export function Description({
  detail,
  error,
  source,
}: {
  detail: JobDetail | null;
  error: string | null;
  source: JobSource;
}) {
  return (
    <section>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">About the job</h3>
      {detail?.readError && (
        <p className="mt-1 text-xs text-[var(--status-critical)]">
          Couldn&apos;t read the post just now ({detail.readError}). Open it on {SOURCE_META[source].label}.
        </p>
      )}
      {error && <p className="mt-1 text-xs text-[var(--status-critical)]">{error}</p>}
      {!detail && !error ? (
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
  );
}
