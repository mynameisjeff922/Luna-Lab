import { Route } from "lucide-react";
import type { Skill } from "@/lib/roadmap/types";
import { getNextSkill, getRoadmapSkills } from "@/lib/roadmap/stats";
import { SectionHeading } from "./section-heading";
import { TimelineNode } from "./timeline-node";

/**
 * The vertical "Software Development Journey" timeline. Renders the ordered
 * roadmap skills and marks the first incomplete one as "Next".
 */
export function RoadmapTimeline({
  skills,
  onSelect,
}: {
  skills: Skill[];
  onSelect: (id: string) => void;
}) {
  const roadmap = getRoadmapSkills(skills);
  const next = getNextSkill(skills);
  const doneCount = roadmap.filter((s) => s.status === "project-complete" || s.status === "mastered").length;

  return (
    <section>
      <SectionHeading
        id="timeline"
        icon={Route}
        title="Software Development Journey"
        subtitle="Your path from first tags to system design."
        right={
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)] shadow-sm ring-1 ring-[var(--border-hairline)]">
            {doneCount}/{roadmap.length} done
          </span>
        }
      />
      <ol className="mt-2">
        {roadmap.map((skill, i) => (
          <TimelineNode
            key={skill.id}
            skill={skill}
            isNext={next?.id === skill.id}
            isLast={i === roadmap.length - 1}
            onSelect={onSelect}
          />
        ))}
      </ol>
    </section>
  );
}
