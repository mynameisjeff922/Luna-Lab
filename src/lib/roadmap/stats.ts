/**
 * Derived selectors over RoadmapState — the "read model" for the UI.
 *
 * Mirrors the pure-function style of `src/lib/finance.ts`: components pass state
 * in, get numbers out, and memoize the call. No React, no storage, no mutation.
 */

import type { CategoryId, RoadmapState, Skill, SkillStatus } from "./types";
import { getLevelInfo, totalEarnedXp } from "./xp";

/** A completed skill is one that reached a project or mastery. */
export function isComplete(status: SkillStatus): boolean {
  return status === "project-complete" || status === "mastered";
}

/** Whole-module XP + rank + level snapshot for the hero card. */
export function getProgressSummary(state: RoadmapState) {
  const xp = totalEarnedXp(state.skills);
  return { xp, ...getLevelInfo(xp) };
}

/** Average completion across all skills, 0–100. Answers "how far along am I?". */
export function getOverallProgress(skills: Skill[]): number {
  if (skills.length === 0) return 0;
  const sum = skills.reduce((acc, s) => acc + s.progress, 0);
  return Math.round(sum / skills.length);
}

/** Count of skills in each status. Powers the hero pills + section counts. */
export function getStatusCounts(skills: Skill[]): Record<SkillStatus, number> {
  const counts: Record<SkillStatus, number> = {
    "not-started": 0,
    learning: 0,
    practicing: 0,
    "project-complete": 0,
    mastered: 0,
  };
  for (const s of skills) counts[s.status]++;
  return counts;
}

export function getCompletedCount(skills: Skill[]): number {
  return skills.filter((s) => isComplete(s.status)).length;
}

/**
 * The next skill to learn: the earliest roadmap node that isn't complete.
 * Drives the "What should I learn next?" highlight on the timeline + hero.
 */
export function getNextSkill(skills: Skill[]): Skill | null {
  const onRoadmap = skills
    .filter((s) => s.roadmapOrder !== null && !isComplete(s.status))
    .sort((a, b) => (a.roadmapOrder ?? 0) - (b.roadmapOrder ?? 0));
  return onRoadmap[0] ?? null;
}

/** Skills currently in flight (learning/practicing). Answers "what am I learning?". */
export function getInProgressSkills(skills: Skill[]): Skill[] {
  return skills.filter((s) => s.status === "learning" || s.status === "practicing");
}

/** Skills that make up the vertical timeline, in order. */
export function getRoadmapSkills(skills: Skill[]): Skill[] {
  return skills
    .filter((s) => s.roadmapOrder !== null)
    .sort((a, b) => (a.roadmapOrder ?? 0) - (b.roadmapOrder ?? 0));
}

/** Group skills by category, preserving each group's internal ordering. */
export function groupByCategory(skills: Skill[]): Map<CategoryId, Skill[]> {
  const map = new Map<CategoryId, Skill[]>();
  for (const s of skills) {
    const list = map.get(s.category) ?? [];
    list.push(s);
    map.set(s.category, list);
  }
  return map;
}
