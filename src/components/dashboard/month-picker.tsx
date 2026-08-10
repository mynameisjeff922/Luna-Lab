"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Calendar, ChevronDown } from "lucide-react";

interface MonthPickerProps {
  months: { value: string; label: string }[];
  /** Currently selected month as "YYYY-MM". */
  selected: string;
  /** The current calendar month as "YYYY-MM" — selecting it clears the URL param. */
  currentMonth: string;
}

/**
 * The header calendar chip — a real month selector, reused across every
 * dashboard page (not just /dashboard). Stays on whatever page it's rendered
 * on and preserves any other query params already present (e.g. Insights'
 * ?view=), rather than assuming it always lives at /dashboard.
 */
export function MonthPicker({ months, selected, currentMonth }: MonthPickerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <label className="relative flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3.5 text-sm font-medium text-[var(--text-secondary)] shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-hairline-strong)] hover:text-[var(--text-primary)]">
      <Calendar size={15} className="pointer-events-none text-[var(--text-muted)]" />
      <span className="pointer-events-none">
        {months.find((m) => m.value === selected)?.label ?? selected}
      </span>
      <ChevronDown size={14} className="pointer-events-none text-[var(--text-muted)]" />
      <select
        value={selected}
        onChange={(e) => {
          const v = e.target.value;
          const params = new URLSearchParams(searchParams.toString());
          if (v === currentMonth) {
            params.delete("month");
          } else {
            params.set("month", v);
          }
          const query = params.toString();
          router.push(query ? `${pathname}?${query}` : pathname);
        }}
        aria-label="Select month to view"
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );
}
