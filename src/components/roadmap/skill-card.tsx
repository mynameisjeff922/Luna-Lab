import { Clock, FileText, Link2 } from "lucide-react";
import type { Skill } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./difficulty-badge";
import { STATUS_META, StatusBadge } from "./status-badge";

/**
 * The core skill tile shown inside each category. Deliberately compact — the full
 * detail (notes, resources, dates, progress editing) lives in the detail drawer,
 * opened by clicking the card. Keeping the card light means a dense grid stays fast.
 */
export function SkillCard({ skill, onSelect }: { skill: Skill; onSelect: (id: string) => void }) {
  const meta = STATUS_META[skill.status];
  return (
    <button
      onClick={() => onSelect(skill.id)}
      className={cn(
        "group flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-4 text-left",
        "shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--series-1)] hover:shadow-[var(--shadow-card-hover)]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{skill.title}</h3>
        <StatusBadge status={skill.status} />
      </div>

      <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">{skill.description}</p>

      {/* Progress bar. */}
      <div>
        <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
          <span>Progress</span>
          <span className="tabular-nums" style={{ color: meta.color }}>
            {skill.progress}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--gridline)]">
          <div
            className="h-full rounded-full"
            style={{
              width: `${skill.progress}%`,
              background: meta.color,
              transition: "width 500ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <DifficultyBadge difficulty={skill.difficulty} showXp />
        <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--text-muted)]">
          <Clock size={12} />
          {skill.estimatedHours}h
        </span>
        {skill.resources.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Link2 size={12} />
            {skill.resources.length}
          </span>
        )}
        {skill.notes && <FileText size={12} className="text-[var(--text-muted)]" />}
      </div>
    </button>
  );
}
