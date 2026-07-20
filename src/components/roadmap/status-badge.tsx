import type { SkillStatus } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";

/**
 * Single source of truth for status → label + color. Every place that shows a
 * status (skill cards, timeline nodes, detail drawer) reads from here, so the
 * five status colors can never drift apart across the module.
 *
 * Colors reuse the globals.css chart/series variables to stay on-brand.
 */
export const STATUS_META: Record<SkillStatus, { label: string; color: string; dot: string }> = {
  "not-started": { label: "Not Started", color: "var(--text-muted)", dot: "var(--text-muted)" },
  learning: { label: "Learning", color: "var(--series-3)", dot: "var(--series-3)" },
  practicing: { label: "Practicing", color: "var(--series-1)", dot: "var(--series-1)" },
  "project-complete": { label: "Project Complete", color: "var(--series-2)", dot: "var(--series-2)" },
  mastered: { label: "Mastered", color: "var(--series-5)", dot: "var(--series-5)" },
};

export function StatusBadge({ status, className }: { status: SkillStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        className,
      )}
      style={{
        color: meta.color,
        background: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.dot }} />
      {meta.label}
    </span>
  );
}
