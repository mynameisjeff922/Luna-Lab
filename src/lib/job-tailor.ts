import { TERM_BY_LABEL, type Term } from "@/lib/job-terms";
import type { BankEntry, CareerBank } from "@/lib/career-bank";
import { skillProfile, termWeight } from "@/lib/job-fit";

/**
 * A short KISS CV and a full suggested resume for one post, assembled from the
 * career bank.
 *
 * Nothing is written here: every bullet is one of the bank's own Variants, so
 * its first rule — never invent — holds by construction. What this decides is
 * the choosing and the order, following the bank's rules.md: entries picked
 * by the tags the post asks for, ordered by relevance inside each role (not by
 * date), at most 6 bullets for the latest role and 4 for older ones, 2–3
 * projects, and the variant that uses the post's own terms where there's a
 * choice. The headline and summary are the bank's, picked by the post's niche.
 */

export interface TailorInput {
  title: string;
  skills: string[];
  niche: string | null;
}

export interface ResumeRole {
  title: string;
  company: string;
  location: string;
  when: string;
  bullets: string[];
}

export interface TailoredResume {
  name: string;
  headline: string;
  contact: string[];
  summary: string | null;
  skills: { group: string; items: string[] }[];
  roles: ResumeRole[];
  projects: { name: string; when: string; bullets: string[] }[];
  education: string[];
}

export interface KissCv {
  name: string;
  headline: string;
  contact: string[];
  summary: string | null;
  keySkills: string[];
  highlights: string[];
  experience: string[];
  education: string[];
}

const LATEST_ROLE_BULLETS = 6;
const OLDER_ROLE_BULLETS = 4;
const MAX_PROJECTS = 3;
const KISS_HIGHLIGHTS = 4;
const KISS_SKILLS = 8;

/** Tags a niche implies even when the post doesn't spell them out. */
const NICHE_TAGS: Record<string, string[]> = {
  "BI & Reporting": ["power-bi", "dashboards", "reporting", "dax", "data-modeling"],
  "Data & Analytics": ["sql", "dashboards", "reporting", "data-quality", "excel"],
  "Data Engineering": ["sql", "tsql", "postgres", "data-modeling", "migration"],
  "Spreadsheets & Automation": ["google-sheets", "excel", "apps-script", "automation", "make"],
  "Software & Web Dev": ["nextjs", "react", "typescript", "javascript", "web-reports"],
  "Finance & Bookkeeping": ["finance", "excel", "reporting"],
  "Admin & VA": ["google-sheets", "excel", "data-cleaning", "automation"],
};

const WEB_TERMS = ["React", "Next.js", "JavaScript", "TypeScript", "HTML/CSS"];

/** Which of the bank's headlines / summaries a niche reads best under. */
function pickVariantFor(niche: string | null, skills: string[]): RegExp[] {
  const web = skills.some((s) => WEB_TERMS.includes(s));
  switch (niche) {
    case "BI & Reporting":
      return web ? [/web/i, /power bi/i] : [/power bi/i];
    case "Data & Analytics":
      return [/analyst/i];
    case "Data Engineering":
    case "Software & Web Dev":
      return [/full-stack|engineer/i];
    case "Spreadsheets & Automation":
    case "Admin & VA":
      return [/\bva\b|sheets/i];
    default:
      return [/power bi/i];
  }
}

function pickBy<T>(items: T[], key: (t: T) => string, patterns: RegExp[]): T | undefined {
  for (const p of patterns) {
    const hit = items.find((i) => p.test(key(i)));
    if (hit) return hit;
  }
  return items[0];
}

function jobTerms(input: TailorInput): Term[] {
  return input.skills.map((s) => TERM_BY_LABEL.get(s)).filter((t): t is Term => Boolean(t));
}

/** The tags the post asks for: a tool counts double, kinds of work and domains once, the niche's own tags once. */
function wantedTags(input: TailorInput): Map<string, number> {
  const wanted = new Map<string, number>();
  const add = (tag: string, w: number) => wanted.set(tag, Math.max(wanted.get(tag) ?? 0, w));
  for (const t of jobTerms(input)) for (const tag of t.tags) add(tag, t.kind === "tool" ? 2 : 1);
  for (const tag of NICHE_TAGS[input.niche ?? ""] ?? []) add(tag, 1);
  return wanted;
}

const relevance = (entry: BankEntry, wanted: Map<string, number>) =>
  entry.tags.reduce((sum, tag) => sum + (wanted.get(tag) ?? 0), 0);

/** Variants ranked by how many of the post's terms they use. */
function rankVariants(entry: BankEntry, terms: Term[]): string[] {
  const hits = (v: string) => terms.filter((t) => t.pattern.test(v.toLowerCase())).length;
  return entry.variants
    .map((v, i) => ({ v, i, h: hits(v) }))
    .sort((a, b) => b.h - a.h || a.i - b.i)
    .map((x) => x.v);
}

/** "Power BI Desktop & Service (publishing, …)" → "Power BI Desktop & Service". */
const shortSkill = (name: string) => name.replace(/\s*\(.*$/, "").trim();

function contactLines(bank: CareerBank): string[] {
  const p = bank.profile;
  return [p.email, p.phone, p.location, ...p.links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/, ""))].filter(Boolean);
}

function educationLines(bank: CareerBank): string[] {
  return bank.education.filter((e) => e.kind !== "training").map((e) => `${e.summary} · ${e.when}`);
}

interface Ranked {
  entry: BankEntry;
  score: number;
  order: number;
}

function rankEntries(bank: CareerBank, wanted: Map<string, number>): Ranked[] {
  return bank.entries
    .map((entry, order) => ({ entry, score: relevance(entry, wanted), order }))
    .filter((r) => r.entry.variants.length > 0);
}

const byRelevance = (a: Ranked, b: Ranked) => b.score - a.score || a.order - b.order;

export function tailorResume(input: TailorInput, bank: CareerBank): TailoredResume {
  const terms = jobTerms(input);
  const wanted = wantedTags(input);
  const ranked = rankEntries(bank, wanted);
  const patterns = pickVariantFor(input.niche, input.skills);

  const roles: ResumeRole[] = bank.roles.map((role, index) => {
    const own = ranked.filter((r) => r.entry.role === index).sort(byRelevance);
    const limit = index === 0 ? LATEST_ROLE_BULLETS : OLDER_ROLE_BULLETS;
    const relevant = own.filter((r) => r.score > 0);
    const chosen = (relevant.length >= 2 ? relevant : own.slice(0, Math.max(relevant.length, index === 0 ? 2 : 1))).slice(0, limit);

    let bullets = chosen.map((r) => rankVariants(r.entry, terms)[0]);
    // A role with a single entry (one client, one job) has written its
    // separate facts as separate variants; let it show two.
    if (own.length === 1) bullets = rankVariants(own[0].entry, terms).slice(0, 2);
    return { title: role.title, company: role.company, location: role.location, when: role.when, bullets };
  });

  const projects = ranked
    .filter((r) => r.entry.role === null && r.score > 0)
    .sort(byRelevance)
    .slice(0, MAX_PROJECTS)
    .map((r, i) => ({
      name: r.entry.name,
      when: r.entry.when === "—" ? "" : r.entry.when,
      bullets: rankVariants(r.entry, terms).slice(0, i === 0 ? 2 : 1),
    }));

  // Skills: the groups the post touches first, and inside each group the
  // skills it names first; Familiar skills only when the post asks for them.
  const groups = new Map<string, { name: string; hit: boolean; order: number }[]>();
  bank.skills.forEach((s, order) => {
    const lower = s.name.toLowerCase();
    const hit = terms.some((t) => t.pattern.test(lower) || t.tags.some((tag) => s.tags.includes(tag)));
    if (!hit && s.level === "Familiar") return;
    const list = groups.get(s.group) ?? [];
    list.push({ name: shortSkill(s.name), hit, order });
    groups.set(s.group, list);
  });
  const skills = [...groups.entries()]
    .map(([group, list]) => ({
      group,
      hits: list.filter((l) => l.hit).length,
      items: [...list].sort((a, b) => Number(b.hit) - Number(a.hit) || a.order - b.order).map((l) => l.name).slice(0, 6),
    }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 5)
    .map(({ group, items }) => ({ group, items }));

  return {
    name: bank.profile.name,
    headline: pickBy(bank.profile.headlines, (h) => h.useFor, patterns)?.headline ?? "",
    contact: contactLines(bank),
    summary: pickBy(bank.profile.summaries, (s) => s.heading, patterns)?.text ?? null,
    skills,
    roles,
    projects,
    education: educationLines(bank),
  };
}

export function tailorKissCv(input: TailorInput, bank: CareerBank): KissCv {
  const terms = jobTerms(input);
  const wanted = wantedTags(input);
  const profile = skillProfile(bank);
  const patterns = pickVariantFor(input.niche, input.skills);

  // Key skills: what the post asks for that the bank has, strongest first,
  // topped up with the bank's Advanced skills.
  const asked = terms
    .filter((t) => t.kind !== "domain")
    .map((t) => ({ label: t.label, w: termWeight(t, profile) }))
    .filter((t) => t.w > 0)
    .sort((a, b) => b.w - a.w)
    .map((t) => t.label);
  // Topped up with Advanced skills, those nearest the post's tags first.
  const strongest = bank.skills
    .filter((s) => s.level === "Advanced")
    .map((s, order) => ({ name: shortSkill(s.name), near: s.tags.reduce((n, t) => n + (wanted.get(t) ?? 0), 0), order }))
    .sort((a, b) => b.near - a.near || a.order - b.order)
    .map((s) => s.name);
  const keySkills = [...new Set([...asked, ...strongest])].slice(0, KISS_SKILLS);

  const highlights = rankEntries(bank, wanted)
    .filter((r) => r.score > 0)
    .sort(byRelevance)
    .slice(0, KISS_HIGHLIGHTS)
    .map((r) => rankVariants(r.entry, terms)[0]);

  return {
    name: bank.profile.name,
    headline: pickBy(bank.profile.headlines, (h) => h.useFor, patterns)?.headline ?? "",
    contact: contactLines(bank),
    summary: pickBy(bank.profile.summaries, (s) => s.heading, patterns)?.text ?? null,
    keySkills,
    highlights,
    experience: bank.roles.slice(0, 4).map((r) => `${r.title}, ${r.company} · ${r.when}`),
    education: educationLines(bank),
  };
}

// --- Plain text, for the Copy buttons --------------------------------------

export function kissCvText(cv: KissCv): string {
  return [
    cv.name.toUpperCase(),
    cv.headline,
    cv.contact.join(" · "),
    "",
    cv.summary ?? "",
    "",
    `Key skills: ${cv.keySkills.join(", ")}`,
    "",
    "Highlights",
    ...cv.highlights.map((h) => `• ${h}`),
    "",
    "Experience",
    ...cv.experience.map((e) => `• ${e}`),
    "",
    "Education",
    ...cv.education.map((e) => `• ${e}`),
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function resumeText(r: TailoredResume): string {
  const out = [r.name.toUpperCase(), r.headline, r.contact.join(" · ")];
  if (r.summary) out.push("", r.summary);
  out.push("", "SKILLS", ...r.skills.map((g) => `${g.group}: ${g.items.join(", ")}`));
  if (r.projects.length) {
    out.push("", "PROJECTS");
    for (const p of r.projects) out.push(`${p.name}${p.when ? ` · ${p.when}` : ""}`, ...p.bullets.map((b) => `• ${b}`));
  }
  out.push("", "WORK EXPERIENCE");
  for (const role of r.roles) {
    out.push("", `${role.title} — ${role.company}${role.location ? `, ${role.location}` : ""} · ${role.when}`);
    out.push(...role.bullets.map((b) => `• ${b}`));
  }
  out.push("", "EDUCATION", ...r.education.map((e) => `• ${e}`));
  return out.join("\n").trim();
}
