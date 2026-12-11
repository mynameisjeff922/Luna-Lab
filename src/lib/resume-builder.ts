import type { BankEntry, CareerBank } from "@/lib/career-bank";
import {
  contactLines,
  educationLine,
  headlineRole,
  noteParts,
  shortSkill,
  tailorResume,
  writeNote,
  type CoverNote,
  type TailoredResume,
  type TailorInput,
} from "@/lib/job-tailor";

/**
 * The resume builder (/jobs?tab=builder): a resume or a short KISS CV put
 * together by ticking lines of the career bank.
 *
 * Picks name bank lines, never copy them: a bullet is "entryId#variantIndex",
 * a skill its bank name, education its index id. So the builder can still
 * only say what the bank says, and what's stored (the `resume-builder`
 * setting) holds no wording or contact details. A re-imported bank that no
 * longer has a line simply drops that pick (`cleanPicks`).
 *
 * Pure, client-safe: the page builds the preview from these as you tick.
 */

export type BuilderMode = "resume" | "note";

export interface ResumePicks {
  /** Index into the bank's headlines, or null for none. */
  headline: number | null;
  /** Index into the bank's summaries, or null for none. */
  summary: number | null;
  /** "entryId#variantIndex", in the order they were ticked (the resume uses the bank's order). */
  bullets: string[];
  /** Roles shown even with no bullet ticked under them. */
  roles: number[];
  /** Bank skill names. */
  skills: string[];
  /** Bank education ids. */
  education: string[];
}

export interface NotePicks {
  headline: number | null;
  /** In the order they were ticked, which is the order the note tells them. */
  bullets: string[];
  /** Bank skill names, Advanced only — the note calls them daily. */
  tools: string[];
  title: string;
  company: string;
}

export interface BuilderPicks {
  mode: BuilderMode;
  resume: ResumePicks;
  note: NotePicks;
}

/** The note reads best with two moments; more are allowed, they just run long. */
export const NOTE_TOOLS_MAX = 3;

export const bulletKey = (entryId: string, variant: number) => `${entryId}#${variant}`;

function readKey(key: string): { id: string; variant: number } | null {
  const at = key.lastIndexOf("#");
  if (at < 1) return null;
  const variant = Number(key.slice(at + 1));
  return Number.isInteger(variant) && variant >= 0 ? { id: key.slice(0, at), variant } : null;
}

/** The bank line a key names, or null if the bank no longer has it. */
export function lineFor(bank: CareerBank, key: string): { entry: BankEntry; text: string } | null {
  const k = readKey(key);
  if (!k) return null;
  const entry = bank.entries.find((e) => e.id === k.id);
  const text = entry?.variants[k.variant];
  return entry && text ? { entry, text } : null;
}

const EMPTY_RESUME: ResumePicks = { headline: null, summary: null, bullets: [], roles: [], skills: [], education: [] };
const EMPTY_NOTE: NotePicks = { headline: null, bullets: [], tools: [], title: "", company: "" };

export function blankPicks(mode: BuilderMode = "resume"): BuilderPicks {
  return { mode, resume: { ...EMPTY_RESUME }, note: { ...EMPTY_NOTE } };
}

/** The key of the bank line with this wording, under this role (null: a project). */
function keyForText(bank: CareerBank, text: string, role: number | null | undefined): string | null {
  for (const entry of bank.entries) {
    if (role !== undefined && entry.role !== role) continue;
    const i = entry.variants.indexOf(text);
    if (i >= 0) return bulletKey(entry.id, i);
  }
  return null;
}

const notNull = <T,>(v: T | null): v is T => v !== null;

/** A tailored resume turned back into the ticks that make it. */
function resumePicksFrom(bank: CareerBank, resume: TailoredResume): ResumePicks {
  const bullets: string[] = [];
  resume.roles.forEach((r, i) => bullets.push(...r.bullets.map((b) => keyForText(bank, b, i)).filter(notNull)));
  for (const p of resume.projects) bullets.push(...p.bullets.map((b) => keyForText(bank, b, null)).filter(notNull));
  const items = new Set(resume.skills.flatMap((g) => g.items));
  const headline = bank.profile.headlines.findIndex((h) => h.headline === resume.headline);
  const summary = bank.profile.summaries.findIndex((s) => s.text === resume.summary);
  return {
    headline: headline >= 0 ? headline : null,
    summary: summary >= 0 ? summary : null,
    bullets,
    roles: bank.roles.map((_, i) => i),
    skills: bank.skills.filter((s) => items.has(shortSkill(s.name))).map((s) => s.name),
    education: bank.education.filter((e) => e.kind !== "training").map((e) => e.id),
  };
}

/**
 * Picks to start from: the suggested resume and note for a post, or with no
 * post, the bank's general-purpose ones (its default headline, the latest
 * roles' first lines, the skills it rates Working or better).
 */
export function suggestedPicks(bank: CareerBank, post?: TailorInput & { company?: string | null }): BuilderPicks {
  const input: TailorInput = post ?? { title: "", skills: [], niche: null };
  const resume = resumePicksFrom(bank, tailorResume(input, bank));

  const parts = noteParts(input, bank);
  const advanced = new Set(bank.skills.filter((s) => s.level === "Advanced").map((s) => s.name));
  const noteHeadline = bank.profile.headlines.findIndex((h) => headlineRole(h.headline) === parts.role);
  // With no post, the note's moments are the latest role's first two lines.
  const moments = post
    ? parts.moments.map((m) => keyForText(bank, m.text, m.role)).filter(notNull)
    : resume.bullets.slice(0, 2);
  const tools = post
    ? parts.tools.map((t) => bank.skills.find((s) => advanced.has(s.name) && shortSkill(s.name).toLowerCase().includes(t.toLowerCase()))?.name ?? null).filter(notNull)
    : [];

  return {
    mode: "resume",
    resume,
    note: {
      headline: noteHeadline >= 0 ? noteHeadline : resume.headline,
      bullets: moments,
      tools: [...new Set(tools)].slice(0, NOTE_TOOLS_MAX),
      title: post?.title ?? "",
      company: post?.company ?? "",
    },
  };
}

/** Drop picks the bank no longer has, so a re-import can't leave dead ticks. */
export function cleanPicks(bank: CareerBank, picks: BuilderPicks): BuilderPicks {
  const line = (k: string) => lineFor(bank, k) !== null;
  const index = (i: number | null, list: unknown[]) => (i !== null && i >= 0 && i < list.length ? i : null);
  const skillNames = new Set(bank.skills.map((s) => s.name));
  const educationIds = new Set(bank.education.map((e) => e.id));
  return {
    mode: picks.mode,
    resume: {
      headline: index(picks.resume.headline, bank.profile.headlines),
      summary: index(picks.resume.summary, bank.profile.summaries),
      bullets: [...new Set(picks.resume.bullets.filter(line))],
      roles: [...new Set(picks.resume.roles.filter((r) => r >= 0 && r < bank.roles.length))],
      skills: [...new Set(picks.resume.skills.filter((s) => skillNames.has(s)))],
      education: [...new Set(picks.resume.education.filter((e) => educationIds.has(e)))],
    },
    note: {
      ...picks.note,
      headline: index(picks.note.headline, bank.profile.headlines),
      bullets: [...new Set(picks.note.bullets.filter(line))],
      tools: [...new Set(picks.note.tools.filter((s) => skillNames.has(s)))].slice(0, NOTE_TOOLS_MAX),
    },
  };
}

/** Picks as stored or served: checked loosely, then cleaned against the bank. */
export function isBuilderPicks(v: unknown): v is BuilderPicks {
  const o = v as BuilderPicks | null;
  const strings = (a: unknown) => Array.isArray(a) && a.every((x) => typeof x === "string");
  const index = (n: unknown) => n === null || typeof n === "number";
  return (
    !!o &&
    (o.mode === "resume" || o.mode === "note") &&
    !!o.resume &&
    index(o.resume.headline) &&
    index(o.resume.summary) &&
    strings(o.resume.bullets) &&
    Array.isArray(o.resume.roles) &&
    strings(o.resume.skills) &&
    strings(o.resume.education) &&
    !!o.note &&
    index(o.note.headline) &&
    strings(o.note.bullets) &&
    strings(o.note.tools) &&
    typeof o.note.title === "string" &&
    typeof o.note.company === "string"
  );
}

/** The bank's position of a line, so a resume reads in the bank's order whatever order it was ticked in. */
function bankOrder(bank: CareerBank) {
  const pos = new Map(bank.entries.map((e, i) => [e.id, i]));
  return (a: string, b: string) => {
    const ka = readKey(a)!;
    const kb = readKey(b)!;
    return (pos.get(ka.id) ?? 0) - (pos.get(kb.id) ?? 0) || ka.variant - kb.variant;
  };
}

export function buildResume(bank: CareerBank, picks: ResumePicks): TailoredResume {
  const keys = picks.bullets.filter((k) => lineFor(bank, k)).sort(bankOrder(bank));
  const lines = keys.map((k) => lineFor(bank, k)!);
  const shownRoles = new Set(picks.roles);
  for (const l of lines) if (l.entry.role !== null) shownRoles.add(l.entry.role);

  const roles = bank.roles
    .map((role, i) => ({ role, i }))
    .filter(({ i }) => shownRoles.has(i))
    .map(({ role, i }) => ({
      title: role.title,
      company: role.company,
      location: role.location,
      when: role.when,
      bullets: lines.filter((l) => l.entry.role === i).map((l) => l.text),
    }));

  const projects: TailoredResume["projects"] = [];
  for (const l of lines) {
    if (l.entry.role !== null) continue;
    const last = projects[projects.length - 1];
    if (last && last.name === l.entry.name) last.bullets.push(l.text);
    else projects.push({ name: l.entry.name, when: l.entry.when === "—" ? "" : l.entry.when, bullets: [l.text] });
  }

  const picked = new Set(picks.skills);
  const groups = new Map<string, string[]>();
  for (const s of bank.skills) {
    if (!picked.has(s.name)) continue;
    groups.set(s.group, [...(groups.get(s.group) ?? []), shortSkill(s.name)]);
  }

  const education = new Set(picks.education);
  return {
    name: bank.profile.name,
    headline: picks.headline === null ? "" : (bank.profile.headlines[picks.headline]?.headline ?? ""),
    contact: contactLines(bank),
    summary: picks.summary === null ? null : (bank.profile.summaries[picks.summary]?.text ?? null),
    skills: [...groups.entries()].map(([group, items]) => ({ group, items })),
    roles,
    projects,
    education: bank.education.filter((e) => education.has(e.id)).map(educationLine),
  };
}

export function buildNote(bank: CareerBank, picks: NotePicks): CoverNote {
  const headline = picks.headline === null ? "" : (bank.profile.headlines[picks.headline]?.headline ?? "");
  return writeNote(
    {
      role: headlineRole(headline),
      moments: picks.bullets
        .map((k) => lineFor(bank, k))
        .filter(notNull)
        .map((l) => ({ role: l.entry.role, text: l.text })),
      tools: picks.tools.map(shortSkill),
      title: picks.title,
      company: picks.company,
    },
    bank,
  );
}
