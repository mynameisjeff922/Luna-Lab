import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Consistent section header used across the page (Timeline, Categories, …).
 * The `id` doubles as a scroll anchor target for the sticky tab strip.
 */
export function SectionHeading({
  id,
  icon: Icon,
  title,
  subtitle,
  right,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  /** Optional right-aligned slot (count pill, actions). */
  right?: ReactNode;
}) {
  return (
    <div id={id} className="mb-4 flex items-end justify-between gap-3 scroll-mt-24">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/70 text-[var(--series-1)] shadow-sm ring-1 ring-[var(--border-hairline)]">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">{title}</h2>
          {subtitle && <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}
