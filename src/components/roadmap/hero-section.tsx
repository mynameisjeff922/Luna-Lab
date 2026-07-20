import { Flame, Sparkles, Target, TrendingUp, Trophy } from "lucide-react";
import type { DeveloperProfile, Skill } from "@/lib/roadmap/types";
import type { LevelInfo } from "@/lib/roadmap/xp";
import { LevelProgressBar } from "./level-progress-bar";
import { MotivationalQuote } from "./motivational-quote";
import { StatPill } from "./stat-pill";

/**
 * The top hero. Answers "how far am I, what am I on, and why keep going" at a
 * glance. Purely presentational — all numbers are computed by the container and
 * passed in as props.
 */
export function HeroSection({
  profile,
  level,
  xp,
  overallProgress,
  completedCount,
  totalSkills,
  currentFocusSkill,
  nextSkill,
}: {
  profile: DeveloperProfile;
  level: LevelInfo;
  xp: number;
  overallProgress: number;
  completedCount: number;
  totalSkills: number;
  currentFocusSkill: Skill | null;
  nextSkill: Skill | null;
}) {
  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      {/* Level / rank card — the dark hero, echoing the finance dashboard's gradient. */}
      <div
        className="relative overflow-hidden rounded-2xl p-6 text-white shadow-[var(--shadow-card)] lg:col-span-3"
        style={{ background: "var(--hero-card-gradient)" }}
      >
        {/* soft decorative glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/90">
              <Trophy size={13} />
              Level {level.level}
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">{level.rank} Developer</h1>
            <p className="mt-1 text-sm text-white/70">
              {profile.name} · {completedCount} of {totalSkills} skills complete
            </p>
          </div>
          <div className="text-right">
            <p className="text-4xl font-bold tabular-nums leading-none">{overallProgress}%</p>
            <p className="mt-1 text-[11px] uppercase tracking-wide text-white/60">Overall progress</p>
          </div>
        </div>

        <div className="relative mt-6">
          <LevelProgressBar level={level} xp={xp} />
        </div>

        <div className="relative mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2 text-sm">
            <Target size={15} className="text-[#7cc0ff]" />
            <span className="text-white/60">Focus:</span>
            <span className="font-semibold text-white">{currentFocusSkill?.title ?? "—"}</span>
          </div>
          {nextSkill && (
            <div className="flex items-center gap-2 text-sm">
              <Sparkles size={15} className="text-[#7cc0ff]" />
              <span className="text-white/60">Up next:</span>
              <span className="font-semibold text-white">{nextSkill.title}</span>
            </div>
          )}
        </div>

        <div className="relative mt-5 border-t border-white/10 pt-4">
          <MotivationalQuote />
        </div>
      </div>

      {/* Metric pills. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-2">
        <StatPill icon={Sparkles} label="Total XP" value={xp.toLocaleString()} hint={`Level ${level.level} · ${level.rank}`} />
        <StatPill icon={TrendingUp} label="Overall" value={`${overallProgress}%`} hint="Across all skills" />
        <StatPill icon={Trophy} label="Skills Done" value={`${completedCount}/${totalSkills}`} hint="Project-complete or mastered" />
        <StatPill
          icon={Flame}
          label="Streak"
          value={`${profile.streakDays}d`}
          hint={profile.streakDays > 0 ? "Keep it going" : "Start today"}
        />
      </div>
    </section>
  );
}
