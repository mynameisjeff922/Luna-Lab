import { Award } from "lucide-react";
import type { EvaluatedAchievement } from "@/lib/roadmap/achievements";
import { AchievementBadge } from "./achievement-badge";
import { SectionHeading } from "./section-heading";

/**
 * The badge wall. Unlocked badges sort first so progress is the first thing you
 * see; locked ones follow as visible goals rather than being hidden away.
 */
export function AchievementsGrid({ achievements }: { achievements: EvaluatedAchievement[] }) {
  const sorted = [...achievements].sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <section>
      <SectionHeading
        id="achievements"
        icon={Award}
        title="Achievements"
        subtitle="Milestones unlocked automatically as your skills and projects progress."
        right={
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)] shadow-sm ring-1 ring-[var(--border-hairline)]">
            {unlockedCount}/{achievements.length} unlocked
          </span>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {sorted.map((a) => (
          <AchievementBadge key={a.id} achievement={a} />
        ))}
      </div>
    </section>
  );
}
