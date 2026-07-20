import { Target } from "lucide-react";
import type { Sprint } from "@/lib/roadmap/types";
import { ProgressRing } from "./progress-ring";
import { SectionHeading } from "./section-heading";
import { SprintTaskRow } from "./sprint-task-row";

/**
 * "What am I actively working on?" — the most actionable block on the page, so it
 * sits directly under the hero. Presentational: task toggles bubble up to the
 * container, which owns state and persistence.
 */
export function CurrentSprint({
  sprint,
  onToggleTask,
}: {
  sprint: Sprint;
  onToggleTask: (id: string) => void;
}) {
  const done = sprint.tasks.filter((t) => t.done).length;
  const total = sprint.tasks.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const allDone = total > 0 && done === total;

  return (
    <section>
      <SectionHeading
        id="sprint"
        icon={Target}
        title="Current Sprint"
        subtitle={sprint.focus}
        right={
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)] shadow-sm ring-1 ring-[var(--border-hairline)]">
            {done}/{total} done
          </span>
        }
      />

      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-4 border-b border-[var(--border-hairline)] pb-4">
          <ProgressRing value={pct} size={52} stroke={5} color="var(--series-2)" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{sprint.title}</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {allDone ? "Sprint complete — pick your next focus." : `${total - done} task${total - done === 1 ? "" : "s"} left to finish this sprint.`}
            </p>
          </div>
        </div>

        <ul className="mt-2 flex flex-col">
          {sprint.tasks.map((task) => (
            <SprintTaskRow key={task.id} task={task} onToggle={onToggleTask} />
          ))}
        </ul>
      </div>
    </section>
  );
}
