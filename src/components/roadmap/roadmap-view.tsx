"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Award, FolderGit2, LayoutGrid, RotateCcw, Route, Target } from "lucide-react";
import type { RoadmapState, Skill } from "@/lib/roadmap/types";
import { CATEGORY_ORDER } from "@/lib/roadmap/types";
import { SEED_ROADMAP } from "@/lib/roadmap/data";
import { loadRoadmap, saveRoadmap } from "@/lib/roadmap/storage";
import { evaluateAchievements } from "@/lib/roadmap/achievements";
import {
  getCompletedCount,
  getNextSkill,
  getOverallProgress,
  getProgressSummary,
  groupByCategory,
  isComplete,
} from "@/lib/roadmap/stats";
import { AchievementsGrid } from "./achievements-grid";
import { CategorySection } from "./category-section";
import { CurrentSprint } from "./current-sprint";
import { HeroSection } from "./hero-section";
import { ProjectsSection } from "./projects-section";
import { RoadmapTimeline } from "./roadmap-timeline";
import { SectionHeading } from "./section-heading";
import { SkillDetailDrawer } from "./skill-detail-drawer";

/** In-page section nav. Add an entry here when a new section ships. */
const SECTION_LINKS = [
  { href: "#sprint", label: "Sprint", icon: Target },
  { href: "#timeline", label: "Journey", icon: Route },
  { href: "#categories", label: "Skills", icon: LayoutGrid },
  { href: "#projects", label: "Projects", icon: FolderGit2 },
  { href: "#achievements", label: "Badges", icon: Award },
] as const;

/** Today's date as a local "yyyy-mm-dd" string (no UTC shift). */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * The single "smart" container for the whole module. It owns all state and is the
 * ONLY place that reads/writes localStorage — following the project's load-flag
 * pattern (hydrate in one effect, persist in another). Everything below it is
 * presentational and communicates via callbacks. Derived numbers (XP, rank,
 * progress) are memoized selectors, never stored.
 */
export function RoadmapView() {
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<RoadmapState>(SEED_ROADMAP);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Hydrate once.
  useEffect(() => {
    setState(loadRoadmap());
    setLoaded(true);
  }, []);

  // Persist on change (after initial load).
  useEffect(() => {
    if (loaded) saveRoadmap(state);
  }, [state, loaded]);

  // Derived read-model.
  const summary = useMemo(() => getProgressSummary(state), [state]);
  const overallProgress = useMemo(() => getOverallProgress(state.skills), [state.skills]);
  const completedCount = useMemo(() => getCompletedCount(state.skills), [state.skills]);
  const nextSkill = useMemo(() => getNextSkill(state.skills), [state.skills]);
  const grouped = useMemo(() => groupByCategory(state.skills), [state.skills]);
  const currentFocusSkill = useMemo(
    () => state.skills.find((s) => s.id === state.profile.currentFocus) ?? null,
    [state.skills, state.profile.currentFocus],
  );
  const selectedSkill = useMemo(
    () => state.skills.find((s) => s.id === selectedId) ?? null,
    [state.skills, selectedId],
  );
  // Badges are evaluated from live state, never read from the stored flag.
  const achievements = useMemo(() => evaluateAchievements(state), [state]);

  /** Patch a skill, auto-filling started/completed dates + progress from status. */
  const updateSkill = (id: string, patch: Partial<Skill>) => {
    setState((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => {
        if (s.id !== id) return s;
        const next: Skill = { ...s, ...patch };
        if (patch.status && patch.status !== s.status) {
          const today = todayIso();
          if (next.status !== "not-started" && !next.startedDate) next.startedDate = today;
          if (isComplete(next.status)) {
            if (!next.completedDate) next.completedDate = today;
            if (patch.progress === undefined) next.progress = 100;
          }
        }
        return next;
      }),
    }));
  };

  /** Check/uncheck a sprint task. */
  const toggleSprintTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      sprint: {
        ...prev.sprint,
        tasks: prev.sprint.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
      },
    }));
  };

  const resetAll = () => {
    if (window.confirm("Reset the roadmap to its starting data? This clears your saved progress.")) {
      setState(SEED_ROADMAP);
    }
  };

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-8 sm:px-8">
      {/* Header. */}
      <header className="mb-6">
        <Link
          href="/"
          className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={15} />
          Home
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Developer Roadmap</h1>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Track your journey from first tags to system design.
            </p>
          </div>
          <button
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>
      </header>

      {/* Sticky in-page section nav. */}
      <nav className="sticky top-3 z-20 mb-6 flex w-fit flex-wrap items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-white/80 p-1 shadow-sm backdrop-blur">
        {SECTION_LINKS.map(({ href, label, icon: Icon }) => (
          <a
            key={href}
            href={href}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)]"
          >
            <Icon size={13} /> {label}
          </a>
        ))}
      </nav>

      <div className="flex flex-col gap-10">
        {/* Hero. */}
        <HeroSection
          profile={state.profile}
          level={summary}
          xp={summary.xp}
          overallProgress={overallProgress}
          completedCount={completedCount}
          totalSkills={state.skills.length}
          currentFocusSkill={currentFocusSkill}
          nextSkill={nextSkill}
        />

        {/* Current sprint — the most actionable block, so it sits right under the hero. */}
        <CurrentSprint sprint={state.sprint} onToggleTask={toggleSprintTask} />

        {/* Timeline. */}
        <RoadmapTimeline skills={state.skills} onSelect={setSelectedId} />

        {/* Categories. */}
        <section>
          <SectionHeading
            id="categories"
            icon={LayoutGrid}
            title="Skills by Category"
            subtitle="Every skill, grouped. Click a card for details, notes, and resources."
          />
          <div className="flex flex-col gap-3">
            {CATEGORY_ORDER.map((cat) => (
              <CategorySection
                key={cat}
                category={cat}
                skills={grouped.get(cat) ?? []}
                onSelectSkill={setSelectedId}
              />
            ))}
          </div>
        </section>

        {/* Projects. */}
        <ProjectsSection projects={state.projects} skills={state.skills} />

        {/* Achievements. */}
        <AchievementsGrid achievements={achievements} />
      </div>

      {/* Detail drawer (mounts only when a skill is selected). */}
      <SkillDetailDrawer
        skill={selectedSkill}
        allSkills={state.skills}
        projects={state.projects}
        onClose={() => setSelectedId(null)}
        onUpdate={updateSkill}
      />
    </div>
  );
}
