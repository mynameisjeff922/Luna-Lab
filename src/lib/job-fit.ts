import { TERM_BY_LABEL, type Term } from "@/lib/job-terms";
import type { CareerBank, SkillLevel } from "@/lib/career-bank";

/**
 * How well a post fits the career bank, 0–100.
 *
 * Built only from what's stored on the post — its skills and niche — so it
 * can be worked out for a thousand posts on every page load, and a re-imported
 * career bank changes every score at once with nothing to re-run.
 *
 *  - Coverage: of the tools and kinds of work the post names, how much the
 *    bank has, weighted by level (Advanced 1, Working 0.75, Familiar 0.4).
 *  - Niche: the role family the title falls in. The four this bank is aimed
 *    at count fully, two neighbouring ones by half.
 *  - Domain: a healthcare or real-estate post the bank has worked in nudges
 *    the score up a little; it's context, not a requirement.
 * Site tags the term list doesn't know are left out entirely, so an
 * unfamiliar label can't drag a score down.
 */

export const PRIMARY_NICHES = ["BI & Reporting", "Data & Analytics", "Data Engineering", "Spreadsheets & Automation"];
export const SECONDARY_NICHES = ["Software & Web Dev", "Finance & Bookkeeping"];

/** The "For you" view shows posts at or above this. */
export const FIT_THRESHOLD = 60;

const LEVEL_WEIGHT: Record<SkillLevel, number> = { Advanced: 1, Working: 0.75, Familiar: 0.4 };
/** A tag the bank's entries carry but skills.md doesn't rate. */
const EVIDENCE_ONLY = 0.6;
const COVERAGE_PRIOR = 0.5;
const PRIOR_WEIGHT = 2;
const DOMAIN_BONUS = 4;
const MAX_DOMAIN_BONUS = 8;

export interface SkillProfile {
  tagLevel: Map<string, number>;
  skillNames: { name: string; weight: number }[];
}

export function skillProfile(bank: CareerBank): SkillProfile {
  const tagLevel = new Map<string, number>();
  for (const s of bank.skills) {
    const w = LEVEL_WEIGHT[s.level];
    for (const tag of s.tags) tagLevel.set(tag, Math.max(tagLevel.get(tag) ?? 0, w));
  }
  for (const e of bank.entries) {
    for (const tag of e.tags) if (!tagLevel.has(tag)) tagLevel.set(tag, EVIDENCE_ONLY);
  }
  return {
    tagLevel,
    skillNames: bank.skills.map((s) => ({ name: s.name.toLowerCase(), weight: LEVEL_WEIGHT[s.level] })),
  };
}

/** How strongly the bank backs a term: its tags' levels, or a skill whose name it matches. */
export function termWeight(term: Term, profile: SkillProfile): number {
  let w = 0;
  for (const tag of term.tags) w = Math.max(w, profile.tagLevel.get(tag) ?? 0);
  for (const s of profile.skillNames) if (term.pattern.test(s.name)) w = Math.max(w, s.weight);
  return w;
}

export interface Fit {
  score: number;
  /** Terms the post names that the bank has, strongest first. */
  matched: string[];
  /** Terms the post names that the bank has nothing for. */
  missing: string[];
}

export function nicheWeight(niche: string | null): number {
  if (!niche) return 0;
  if (PRIMARY_NICHES.includes(niche)) return 1;
  if (SECONDARY_NICHES.includes(niche)) return 0.5;
  return 0;
}

export function scoreFit(job: { skills: string[]; niche: string | null }, profile: SkillProfile): Fit {
  const matched: { label: string; w: number }[] = [];
  const missing: string[] = [];
  let have = 0;
  let counted = 0;
  let bonus = 0;

  for (const label of job.skills) {
    const term = TERM_BY_LABEL.get(label);
    if (!term) continue;
    const w = termWeight(term, profile);
    if (term.kind === "domain") {
      if (w > 0) {
        bonus += DOMAIN_BONUS;
        matched.push({ label, w });
      }
      continue;
    }
    counted++;
    have += w;
    if (w > 0) matched.push({ label, w });
    else missing.push(label);
  }

  const niche = nicheWeight(job.niche);
  // Coverage is pulled towards a coin toss when the post names only a term or
  // two, so "Reporting" alone can't make a perfect match: one matching term
  // reads as 0.67, five as 0.86, twenty as nearly what it says.
  const coverage = (have + COVERAGE_PRIOR * PRIOR_WEIGHT) / (counted + PRIOR_WEIGHT);
  const raw =
    counted === 0
      ? niche * 70 // nothing recognisable in the text: the title is all there is to go on
      : 100 * (0.35 * niche + 0.65 * coverage);
  const score = Math.max(0, Math.min(100, Math.round(raw + Math.min(bonus, MAX_DOMAIN_BONUS))));

  matched.sort((a, b) => b.w - a.w);
  return { score, matched: matched.map((m) => m.label), missing };
}

export function fitLabel(score: number): "Strong" | "Good" | "Fair" | "Low" {
  if (score >= 75) return "Strong";
  if (score >= FIT_THRESHOLD) return "Good";
  if (score >= 40) return "Fair";
  return "Low";
}
