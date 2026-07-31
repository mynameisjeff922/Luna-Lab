import { Flame } from "lucide-react";
import type { Skill } from "@/lib/roadmap/types";
import { SectionHeading } from "./section-heading";
import { SkillCard } from "./skill-card";

/**
 * "What am I actively working on?" — derived live from skill status, so it can
 * never go stale. Presentational: selection bubbles up to the container, which
 * already owns the skill-detail drawer.
 */
export function CurrentlyLearning({
  skills,
  onSelectSkill,
}: {
  skills: Skill[];
  onSelectSkill: (id: string) => void;
}) {
  return (
    <section>
      <SectionHeading
        id="sprint"
        icon={Flame}
        title="Currently Learning"
        subtitle="Whatever's marked learning or practicing right now — no separate list to keep in sync."
      />

      {skills.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 text-sm text-[var(--text-secondary)] shadow-[var(--shadow-card)]">
          Nothing marked as in progress. Open a skill card below and set its status to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {skills.map((skill) => (
            <SkillCard key={skill.id} skill={skill} onSelect={onSelectSkill} />
          ))}
        </div>
      )}
    </section>
  );
}