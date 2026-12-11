"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, FileDown, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BankEntry, CareerBank } from "@/lib/career-bank";
import { noteText, resumeText, shortSkill } from "@/lib/job-tailor";
import type { JobListing } from "@/lib/jobs";
import {
  NOTE_TOOLS_MAX,
  blankPicks,
  buildNote,
  buildResume,
  bulletKey,
  cleanPicks,
  isBuilderPicks,
  suggestedPicks,
  type BuilderMode,
  type BuilderPicks,
  type NotePicks,
  type ResumePicks,
} from "@/lib/resume-builder";
import { jobsApi } from "@/components/jobs/jobs-client";
import { CopyButton, NoteView } from "@/components/jobs/job-report";
import { ResumePreview } from "@/components/jobs/resume-preview";
import { downloadResumePdf, resumeFileName } from "@/components/jobs/resume-pdf";

/** Picks are saved this long after the last tick. */
const SAVE_MS = 800;

type Load = { state: "loading" } | { state: "auth" } | { state: "error"; message: string } | { state: "ready"; bank: CareerBank };

/**
 * Job Hunt's Builder tab: tick lines of the career bank on the side and the
 * resume (as its real PDF) or the short KISS CV fills in beside them.
 *
 * Everything ticked is a bank line, so nothing here can say what the bank
 * doesn't. The ticks are saved to the `resume-builder` setting (references,
 * not wording) so a half-built resume is still there on another device.
 */
export function ResumeBuilder({ jobs }: { jobs: JobListing[] }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [picks, setPicks] = useState<BuilderPicks | null>(null);
  /** What "Fill from" replaced, for Undo. */
  const [undo, setUndo] = useState<BuilderPicks | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "failed">("saved");
  const [phoneView, setPhoneView] = useState<"pick" | "preview">("pick");
  const [pages, setPages] = useState<number | null>(null);
  const loadedPicks = useRef<BuilderPicks | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await jobsApi<{ bank: CareerBank; picks: unknown }>("/api/jobs/builder");
      if (res.status === 401) return setLoad({ state: "auth" });
      if (!res.ok || !res.data) return setLoad({ state: "error", message: res.error ?? "Couldn't load your career bank." });
      const { bank, picks: stored } = res.data;
      const start = isBuilderPicks(stored) ? cleanPicks(bank, stored) : suggestedPicks(bank);
      loadedPicks.current = start;
      setPicks(start);
      setLoad({ state: "ready", bank });
    })();
  }, []);

  // Save after a pause; the first value is what was just loaded, so it isn't written back.
  useEffect(() => {
    if (!picks || picks === loadedPicks.current) return;
    setSaved("saving");
    const t = setTimeout(async () => {
      const res = await jobsApi("/api/jobs/builder", { method: "PUT", body: JSON.stringify({ picks }) });
      setSaved(res.ok ? "saved" : "failed");
    }, SAVE_MS);
    return () => clearTimeout(t);
  }, [picks]);

  const bank = load.state === "ready" ? load.bank : null;
  const resume = useMemo(() => (bank && picks ? buildResume(bank, picks.resume) : null), [bank, picks]);
  const note = useMemo(() => (bank && picks ? buildNote(bank, picks.note) : null), [bank, picks]);

  if (load.state === "loading") return <p className="mt-10 text-center text-sm text-[var(--text-secondary)]">Opening your career bank…</p>;
  if (load.state === "auth")
    return (
      <p className="mt-6 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 py-3 text-sm text-[var(--text-secondary)]">
        The builder shows your contact details and work history, so it&apos;s only open when signed in.{" "}
        <Link href={`/login?next=${encodeURIComponent("/jobs?tab=builder")}`} className="font-semibold text-[var(--text-primary)] underline underline-offset-2">
          Sign in
        </Link>
      </p>
    );
  if (load.state === "error" || !bank || !picks || !resume || !note)
    return <p className="mt-6 text-sm text-[var(--status-critical)]">{load.state === "error" ? load.message : "Couldn't load your career bank."}</p>;

  const mode = picks.mode;
  const change = (next: BuilderPicks) => {
    setUndo(null);
    setPicks(next);
  };
  const setResume = (fn: (r: ResumePicks) => ResumePicks) => change({ ...picks, resume: fn(picks.resume) });
  const setNote = (fn: (n: NotePicks) => NotePicks) => change({ ...picks, note: fn(picks.note) });

  const fillFrom = (value: string) => {
    let next: BuilderPicks;
    if (value === "blank") next = blankPicks();
    else if (value === "suggested") next = suggestedPicks(bank);
    else {
      const post = jobs.find((j) => j.id === value);
      if (!post) return;
      next = suggestedPicks(bank, { title: post.title, company: post.company, skills: post.skills, niche: post.niche });
    }
    // Only the side being built is replaced; the other keeps its ticks.
    setPicks({ ...picks, [mode]: next[mode] });
    setUndo(picks);
  };

  const tracked = jobs.filter((j) => j.application).slice(0, 25);
  const forYou = jobs.filter((j) => !j.application && !j.hidden && j.fit.score >= 60).slice(0, 25);

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-2 backdrop-blur">
        <div role="radiogroup" aria-label="What to build" className="flex rounded-xl bg-[var(--surface-page)] p-1">
          {(
            [
              ["resume", "Resume"],
              ["note", "Short KISS CV"],
            ] as [BuilderMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              role="radio"
              aria-checked={mode === key}
              onClick={() => setPicks({ ...picks, mode: key })}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                mode === key ? "bg-white text-[var(--text-primary)] shadow-sm" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          aria-label="Fill the ticks from"
          value=""
          onChange={(e) => fillFrom(e.target.value)}
          className="min-w-0 max-w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1.5 text-sm text-[var(--text-primary)] sm:max-w-72"
        >
          <option value="" disabled>
            Fill from…
          </option>
          <option value="suggested">General suggestion</option>
          <option value="blank">Nothing (clear all)</option>
          {tracked.length > 0 && (
            <optgroup label="Tracked posts">
              {tracked.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                  {j.company ? ` · ${j.company}` : ""}
                </option>
              ))}
            </optgroup>
          )}
          {forYou.length > 0 && (
            <optgroup label="For you">
              {forYou.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                  {j.company ? ` · ${j.company}` : ""}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {undo && (
          <button
            onClick={() => {
              setPicks(undo);
              setUndo(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw size={14} />
            Undo
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          <span className={cn("text-xs", saved === "failed" ? "text-[var(--status-critical)]" : "text-[var(--text-muted)]")} aria-live="polite">
            {saved === "saving" ? "Saving…" : saved === "failed" ? "Not saved" : "Saved"}
          </span>
          <CopyButton text={mode === "resume" ? resumeText(resume) : noteText(note)} />
          {mode === "resume" && <PdfButton onClick={() => downloadResumePdf(resume, resumeFileName(resume, null, ""), { trim: false })} />}
        </div>
      </div>

      <div role="tablist" aria-label="Builder view" className="mt-3 flex rounded-xl border border-[var(--border-hairline)] bg-white/80 p-1 lg:hidden">
        {(
          [
            ["pick", "Pick lines"],
            ["preview", "Preview"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={phoneView === key}
            onClick={() => setPhoneView(key)}
            className={cn(
              "flex-1 rounded-lg px-3 py-1.5 text-sm font-medium",
              phoneView === key ? "bg-[var(--sidebar-bg)] text-white" : "text-[var(--text-secondary)]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <aside
          aria-label="Career bank"
          className={cn(
            "min-w-0 rounded-2xl border border-[var(--border-hairline)] bg-white/90 backdrop-blur lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto",
            phoneView !== "pick" && "hidden",
          )}
        >
          {mode === "resume" ? (
            <ResumePicker bank={bank} picks={picks.resume} onChange={setResume} />
          ) : (
            <NotePicker bank={bank} picks={picks.note} onChange={setNote} />
          )}
        </aside>

        <section aria-label="Preview" className={cn("min-w-0 lg:block", phoneView !== "preview" && "hidden")}>
          {mode === "resume" ? (
            <>
              <p
                className={cn(
                  "mb-2 text-xs",
                  pages !== null && pages > 1 ? "font-medium text-[#9a5b00]" : "text-[var(--text-muted)]",
                )}
              >
                {pages === null
                  ? "This is the PDF exactly as it downloads."
                  : pages === 1
                    ? "Fits on one page. This is the PDF exactly as it downloads."
                    : `Runs to ${pages} pages, even in the smallest type. Untick a few lines to fit one.`}
              </p>
              <ResumePreview resume={resume} onPages={setPages} />
            </>
          ) : (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-white p-4 shadow-[var(--shadow-card)]">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Short KISS CV</p>
              <NoteView note={note} />
              <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                The first line you tick is told as &ldquo;I&apos;ve done this before at…&rdquo;, the rest as &ldquo;I also…&rdquo;. Two reads best.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function PdfButton({ onClick }: { onClick: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        try {
          await onClick();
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

// --- The side list ----------------------------------------------------------

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const entryKeys = (e: BankEntry) => e.variants.map((_, i) => bulletKey(e.id, i));

function ResumePicker({ bank, picks, onChange }: { bank: CareerBank; picks: ResumePicks; onChange: (fn: (r: ResumePicks) => ResumePicks) => void }) {
  const ticked = new Set(picks.bullets);
  const roleEntries = (i: number) => bank.entries.filter((e) => e.role === i && e.variants.length);
  const projects = bank.entries.filter((e) => e.role === null && e.variants.length);
  const skillGroups = groupSkills(bank.skills);
  const pickedSkills = new Set(picks.skills);

  const toggleEntry = (e: BankEntry) =>
    onChange((r) => {
      const keys = entryKeys(e);
      return keys.some((k) => r.bullets.includes(k))
        ? { ...r, bullets: r.bullets.filter((k) => !keys.includes(k)) }
        : { ...r, bullets: [...r.bullets, keys[0]] };
    });
  const toggleLine = (key: string) => onChange((r) => ({ ...r, bullets: toggle(r.bullets, key) }));

  return (
    <>
      <PickSection title="Headline" count={picks.headline === null ? 0 : 1}>
        <RadioList
          name="resume-headline"
          value={picks.headline}
          options={bank.profile.headlines.map((h) => ({ label: h.headline, hint: h.useFor }))}
          onChange={(headline) => onChange((r) => ({ ...r, headline }))}
        />
      </PickSection>

      <PickSection title="Summary" count={picks.summary === null ? 0 : 1} defaultOpen={false}>
        <RadioList
          name="resume-summary"
          value={picks.summary}
          options={bank.profile.summaries.map((s) => ({ label: s.heading, hint: s.text }))}
          onChange={(summary) => onChange((r) => ({ ...r, summary }))}
        />
      </PickSection>

      <PickSection title="Work experience" count={picks.bullets.filter((k) => bank.entries.some((e) => e.role !== null && k.startsWith(`${e.id}#`))).length}>
        {bank.roles.map((role, i) => {
          const entries = roleEntries(i);
          const keys = entries.flatMap(entryKeys);
          const shown = picks.roles.includes(i) || keys.some((k) => ticked.has(k));
          return (
            <Group
              key={`${role.company}-${i}`}
              defaultOpen={i === 0 || keys.some((k) => ticked.has(k))}
              head={
                <Tick
                  checked={shown}
                  onChange={() =>
                    onChange((r) =>
                      shown
                        ? { ...r, roles: r.roles.filter((x) => x !== i), bullets: r.bullets.filter((k) => !keys.includes(k)) }
                        : { ...r, roles: [...r.roles, i] },
                    )
                  }
                  strong
                >
                  {role.title} — {role.company}
                  <span className="block text-[11px] font-normal text-[var(--text-muted)]">{role.when}</span>
                </Tick>
              }
            >
              {entries.map((e) => (
                <EntryTicks key={e.id} entry={e} ticked={ticked} onEntry={() => toggleEntry(e)} onLine={toggleLine} />
              ))}
            </Group>
          );
        })}
      </PickSection>

      <PickSection title="Projects" count={picks.bullets.filter((k) => projects.some((e) => k.startsWith(`${e.id}#`))).length}>
        {projects.map((e) => (
          <EntryTicks key={e.id} entry={e} ticked={ticked} onEntry={() => toggleEntry(e)} onLine={toggleLine} showWhen />
        ))}
      </PickSection>

      <PickSection title="Skills" count={picks.skills.length} defaultOpen={false}>
        {skillGroups.map(([group, skills]) => {
          const names = skills.map((s) => s.name);
          const on = names.filter((n) => pickedSkills.has(n)).length;
          return (
            <Group
              key={group}
              defaultOpen={on > 0}
              head={
                <Tick
                  checked={on === names.length}
                  mixed={on > 0 && on < names.length}
                  onChange={() =>
                    onChange((r) => ({
                      ...r,
                      skills: on ? r.skills.filter((s) => !names.includes(s)) : [...r.skills, ...names],
                    }))
                  }
                  strong
                >
                  {group}
                </Tick>
              }
            >
              {skills.map((s) => (
                <Tick key={s.name} checked={pickedSkills.has(s.name)} onChange={() => onChange((r) => ({ ...r, skills: toggle(r.skills, s.name) }))}>
                  {shortSkill(s.name)} <Level level={s.level} />
                </Tick>
              ))}
            </Group>
          );
        })}
      </PickSection>

      <PickSection title="Education" count={picks.education.length} defaultOpen={false}>
        {bank.education.map((e) => (
          <Tick key={e.id} checked={picks.education.includes(e.id)} onChange={() => onChange((r) => ({ ...r, education: toggle(r.education, e.id) }))}>
            {e.summary}
            <span className="block text-[11px] text-[var(--text-muted)]">
              {e.when} · {e.kind}
            </span>
          </Tick>
        ))}
      </PickSection>
    </>
  );
}

function NotePicker({ bank, picks, onChange }: { bank: CareerBank; picks: NotePicks; onChange: (fn: (n: NotePicks) => NotePicks) => void }) {
  const ticked = new Set(picks.bullets);
  const order = new Map(picks.bullets.map((k, i) => [k, i + 1]));
  const projects = bank.entries.filter((e) => e.role === null && e.variants.length);
  const advanced = bank.skills.filter((s) => s.level === "Advanced");
  const field = "mt-1 block w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1.5 text-sm text-[var(--text-primary)]";

  const toggleEntry = (e: BankEntry) =>
    onChange((n) => {
      const keys = entryKeys(e);
      return keys.some((k) => n.bullets.includes(k))
        ? { ...n, bullets: n.bullets.filter((k) => !keys.includes(k)) }
        : { ...n, bullets: [...n.bullets, keys[0]] };
    });
  const toggleLine = (key: string) => onChange((n) => ({ ...n, bullets: toggle(n.bullets, key) }));

  return (
    <>
      <PickSection title="The job" count={[picks.title, picks.company].filter((v) => v.trim()).length}>
        <div className="grid gap-2 px-1 sm:grid-cols-2 lg:grid-cols-1">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Job title
            <input value={picks.title} onChange={(e) => onChange((n) => ({ ...n, title: e.target.value }))} placeholder="Power BI Developer" className={field} />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Company
            <input value={picks.company} onChange={(e) => onChange((n) => ({ ...n, company: e.target.value }))} placeholder="Optional" className={field} />
          </label>
        </div>
      </PickSection>

      <PickSection title="Introduce yourself as" count={picks.headline === null ? 0 : 1}>
        <RadioList
          name="note-headline"
          value={picks.headline}
          options={bank.profile.headlines.map((h) => ({ label: h.headline, hint: h.useFor }))}
          onChange={(headline) => onChange((n) => ({ ...n, headline }))}
        />
      </PickSection>

      <PickSection title="Experience to mention" count={picks.bullets.filter((k) => bank.entries.some((e) => e.role !== null && k.startsWith(`${e.id}#`))).length}>
        {bank.roles.map((role, i) => {
          const entries = bank.entries.filter((e) => e.role === i && e.variants.length);
          return (
            <Group
              key={`${role.company}-${i}`}
              defaultOpen={i === 0 || entries.some((e) => entryKeys(e).some((k) => ticked.has(k)))}
              head={
                <p className="py-1 text-sm font-semibold text-[var(--text-primary)]">
                  {role.title} — {role.company}
                  <span className="block text-[11px] font-normal text-[var(--text-muted)]">{role.when}</span>
                </p>
              }
            >
              {entries.map((e) => (
                <EntryTicks key={e.id} entry={e} ticked={ticked} order={order} onEntry={() => toggleEntry(e)} onLine={toggleLine} />
              ))}
            </Group>
          );
        })}
      </PickSection>

      <PickSection title="Projects to mention" count={picks.bullets.filter((k) => projects.some((e) => k.startsWith(`${e.id}#`))).length} defaultOpen={false}>
        {projects.map((e) => (
          <EntryTicks key={e.id} entry={e} ticked={ticked} order={order} onEntry={() => toggleEntry(e)} onLine={toggleLine} showWhen />
        ))}
      </PickSection>

      <PickSection title="Tools you use daily" count={picks.tools.length}>
        <p className="px-1 pb-1 text-[11px] text-[var(--text-muted)]">Up to {NOTE_TOOLS_MAX}, from your Advanced skills — the note says you use them daily in production.</p>
        {advanced.map((s) => {
          const on = picks.tools.includes(s.name);
          return (
            <Tick
              key={s.name}
              checked={on}
              disabled={!on && picks.tools.length >= NOTE_TOOLS_MAX}
              onChange={() => onChange((n) => ({ ...n, tools: toggle(n.tools, s.name) }))}
            >
              {shortSkill(s.name)}
            </Tick>
          );
        })}
      </PickSection>
    </>
  );
}

function groupSkills(skills: CareerBank["skills"]): [string, CareerBank["skills"]][] {
  const groups = new Map<string, CareerBank["skills"]>();
  for (const s of skills) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  return [...groups.entries()];
}

/** An entry and its sub bullets (the bank's variants): ticking the entry takes its first wording. */
function EntryTicks({
  entry,
  ticked,
  order,
  onEntry,
  onLine,
  showWhen = false,
}: {
  entry: BankEntry;
  ticked: Set<string>;
  /** Note mode: the position each ticked line is told in. */
  order?: Map<string, number>;
  onEntry: () => void;
  onLine: (key: string) => void;
  showWhen?: boolean;
}) {
  const keys = entryKeys(entry);
  const on = keys.filter((k) => ticked.has(k)).length;
  return (
    <div className="py-0.5">
      <Tick checked={on > 0 && on === keys.length} mixed={on > 0 && on < keys.length} onChange={onEntry} strong>
        {entry.name}
        {showWhen && entry.when && entry.when !== "—" && <span className="font-normal text-[var(--text-muted)]"> · {entry.when}</span>}
      </Tick>
      <div className="ml-6 border-l border-[var(--border-hairline)] pl-2">
        {entry.variants.map((v, i) => {
          const key = keys[i];
          const n = order?.get(key);
          return (
            <Tick key={key} checked={ticked.has(key)} onChange={() => onLine(key)} small>
              {n !== undefined && (
                <span className="mr-1 inline-grid h-4 min-w-4 place-items-center rounded-full bg-[var(--sidebar-bg)] px-1 text-[10px] font-semibold text-white">{n}</span>
              )}
              {v}
            </Tick>
          );
        })}
      </div>
    </div>
  );
}

function Tick({
  checked,
  mixed = false,
  disabled = false,
  onChange,
  strong = false,
  small = false,
  children,
}: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  onChange: () => void;
  strong?: boolean;
  small?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 hover:bg-[var(--surface-page)]",
        disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
        small ? "text-xs leading-snug text-[var(--text-secondary)]" : "text-sm text-[var(--text-primary)]",
        strong && "font-semibold",
      )}
    >
      <input ref={ref} type="checkbox" checked={checked} disabled={disabled} onChange={onChange} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sidebar-bg)]" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

function RadioList({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: number | null;
  options: { label: string; hint?: string }[];
  onChange: (value: number | null) => void;
}) {
  const all = [{ label: "None", hint: undefined as string | undefined, i: null as number | null }, ...options.map((o, i) => ({ ...o, i }))];
  return (
    <div role="radiogroup">
      {all.map((o) => (
        <label key={o.i ?? "none"} className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 text-sm text-[var(--text-primary)] hover:bg-[var(--surface-page)]">
          <input type="radio" name={name} checked={value === o.i} onChange={() => onChange(o.i)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sidebar-bg)]" />
          <span className="min-w-0">
            {o.label}
            {o.hint && <span className="line-clamp-2 block text-[11px] text-[var(--text-muted)]">{o.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

function Level({ level }: { level: string }) {
  return <span className="ml-1 rounded bg-[var(--surface-page)] px-1 py-px text-[10px] font-medium text-[var(--text-muted)]">{level}</span>;
}

function PickSection({ title, count, defaultOpen = true, children }: { title: string; count: number; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-[var(--border-hairline)] last:border-b-0">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left">
        <span className="text-sm font-semibold text-[var(--text-primary)]">
          {title}
          {count > 0 && <span className="ml-1.5 rounded-full bg-[var(--surface-page)] px-1.5 py-px text-[11px] font-medium text-[var(--text-secondary)]">{count}</span>}
        </span>
        <ChevronDown size={16} className={cn("text-[var(--text-muted)] transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="animate-reveal px-2 pb-3">{children}</div>}
    </section>
  );
}

function Group({ head, defaultOpen, children }: { head: React.ReactNode; defaultOpen: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mt-1 rounded-xl bg-[var(--surface-page)]/60 p-1">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">{head}</div>
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Hide lines" : "Show lines"} className="mt-1 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <ChevronDown size={15} className={cn("transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && <div className="pl-2">{children}</div>}
    </div>
  );
}
