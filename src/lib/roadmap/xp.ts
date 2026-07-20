/**
 * XP, developer ranks, and level math — all pure functions over the skill list.
 *
 * Nothing here is stored; the hero card recomputes it from `skills` on every render
 * (memoized). This guarantees the XP number and the checked-off skills can never
 * disagree.
 */

import type { Difficulty, Skill, SkillStatus } from "./types";

/** XP awarded for a fully completed skill, by difficulty. */
export const XP_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 50,
  medium: 100,
  hard: 250,
  expert: 500,
};

/**
 * Fraction of a skill's XP that has been "banked" at each status. In-progress
 * statuses grant partial XP so the bar moves as you learn, not only at the finish.
 */
const XP_FRACTION_BY_STATUS: Record<SkillStatus, number> = {
  "not-started": 0,
  learning: 0.25,
  practicing: 0.5,
  "project-complete": 1,
  mastered: 1,
};

/** Ascending rank ladder. `minXp` is the XP required to hold the rank. */
export const RANKS = [
  { name: "Beginner", minXp: 0 },
  { name: "Junior", minXp: 300 },
  { name: "Intermediate", minXp: 900 },
  { name: "Advanced", minXp: 2000 },
  { name: "Senior", minXp: 3500 },
  { name: "Architect", minXp: 6000 },
] as const;

export type RankName = (typeof RANKS)[number]["name"];

/** Full XP value of a skill if completed (used for "potential XP" hints). */
export function maxXp(skill: Pick<Skill, "difficulty">): number {
  return XP_BY_DIFFICULTY[skill.difficulty];
}

/** XP currently banked for a single skill, based on its status. */
export function earnedXp(skill: Pick<Skill, "difficulty" | "status">): number {
  return Math.round(XP_BY_DIFFICULTY[skill.difficulty] * XP_FRACTION_BY_STATUS[skill.status]);
}

/** Total XP across every skill. */
export function totalEarnedXp(skills: Skill[]): number {
  return skills.reduce((sum, s) => sum + earnedXp(s), 0);
}

export interface LevelInfo {
  /** Numeric level = rank index + 1 (Beginner = level 1). */
  level: number;
  rank: RankName;
  /** XP floor of the current rank. */
  currentRankXp: number;
  /** XP floor of the next rank, or null at the top rank. */
  nextRankXp: number | null;
  /** 0–100 progress toward the next rank (100 at max rank). */
  progressToNext: number;
  /** XP remaining to reach the next rank (0 at max rank). */
  xpToNext: number;
}

/** Resolve total XP into a rank, level, and progress toward the next rank. */
export function getLevelInfo(xp: number): LevelInfo {
  // Highest rank whose threshold we've met.
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].minXp) index = i;
  }

  const current = RANKS[index];
  const next = RANKS[index + 1] ?? null;

  if (!next) {
    return {
      level: index + 1,
      rank: current.name,
      currentRankXp: current.minXp,
      nextRankXp: null,
      progressToNext: 100,
      xpToNext: 0,
    };
  }

  const span = next.minXp - current.minXp;
  const into = xp - current.minXp;
  return {
    level: index + 1,
    rank: current.name,
    currentRankXp: current.minXp,
    nextRankXp: next.minXp,
    progressToNext: Math.round((into / span) * 100),
    xpToNext: next.minXp - xp,
  };
}
