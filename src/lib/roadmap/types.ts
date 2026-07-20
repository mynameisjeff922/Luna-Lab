/**
 * Developer Roadmap — domain types.
 *
 * This file is the single source of truth for the module's data shape. Everything
 * downstream (seed data, selectors, storage, components) imports from here so a
 * schema change is caught by the compiler everywhere at once.
 *
 * Design notes:
 * - Dates are stored as "yyyy-mm-dd" strings and always parsed as LOCAL dates
 *   (never `new Date(string)`), per the project date rule.
 * - XP, rank, level and overall-progress are NEVER stored. They are derived from
 *   `skills` by the pure selectors in `stats.ts` / `xp.ts`, so the numbers can
 *   never drift out of sync with the underlying skills.
 * - `Project`, `Achievement` and `Sprint` are defined now (Phase 1) even though
 *   their UI ships in Phase 2, so the persisted `RoadmapState` blob is stable and
 *   Phase 2 is a drop-in.
 */

export type CategoryId =
  | "frontend"
  | "backend"
  | "database"
  | "version-control"
  | "deployment"
  | "architecture"
  | "devops"
  | "testing"
  | "soft-skills"
  | "ai-assisted";

export type Difficulty = "easy" | "medium" | "hard" | "expert";

/** The five learning statuses, in ascending order of mastery. */
export type SkillStatus =
  | "not-started"
  | "learning"
  | "practicing"
  | "project-complete"
  | "mastered";

export type ResourceType = "youtube" | "docs" | "course" | "article" | "note";

export interface Resource {
  id: string;
  label: string;
  url: string;
  type: ResourceType;
}

export interface Skill {
  /** Stable slug, e.g. "typescript". Used for prerequisites + project links. */
  id: string;
  title: string;
  description: string;
  category: CategoryId;
  difficulty: Difficulty;
  status: SkillStatus;
  /** 0–100. Independent of status so a "practicing" skill can be 70% done. */
  progress: number;
  estimatedHours: number;
  /** Skill ids that should ideally be done first. */
  prerequisites: string[];
  /** "yyyy-mm-dd" (local) or null. */
  startedDate: string | null;
  completedDate: string | null;
  notes: string;
  resources: Resource[];
  /** Project ids this skill is demonstrated in. */
  exampleProjects: string[];
  /**
   * Position in the vertical roadmap timeline (ascending). `null` means the skill
   * lives only inside its category section and not on the main journey line.
   */
  roadmapOrder: number | null;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  status: "planned" | "in-progress" | "completed";
  /** Skill ids, rendered as chips. */
  skillsUsed: string[];
  url: string | null;
  completedDate: string | null;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  /** lucide-react icon name key (resolved in the badge component). */
  icon: string;
  unlocked: boolean;
  unlockedDate: string | null;
}

export interface SprintTask {
  id: string;
  label: string;
  done: boolean;
}

export interface Sprint {
  id: string;
  title: string;
  focus: string;
  tasks: SprintTask[];
}

export interface DeveloperProfile {
  name: string;
  /** Skill id or free text describing the current focus. */
  currentFocus: string;
  streakDays: number;
}

/** The single object persisted to localStorage under the `developer-roadmap` key. */
export interface RoadmapState {
  profile: DeveloperProfile;
  skills: Skill[];
  projects: Project[];
  achievements: Achievement[];
  sprint: Sprint;
}

/** Human-readable label + accent for each category. Colors reuse globals.css vars. */
export const CATEGORY_META: Record<CategoryId, { label: string; accent: string }> = {
  frontend: { label: "Frontend", accent: "var(--series-1)" },
  backend: { label: "Backend", accent: "var(--series-5)" },
  database: { label: "Database", accent: "var(--series-2)" },
  "version-control": { label: "Version Control", accent: "var(--series-3)" },
  deployment: { label: "Deployment", accent: "var(--series-8)" },
  architecture: { label: "Architecture", accent: "var(--series-6)" },
  devops: { label: "DevOps", accent: "var(--series-4)" },
  testing: { label: "Testing", accent: "var(--series-7)" },
  "soft-skills": { label: "Soft Skills", accent: "var(--text-secondary)" },
  "ai-assisted": { label: "AI-Assisted Development", accent: "var(--series-5)" },
};

/** Display order for category sections on the page. */
export const CATEGORY_ORDER: CategoryId[] = [
  "frontend",
  "version-control",
  "backend",
  "database",
  "deployment",
  "devops",
  "testing",
  "architecture",
  "ai-assisted",
  "soft-skills",
];
