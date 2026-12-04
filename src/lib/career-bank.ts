/**
 * The career bank (Resume/career-bank/*.md) as data, and the parser that
 * reads it.
 *
 * The bank itself never enters this repository (the repo is public; the bank
 * holds contact details and employment history). `scripts/import-career-bank.mjs`
 * reads the local files, runs `parseCareerBank`, and stores the result in the
 * `career-bank` app setting; the server reads it from there. Pure — no
 * imports — so that script can load this file under plain Node.
 *
 * The parser follows the bank's own formats (see its rules.md and index.md):
 *  - index.md: one table row per entry — | ID | When | Summary | Tags |
 *  - experience.md: `# Company — [Title —] Location` per role, an optional
 *    `**Resume title:**` line, a `**When:**`/`**Dates:**` line, then
 *    `### id — name` entries with a Tags line and Variants.
 *  - projects.md: `### id — name` entries in the same shape.
 *  - skills.md: tables of | Skill | Tag | Level | Evidence | under `##` groups.
 *  - profile.md: `- **Field:** value` contact lines, a headline table, and
 *    `**Heading**` + `> summary` pairs.
 * Only Variants become resume bullets — the bank's rule 1 is "never invent",
 * and a variant is wording already written from the entry's facts.
 */

export type SkillLevel = "Advanced" | "Working" | "Familiar";

export interface BankSkill {
  name: string;
  group: string;
  tags: string[];
  level: SkillLevel;
}

export interface BankEntry {
  id: string;
  name: string;
  /** Index of the role it belongs to in `roles`, or null for a project. */
  role: number | null;
  when: string;
  summary: string;
  tags: string[];
  variants: string[];
}

export interface BankRole {
  company: string;
  title: string;
  location: string;
  when: string;
}

export interface BankEducation {
  id: string;
  when: string;
  summary: string;
  kind: "education" | "certificate" | "training";
}

export interface BankProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  /** How you work, from the brackets after the location: "remote, US hours". Optional, since banks imported earlier lack it. */
  availability?: string;
  links: { label: string; url: string }[];
  headlines: { useFor: string; headline: string }[];
  summaries: { heading: string; text: string }[];
}

export interface CareerBank {
  importedAt: string;
  profile: BankProfile;
  roles: BankRole[];
  entries: BankEntry[];
  skills: BankSkill[];
  education: BankEducation[];
}

export interface CareerBankFiles {
  index: string;
  experience: string;
  projects: string;
  skills: string;
  profile: string;
}

const tagsIn = (text: string): string[] => [...text.matchAll(/#([a-z0-9-]+)/g)].map((m) => m[1]);
const strip = (s: string) => s.replace(/\*\*/g, "").replace(/`/g, "").trim();
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
const isTableRow = (line: string) => /^\|.*\|\s*$/.test(line.trim()) && !/^\|\s*-/.test(line.trim());

/** Rows of every table under a heading that matches `heading`, header rows skipped. */
function tableRows(markdown: string, heading: RegExp): string[][] {
  const rows: string[][] = [];
  let inSection = false;
  let sawHeader = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^#{1,3} /.test(line)) {
      inSection = heading.test(line);
      sawHeader = false;
      continue;
    }
    if (!inSection || !isTableRow(line)) continue;
    if (!sawHeader) {
      sawHeader = true;
      continue;
    }
    rows.push(cells(line));
  }
  return rows;
}

function parseLevel(text: string): SkillLevel {
  // "Familiar → Working" is on its way up: take where it has got to.
  const levels = [...text.matchAll(/Advanced|Working|Familiar/g)].map((m) => m[0] as SkillLevel);
  return levels[levels.length - 1] ?? "Familiar";
}

/** The `- **Variants:**` list under an entry, or the text after it on the same line. */
function readVariants(lines: string[]): string[] {
  const out: string[] = [];
  let inVariants = false;
  for (const line of lines) {
    const same = line.match(/^- \*\*Variants:\*\*\s*(.*)$/);
    if (same) {
      inVariants = true;
      if (same[1].trim()) out.push(same[1].trim());
      continue;
    }
    if (!inVariants) continue;
    const item = line.match(/^\s+- (.+)$/);
    if (item) out.push(item[1].trim());
    else if (line.trim() && !/^\s/.test(line)) inVariants = false;
  }
  // A variant in brackets is a wording note to the writer, not a bullet.
  return out.filter((v) => !v.startsWith("(")).map(strip);
}

function readEntries(markdown: string, withRoles: boolean) {
  const roles: BankRole[] = [];
  const entries: { id: string; name: string; role: number | null; tags: string[]; variants: string[] }[] = [];
  const lines = markdown.split(/\r?\n/);

  let role: BankRole | null = null;
  let roleIndex: number | null = null;
  let current: { id: string; name: string; role: number | null; lines: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const tagLine = current.lines.find((l) => /\*\*Tags:\*\*/.test(l)) ?? "";
    entries.push({
      id: current.id,
      name: current.name,
      role: current.role,
      tags: tagsIn(tagLine),
      variants: readVariants(current.lines),
    });
    current = null;
  };

  for (const line of lines) {
    const roleHead = withRoles ? line.match(/^# (?!Experience\b)(.+)$/) : null;
    if (roleHead) {
      flush();
      const parts = roleHead[1].split(/\s+—\s+/).map((p) => p.trim());
      role = { company: parts[0], title: parts.length >= 3 ? parts[1] : "", location: parts[parts.length - 1], when: "" };
      if (parts.length === 2) {
        // "# Upwork — Freelance Data Analyst (Remote)": the second part is the
        // title unless a **Resume title:** line says otherwise (see below).
        role.title = parts[1].replace(/\s*\(Remote\)\s*$/, "");
        role.location = /\(Remote\)/.test(parts[1]) ? "Remote" : "";
      }
      roles.push(role);
      roleIndex = roles.length - 1;
      continue;
    }
    const entryHead = line.match(/^### ([a-z0-9-]+)(?:\s+—\s+(.+))?\s*$/);
    if (entryHead) {
      flush();
      current = { id: entryHead[1], name: entryHead[2]?.trim() ?? "", role: withRoles ? roleIndex : null, lines: [] };
      continue;
    }
    if (current) {
      current.lines.push(line);
      continue;
    }
    if (role) {
      const resumeTitle = line.match(/^\*\*Resume title:\*\*\s*(.+)$/);
      if (resumeTitle) {
        // A two-part header was "Company — Location" after all.
        if (!role.location || role.location === "Remote") {
          const header = lines.find((l) => l.startsWith(`# ${role!.company}`)) ?? "";
          const parts = header.slice(2).split(/\s+—\s+/);
          if (parts.length === 2) role.location = parts[1].trim();
        }
        role.title = strip(resumeTitle[1]);
      }
      const title = line.match(/^\*\*Title:\*\*\s*([^(.]+)/);
      if (title && !role.title) role.title = strip(title[1]);
      const when = line.match(/^\*\*(?:When|Dates):\*\*\s*(.+)$/);
      if (when && !role.when) role.when = cleanWhen(when[1]);
    }
  }
  flush();
  return { roles, entries };
}

/** "Mar 2026 – Nov 2026 (contract ended Nov 2026). Titles: …" → "Mar 2026 – Nov 2026". */
function cleanWhen(text: string): string {
  return strip(text)
    .split(/\s[·(]|\.\s|,\s|\*\*/)[0]
    .trim();
}

function parseProfile(markdown: string): BankProfile {
  const field = (name: string) => {
    const m = markdown.match(new RegExp(`^- \\*\\*${name}:\\*\\*\\s*(.+)$`, "mi"));
    return m ? strip(m[1]) : "";
  };
  const links: { label: string; url: string }[] = [];
  for (const label of ["Portfolio (on resumes)", "LinkedIn", "GitHub"]) {
    const url = field(label.replace(/[()]/g, "\\$&")).match(/https?:\/\/\S+/)?.[0];
    if (url) links.push({ label: label.replace(/ \(.*\)/, ""), url });
  }

  const headlines = tableRows(markdown, /^## Headlines/).map(([useFor, headline]) => ({
    useFor: strip(useFor ?? ""),
    headline: strip(headline ?? ""),
  }));

  const summaries: { heading: string; text: string }[] = [];
  const lines = markdown.split(/\r?\n/);
  let inSummaries = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^## /.test(lines[i])) inSummaries = /^## Summaries/.test(lines[i]);
    if (!inSummaries) continue;
    const heading = lines[i].match(/^\*\*(.+)\*\*\s*$/);
    if (!heading) continue;
    const quote = lines.slice(i + 1).find((l) => l.startsWith(">"));
    if (quote) summaries.push({ heading: heading[1].trim(), text: strip(quote.replace(/^>\s*/, "")) });
  }

  return {
    name: field("Name"),
    email: field("Email"),
    phone: field("Phone"),
    location: field("Location").replace(/\s*\(.*\)\s*$/, ""),
    availability: field("Location").match(/\(([^)]*)\)\s*$/)?.[1]?.trim() ?? "",
    links,
    headlines,
    summaries,
  };
}

export function parseCareerBank(files: CareerBankFiles, importedAt = new Date().toISOString()): CareerBank {
  const indexRows = new Map<string, { when: string; summary: string; tags: string[] }>();
  for (const heading of [/^## Experience/, /^## Projects/]) {
    for (const [id, when, summary, tags] of tableRows(files.index, heading)) {
      if (id) indexRows.set(id, { when: when ?? "", summary: strip(summary ?? ""), tags: tagsIn(tags ?? "") });
    }
  }

  const experience = readEntries(files.experience, true);
  const projects = readEntries(files.projects, false);

  const entries: BankEntry[] = [...experience.entries, ...projects.entries].map((e) => {
    const row = indexRows.get(e.id);
    return {
      id: e.id,
      name: e.name || row?.summary || e.id,
      role: e.role,
      when: row?.when ?? "",
      summary: row?.summary ?? e.name,
      // The index is the bank's tag source of truth; the entry's own line backs it up.
      tags: row?.tags.length ? row.tags : e.tags,
      variants: e.variants,
    };
  });

  const skills: BankSkill[] = [];
  let group = "";
  let sawHeader = false;
  for (const line of files.skills.split(/\r?\n/)) {
    const h = line.match(/^## (.+)$/);
    if (h) {
      group = h[1].trim();
      sawHeader = false;
      continue;
    }
    if (!isTableRow(line)) continue;
    if (!sawHeader) {
      sawHeader = true;
      continue;
    }
    const [name, tag, level] = cells(line);
    if (!name || !level) continue;
    skills.push({ name: strip(name), group, tags: tagsIn(tag ?? ""), level: parseLevel(level) });
  }

  const education: BankEducation[] = tableRows(files.index, /^## Education/).map(([id, when, summary, tags]) => {
    const t = tagsIn(tags ?? "");
    return {
      id: id ?? "",
      when: when ?? "",
      summary: strip(summary ?? ""),
      kind: t.includes("education") ? "education" : t.includes("certificate") ? "certificate" : "training",
    };
  });

  return {
    importedAt,
    profile: parseProfile(files.profile),
    roles: experience.roles,
    entries,
    skills,
    education,
  };
}
