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
  company?: string | null;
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

/**
 * The "short KISS CV": a few lines to paste into an application message —
 * who you are, where you've done this before, and an invitation to talk.
 */
export interface CoverNote {
  paragraphs: string[];
  signOff: string[];
}

const LATEST_ROLE_BULLETS = 6;
const OLDER_ROLE_BULLETS = 4;
const MAX_PROJECTS = 3;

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
export const shortSkill = (name: string) => name.replace(/\s*\(.*$/, "").trim();

export function contactLines(bank: CareerBank): string[] {
  const p = bank.profile;
  return [p.email, p.phone, p.location, ...p.links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/, ""))].filter(Boolean);
}

export const educationLine = (e: CareerBank["education"][number]) => `${e.summary} · ${e.when}`;

function educationLines(bank: CareerBank): string[] {
  return bank.education.filter((e) => e.kind !== "training").map(educationLine);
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

/** "Maintained and extended…" → "maintained and extended…", leaving "Power BI…" alone. */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const noStop = (s: string) => s.replace(/[.\s]+$/, "");
const article = (s: string) => (/^[AEIOU]/i.test(s) ? "an" : "a");

const ROLE_WORD =
  /\b(analyst|developer|engineer|specialist|assistant|manager|coordinator|consultant|administrator|architect|scientist|writer|lead|officer|associate|expert|va)\b/i;

/**
 * The role a title names: "Real Estate Analyst (US) – Full Time" → "Real
 * Estate Analyst", "DAVAO CITY - Business Analyst, Finance & QA" → "Business
 * Analyst, Finance & QA". Titles put the role first or after a place, so the
 * segment with a role word wins, else the longest.
 */
function cleanTitle(title: string): string {
  const parts = title
    .replace(/\([^)]*\)/g, "")
    .split(/\s[|–—-]\s/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return parts.find((p) => ROLE_WORD.test(p)) ?? parts.sort((a, b) => b.length - a.length)[0] ?? title.trim();
}

/** ["A", "B", "C"] → "A, B and C". */
const listOf = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** "Power BI Developer / BI Analyst" → "Power BI Developer". */
export const headlineRole = (headline: string) => headline.split(/\s+[—/]\s+/)[0].trim();

/** What goes into a KISS note; `writeNote` puts it into the template. */
export interface NoteParts {
  /** The role you introduce yourself as, e.g. "Power BI Developer". */
  role: string;
  /** Bank variants, in the order they're told; `role` is the entry's role index, null for a project. */
  moments: { role: number | null; text: string }[];
  /** Tools to call daily — only ever Advanced ones. */
  tools: string[];
  title: string;
  company?: string | null;
}

/**
 * The user's KISS template: "Hi," / who you are and where you've done this
 * before / the tools you use daily and the role you'd love to help with /
 * "Cheers". Shared by the per-post note and the resume builder, so both
 * always read the same.
 */
export function writeNote(parts: NoteParts, bank: CareerBank): CoverNote {
  const first = bank.profile.name.split(/\s+/)[0] || bank.profile.name;
  const role = parts.role.trim();

  const intro: string[] = [`I'm ${first}${role ? `, ${article(role)} ${role}` : ""}.`];
  parts.moments.forEach((m, i) => {
    const said = lowerFirst(noStop(m.text));
    if (i > 0) intro.push(`I also ${said}.`);
    else if (m.role !== null) {
      const company = bank.roles[m.role]?.company;
      intro.push(`I've done this before${company ? ` at ${company}` : ""}, where I ${said}.`);
    } else intro.push(`In a recent project, I ${said}.`);
  });

  const tools = parts.tools.slice(0, 3);
  const title = parts.title.trim() ? cleanTitle(parts.title) : "";
  const company = parts.company?.trim();
  const close = [
    `${tools.length ? `I've used ${listOf(tools)} daily in production, and I'd` : "I'd"} love to help with this ${title ? `${title} ` : ""}role${company ? ` at ${company}` : ""}.`,
    "I'd be happy to have a chat with you at your most convenient time.",
  ];

  return { paragraphs: ["Hi,", intro.join(" "), close.join(" ")], signOff: ["Cheers,", first] };
}

/** The parts the per-post note is written from: the most relevant work, then something from another role or a project. */
export function noteParts(input: TailorInput, bank: CareerBank): NoteParts {
  const terms = jobTerms(input);
  const wanted = wantedTags(input);
  const profile = skillProfile(bank);
  const patterns = pickVariantFor(input.niche, input.skills);

  const headline = pickBy(bank.profile.headlines, (h) => h.useFor, patterns)?.headline ?? "";

  const ranked = rankEntries(bank, wanted)
    .filter((r) => r.score > 0)
    .sort(byRelevance);
  const work = ranked.find((r) => r.entry.role !== null);
  const also = ranked.find((r) => r !== work && (r.entry.role === null || r.entry.role !== work?.entry.role)) ?? ranked.find((r) => r !== work);

  // Only Advanced skills are said to be daily — that is what the bank's levels mean.
  const daily = terms
    .filter((t) => t.kind === "tool" && termWeight(t, profile) >= 1)
    .map((t) => t.label)
    .slice(0, 3);

  return {
    role: headlineRole(headline),
    moments: [work, also]
      .filter((r): r is Ranked => Boolean(r))
      .map((r) => ({ role: r.entry.role, text: rankVariants(r.entry, terms)[0] })),
    tools: daily,
    title: input.title,
    company: input.company,
  };
}

export function tailorNote(input: TailorInput, bank: CareerBank): CoverNote {
  return writeNote(noteParts(input, bank), bank);
}

// --- Subject lines ----------------------------------------------------------

/** Past this a subject line is cut off in most inboxes. */
const SUBJECT_MAX = 78;

/** "8-page retail sales report …; stands in for … (PBIP planned)" → "8-page retail sales report …". */
const shortSummary = (s: string) =>
  s
    .split(";")[0]
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** "a, b, c" → ["a, b, c", "a, b", "a"]: the same fact, a clause shorter each time. */
function clauses(s: string): string[] {
  const parts = s.split(/,\s+/);
  return parts.map((_, i) => parts.slice(0, parts.length - i).join(", "));
}

/**
 * Three subject lines for the application message, each a different way in:
 *  - Clear: the role and the post's tools you're strongest in.
 *  - Proof: a number from your most relevant work — the bank index's own
 *    one-line summary of that entry, so nothing is invented.
 *  - Personal: your name and headline, addressed to the role.
 * Each takes its fullest version that fits in SUBJECT_MAX, trying a shorter
 * form of the title ("Power BI Report Writer & Developer" → "Power BI Report
 * Writer") and a clause less of detail before giving anything up entirely.
 */
export function tailorSubjects(input: TailorInput, bank: CareerBank): string[] {
  const terms = jobTerms(input);
  const wanted = wantedTags(input);
  const profile = skillProfile(bank);
  const patterns = pickVariantFor(input.niche, input.skills);

  const first = bank.profile.name.split(/\s+/)[0] || bank.profile.name;
  const headline = pickBy(bank.profile.headlines, (h) => h.useFor, patterns)?.headline ?? "";
  const role = headline.split(/\s+[—/]\s+/)[0].trim();
  // A long headline ("Google Sheets & Excel Automation Specialist") also gets
  // its last two words ("Automation Specialist") to fall back on.
  const words = role.split(/\s+/);
  const roles = role.length > 25 && words.length > 2 ? [role, words.slice(-2).join(" ")] : [role];
  const full = cleanTitle(input.title);
  // The part before a comma or "&" — but only if it still names a role:
  // "Power BI Report Writer & Developer" → "Power BI Report Writer" is fine,
  // "Excel & Google Sheets Specialist" → "Excel" is not.
  const short = full.split(/\s*(?:,|&|\band\b)\s*/)[0].trim();
  const titles = short && short !== full && ROLE_WORD.test(short) ? [full, short] : [full];
  const company = input.company?.trim();
  const fit = (options: string[]) => {
    const real = options.filter(Boolean);
    return real.find((o) => o.length <= SUBJECT_MAX) ?? real[real.length - 1];
  };

  const strongest = terms.filter((t) => t.kind === "tool" && termWeight(t, profile) >= 1).map((t) => t.label);
  /** Every role form against every title form, fullest first. */
  const each = (make: (r: string, t: string) => string) => roles.flatMap((r) => titles.map((t) => make(r, t)));
  const clear = fit([
    ...(strongest.length >= 2 ? each((r, t) => `Application: ${t} – ${r} (${strongest[0]}, ${strongest[1]})`) : []),
    ...(strongest.length ? each((r, t) => `Application: ${t} – ${r} (${strongest[0]})`) : []),
    ...each((r, t) => `Application: ${t} – ${r}`),
    ...titles.map((t) => `Application: ${t}`),
  ]);

  // The most relevant entry whose summary carries a number: work before projects.
  const ranked = rankEntries(bank, wanted)
    .filter((r) => r.score > 0)
    .sort((a, b) => Number(a.entry.role === null) - Number(b.entry.role === null) || byRelevance(a, b));
  const proofEntry = ranked.find((r) => /\d/.test(r.entry.summary)) ?? ranked[0];
  const proofs = proofEntry ? clauses(shortSummary(proofEntry.entry.summary)) : [];
  const proof = fit([
    // The whole title with less proof before a shorter title with more.
    ...titles.flatMap((t) => proofs.map((p) => `${t}: ${p}`)),
    ...proofs.flatMap((p) => roles.map((r) => `${r}: ${p}`)),
    ...each((r, t) => `${r} for your ${t} role`),
  ]);

  const personal = fit([
    ...(company ? each((r, t) => `${first}, ${r} – ready to help ${company} as ${article(t)} ${t}`) : []),
    ...each((r, t) => `${first}, ${r} – ready for your ${t} role`),
    ...each((r, t) => `${first} – ${r} for ${t}`),
    `${first} – ${short || full}`,
  ]);

  return [clear, proof, personal];
}

// --- Video introduction script ---------------------------------------------

/**
 * A 1–2 minute script to record as a video introduction: who you are, what
 * you did most recently, three moments of relevant work, the tools you use,
 * and an invitation to talk. Spoken, so it's written in first person and
 * short sentences, with a heading over each part to pace the recording.
 *
 * The facts are the bank's own Variants, like the note's; the joining words
 * are the only thing this adds. Only Advanced skills are called daily.
 */
export interface VideoScript {
  sections: { label: string; text: string }[];
  words: number;
  /** At SPEAKING_WPM, rounded to the nearest 5 seconds. */
  seconds: number;
}

/** A calm, clear speaking pace for a recorded intro. */
const SPEAKING_WPM = 140;
const MIN_WORDS = 150; // about a minute
const MAX_WORDS = 280; // about two

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Written shorthand said the way it's spoken: "&" → "and", "300+" → "300-plus", brackets → a pause. */
function spoken(text: string): string {
  return text
    .replace(/\s*\(([^)]*)\)/g, ", $1,")
    .replace(/,\s*([,.;])/g, "$1")
    .replace(/(\d)\+/g, "$1-plus")
    .replace(/(\d)%/g, "$1 percent")
    .replace(/\s&\s/g, " and ")
    .replace(/\s{2,}/g, " ");
}

/** A skill named mid-sentence: "Data modeling" → "data modeling", but "Power BI" stays. */
const skillInSentence = (label: string) => (/^(Data|Machine|Statistics|Graphic|Automation|Reporting|Dashboards)\b/.test(label) ? label.toLowerCase() : label);

/** "remote, US hours" → "I work remotely on US hours." */
function availabilityLine(availability: string | undefined): string | null {
  if (!availability) return null;
  const a = availability.toLowerCase();
  const remote = /\bremote\b/.test(a);
  const hours = availability.match(/\b([A-Z]{2,}) hours\b/)?.[0];
  if (remote && hours) return `I work remotely on ${hours}.`;
  if (remote) return "I work remotely.";
  return `I work ${availability}.`;
}

export function tailorScript(input: TailorInput, bank: CareerBank): VideoScript {
  const terms = jobTerms(input);
  const wanted = wantedTags(input);
  const profile = skillProfile(bank);
  const patterns = pickVariantFor(input.niche, input.skills);

  const first = bank.profile.name.split(/\s+/)[0] || bank.profile.name;
  const headline = pickBy(bank.profile.headlines, (h) => h.useFor, patterns)?.headline ?? "";
  const role = headline.split(/\s+[—/]\s+/)[0].trim();
  const latest = bank.roles[0];

  const intro = [
    `Hi, I'm ${first}${role ? `, ${article(role)} ${role}` : ""}${bank.profile.location ? ` based in ${bank.profile.location}` : ""}.`,
    availabilityLine(bank.profile.availability),
    latest ? `Most recently I was ${article(latest.title)} ${latest.title} at ${latest.company}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  // The most relevant work, spread across roles and projects where it can be.
  const ranked = rankEntries(bank, wanted)
    .filter((r) => r.score > 0)
    .sort(byRelevance);
  const picked: Ranked[] = [];
  for (const r of ranked) {
    if (picked.length >= 4) break;
    const sameRole = picked.filter((p) => p.entry.role !== null && p.entry.role === r.entry.role).length;
    if (sameRole < 2) picked.push(r);
  }

  // Told in order: the latest job first, older ones after, projects last.
  const inOrder = (moments: Ranked[]) =>
    [...moments].sort((a, b) => (a.entry.role ?? Infinity) - (b.entry.role ?? Infinity) || byRelevance(a, b));

  const moment = (r: Ranked, i: number, all: Ranked[]) => {
    const bullet = lowerFirst(noStop(rankVariants(r.entry, terms)[0]));
    if (r.entry.role === null) {
      const projectsBefore = all.slice(0, i).filter((p) => p.entry.role === null).length;
      return projectsBefore ? `In another, I ${bullet}.` : `On the project side, I ${bullet}.`;
    }
    const company = bank.roles[r.entry.role]?.company;
    const before = all.slice(0, i).some((p) => p.entry.role === r.entry.role);
    return before ? `I also ${bullet}.` : `At ${company}, I ${bullet}.`;
  };

  const daily = terms
    .filter((t) => t.kind === "tool" && termWeight(t, profile) >= 1)
    .map((t) => skillInSentence(t.label))
    .slice(0, 4);
  const comfortable = terms
    .filter((t) => t.kind === "tool" && termWeight(t, profile) >= 0.75 && termWeight(t, profile) < 1)
    .map((t) => skillInSentence(t.label))
    .slice(0, 3);
  const skills = [
    daily.length ? `The tools I use every day are ${listOf(daily)}.` : null,
    comfortable.length ? `I'm also comfortable with ${listOf(comfortable)}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const title = cleanTitle(input.title);
  const company = input.company?.trim();
  const close = [
    `That's the kind of work I'd love to bring to this ${title} role${company ? ` at ${company}` : ""}.`,
    "Thanks for watching, and I'd be happy to have a chat with you at your most convenient time.",
  ].join(" ");

  const build = (moments: Ranked[]) => {
    const sections = [
      { label: "Intro", text: intro },
      { label: "Relevant experience", text: inOrder(moments).map((r, i, all) => moment(r, i, all)).join(" ") },
      ...(skills ? [{ label: "Skills", text: skills }] : []),
      { label: "Close", text: close },
    ]
      .filter((s) => s.text)
      .map((s) => ({ ...s, text: spoken(s.text) }));
    return { sections, words: sections.reduce((n, s) => n + wordCount(s.text), 0) };
  };

  // Three moments to start; a fourth if it runs short, fewer if it runs long.
  let script = build(picked.slice(0, 3));
  if (script.words < MIN_WORDS && picked.length > 3) script = build(picked.slice(0, 4));
  for (let n = 2; script.words > MAX_WORDS && n >= 1; n--) script = build(picked.slice(0, n));

  const seconds = Math.round(((script.words / SPEAKING_WPM) * 60) / 5) * 5;
  return { ...script, seconds };
}

/** "1 min 20 s". */
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m} min${s ? ` ${s} s` : ""}` : `${s} s`;
}

export function scriptText(script: VideoScript): string {
  return script.sections.map((s) => `[${s.label}]\n${s.text}`).join("\n\n");
}

// --- Plain text, for the Copy buttons --------------------------------------

export function noteText(note: CoverNote): string {
  return [...note.paragraphs, note.signOff.join("\n")].join("\n\n");
}

export function resumeText(r: TailoredResume): string {
  const out = [r.name.toUpperCase(), r.headline, r.contact.join(" · ")].filter(Boolean);
  if (r.summary) out.push("", r.summary);
  if (r.skills.length) out.push("", "SKILLS", ...r.skills.map((g) => `${g.group}: ${g.items.join(", ")}`));
  if (r.projects.length) {
    out.push("", "PROJECTS");
    for (const p of r.projects) out.push(`${p.name}${p.when ? ` · ${p.when}` : ""}`, ...p.bullets.map((b) => `• ${b}`));
  }
  if (r.roles.length) out.push("", "WORK EXPERIENCE");
  for (const role of r.roles) {
    out.push("", `${role.title} — ${role.company}${role.location ? `, ${role.location}` : ""} · ${role.when}`);
    out.push(...role.bullets.map((b) => `• ${b}`));
  }
  if (r.education.length) out.push("", "EDUCATION", ...r.education.map((e) => `• ${e}`));
  return out.join("\n").trim();
}
