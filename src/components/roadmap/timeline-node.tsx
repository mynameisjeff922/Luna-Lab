import { Check, Clock } from "lucide-react";
import type { Skill } from "@/lib/roadmap/types";
import { isComplete } from "@/lib/roadmap/stats";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./difficulty-badge";
import { STATUS_META } from "./status-badge";

/**
 * One node on the vertical roadmap timeline: a status marker, the connecting
 * line, and a compact label row. The "next" node (first incomplete one) gets a
 * pulsing ring to answer "what should I learn next?" at a glance.
 */
export function TimelineNode({
  skill,
  isNext,
  isLast,
  onSelect,
}: {
  skill: Skill;
  isNext: boolean;
  isLast: boolean;
  onSelect: (id: string) => void;
}) {
  const done = isComplete(skill.status);
  const inProgress = skill.status === "learning" || skill.status === "practicing";
  const meta = STATUS_META[skill.status];

  return (
    <li className="relative flex gap-4 pb-2">
      {/* Marker + connector column. */}
      <div className="relative flex flex-col items-center">
        <span
          className={cn(
            "z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-[var(--surface-page)] transition-transform",
            isNext && "animate-pulse",
          )}
          style={{
            background: done ? meta.color : inProgress ? meta.color : "var(--surface-card)",
            border: done || inProgress ? "none" : `2px solid ${meta.color}`,
            boxShadow: isNext ? `0 0 0 4px color-mix(in srgb, ${meta.color} 25%, transparent)` : undefined,
          }}
        >
          {done ? (
            <Check size={16} className="text-white" strokeWidth={3} />
          ) : inProgress ? (
            <Clock size={15} className="text-white" />
          ) : (
            <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
          )}
        </span>
        {!isLast && <span className="w-0.5 flex-1 bg-[var(--border-hairline-strong)]" />}
      </div>

      {/* Label card. */}
      <button
        onClick={() => onSelect(skill.id)}
        className={cn(
          "mb-1 flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-4 py-2.5 text-left transition-all",
          "hover:border-[var(--series-1)] hover:shadow-[var(--shadow-card)]",
          isNext ? "border-[var(--series-1)] bg-white shadow-[var(--shadow-card)]" : "border-transparent bg-white/60",
        )}
      >
        <span
          className={cn(
            "text-sm font-semibold",
            done ? "text-[var(--text-primary)]" : "text-[var(--text-primary)]",
          )}
        >
          {skill.title}
        </span>
        {isNext && (
          <span className="rounded-full bg-[var(--series-1)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            Next
          </span>
        )}
        <span className="text-xs font-medium" style={{ color: meta.color }}>
          {meta.label}
        </span>
        <DifficultyBadge difficulty={skill.difficulty} className="ml-auto" />
        <span className="text-xs tabular-nums text-[var(--text-muted)]">~{skill.estimatedHours}h</span>
      </button>
    </li>
  );
}
