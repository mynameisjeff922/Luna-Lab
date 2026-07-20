/**
 * Achievement rules — the "did I earn this?" logic.
 *
 * Why rules instead of a stored boolean: an `unlocked` flag saved in localStorage
 * can drift out of sync with reality (reset a skill, and the badge would wrongly
 * stay lit). Rules are evaluated from live state on every render, so a badge is
 * always true by construction — the same reason XP and rank are derived, not stored.
 *
 * `Achievement.unlocked` in the seed data is still respected as a fallback for any
 * badge that has no rule here (e.g. a purely manual milestone added later).
 *
 * To add a badge: add the entry in `data.ts`, then (optionally) a rule keyed by its
 * id below. Nothing else changes.
 */

import { isComplete } from "./stats";
import type { Achievement, RoadmapState } from "./types";

type AchievementRule = (state: RoadmapState) => boolean;

/** Look up a skill by id — rules stay readable. */
function skill(state: RoadmapState, id: string) {
  return state.skills.find((s) => s.id === id) ?? null;
}

/** Number of projects marked completed. */
function completedProjects(state: RoadmapState): number {
  return state.projects.filter((p) => p.status === "completed").length;
}

export const ACHIEVEMENT_RULES: Record<string, AchievementRule> = {
  "first-project": (s) => completedProjects(s) >= 1,
  "five-projects": (s) => completedProjects(s) >= 5,
  "frontend-done": (s) => {
    const frontend = s.skills.filter((x) => x.category === "frontend");
    return frontend.length > 0 && frontend.every((x) => isComplete(x.status));
  },
  "typescript-master": (s) => skill(s, "typescript")?.status === "mastered",
  // Started Git at all means at least one commit has happened.
  "first-commit": (s) => {
    const git = skill(s, "git-github");
    return git !== null && git.status !== "not-started";
  },
  "first-pr": (s) => {
    const pr = skill(s, "pull-requests");
    return pr !== null && pr.status !== "not-started" && pr.status !== "learning";
  },
  "first-deploy": (s) => {
    const dep = skill(s, "deployment");
    return dep !== null && isComplete(dep.status);
  },
  "month-streak": (s) => s.profile.streakDays >= 30,
};

/** An achievement plus its live unlocked state. */
export interface EvaluatedAchievement extends Achievement {
  unlocked: boolean;
}

/** Resolve every achievement against current state. Rule wins; else stored flag. */
export function evaluateAchievements(state: RoadmapState): EvaluatedAchievement[] {
  return state.achievements.map((a) => {
    const rule = ACHIEVEMENT_RULES[a.id];
    return { ...a, unlocked: rule ? rule(state) : a.unlocked };
  });
}

/** Convenience for the hero/summary: how many badges are earned. */
export function getUnlockedCount(state: RoadmapState): number {
  return evaluateAchievements(state).filter((a) => a.unlocked).length;
}
