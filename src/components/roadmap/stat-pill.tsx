import type { LucideIcon } from "lucide-react";

/**
 * A single metric chip used in the hero (XP, Overall %, Skills done, Streak).
 * Kept tiny and reusable so the hero grid stays declarative.
 */
export function StatPill({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-4 py-3 shadow-[var(--shadow-card)]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--series-1)_12%,transparent)] text-[var(--series-1)]">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
        <p className="text-lg font-bold leading-tight tabular-nums text-[var(--text-primary)]">{value}</p>
        {hint && <p className="truncate text-[11px] text-[var(--text-secondary)]">{hint}</p>}
      </div>
    </div>
  );
}
