"use client";

import { cn } from "@/lib/utils";
import { fitLabel } from "@/lib/job-fit";
import { JOB_STATUSES, SOURCE_META, STATUS_META, type JobSource, type JobStatus } from "@/lib/jobs";

/** Small pieces shared by the list, the detail panel and the dashboard. */

/** Fit in four steps of the app's blue, darkest for the strongest — never the status colours. */
const FIT_STYLE: Record<ReturnType<typeof fitLabel>, string> = {
  Strong: "bg-[#1e56c8] text-white",
  Good: "bg-[#5b95e0] text-white",
  Fair: "bg-[#dbe7f8] text-[#1e3f7a]",
  Low: "bg-[var(--surface-page)] text-[var(--text-muted)]",
};

export function FitBadge({ score, size = "md" }: { score: number; size?: "md" | "lg" }) {
  const label = fitLabel(score);
  return (
    <span
      title={`${label} fit`}
      aria-label={`Fit ${score} out of 100, ${label.toLowerCase()}`}
      className={cn(
        "inline-flex shrink-0 flex-col items-center justify-center rounded-xl font-bold tabular-nums",
        FIT_STYLE[label],
        size === "lg" ? "h-14 w-14 text-xl" : "h-10 w-10 text-sm",
      )}
    >
      {score}
      {size === "lg" && <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{label}</span>}
    </span>
  );
}

export function SourceChip({ source }: { source: JobSource }) {
  const meta = SOURCE_META[source];
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.short}
    </span>
  );
}

export function StatusChip({ status }: { status: JobStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-page)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

export function StatusSelect({
  value,
  onChange,
  label,
  className,
}: {
  value: JobStatus | null;
  onChange: (status: JobStatus | null) => void;
  label: string;
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange((e.target.value || null) as JobStatus | null)}
      className={cn(
        "rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2 py-1.5 text-sm font-medium text-[var(--text-primary)]",
        className,
      )}
    >
      {/* Only an application still at Saved can go back to nothing. */}
      {(value === null || value === "saved") && <option value="">Not tracked</option>}
      {JOB_STATUSES.map((s) => (
        <option key={s} value={s}>
          {STATUS_META[s].label}
        </option>
      ))}
    </select>
  );
}

export function SkillChips({ matched, missing, max = 5 }: { matched: string[]; missing: string[]; max?: number }) {
  const shown = matched.slice(0, max);
  const gaps = missing.slice(0, Math.max(0, max - shown.length) || 2);
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((s) => (
        <span key={s} className="rounded-md bg-[#e8f0fc] px-1.5 py-0.5 text-[11px] font-medium text-[#1e3f7a]">
          {s}
        </span>
      ))}
      {gaps.map((s) => (
        <span
          key={s}
          title="Not in your career bank"
          className="rounded-md border border-dashed border-[var(--border-hairline-strong)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]"
        >
          {s}
        </span>
      ))}
    </div>
  );
}
