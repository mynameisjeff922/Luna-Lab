/**
 * localStorage persistence for the Developer Roadmap.
 *
 * Follows the project pattern: load once in a useEffect behind a `loaded` flag,
 * validate before use, save in a second useEffect. This file centralizes the
 * (de)serialization + validation so the component stays declarative, and so a
 * future schema migration is a single place to change.
 *
 * Strategy: the seed shape (SEED_ROADMAP) is always the base. Stored values are
 * shallow-merged over it, so adding a new field to RoadmapState later won't break
 * an older saved blob — the new field simply falls back to its seed value.
 */

import { SEED_ROADMAP } from "./data";
import type { RoadmapState, Skill } from "./types";

export const STORAGE_KEY = "developer-roadmap";

/** Minimal runtime guard — enough to reject corrupt/garbage storage. */
function isSkillArray(value: unknown): value is Skill[] {
  return (
    Array.isArray(value) &&
    value.every((s) => {
      if (typeof s !== "object" || s === null) return false;
      const v = s as Record<string, unknown>;
      return typeof v.id === "string" && typeof v.title === "string" && typeof v.progress === "number";
    })
  );
}

/** Read + validate stored state, falling back to the seed for any missing part. */
export function loadRoadmap(): RoadmapState {
  if (typeof window === "undefined") return SEED_ROADMAP;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_ROADMAP;
    const parsed = JSON.parse(raw) as Partial<RoadmapState>;
    return {
      profile: { ...SEED_ROADMAP.profile, ...(parsed.profile ?? {}) },
      skills: isSkillArray(parsed.skills) ? parsed.skills : SEED_ROADMAP.skills,
      projects: Array.isArray(parsed.projects) ? parsed.projects : SEED_ROADMAP.projects,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : SEED_ROADMAP.achievements,
      sprint: parsed.sprint ?? SEED_ROADMAP.sprint,
    };
  } catch {
    // Corrupt storage — start from the seed.
    return SEED_ROADMAP;
  }
}

export function saveRoadmap(state: RoadmapState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota or serialization failure — non-fatal, the in-memory state still works.
  }
}
