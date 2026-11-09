"use client";

import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useBusyNavigation } from "@/components/layout/pending";
import { adjacentMonth } from "@/lib/finance";
import { cn } from "@/lib/utils";

interface MonthPickerProps {
  months: { value: string; label: string }[];
  /** Currently selected month as "YYYY-MM". */
  selected: string;
  /** The current calendar month as "YYYY-MM" — selecting it clears the URL param. */
  currentMonth: string;
}

/**
 * ‹ / › buttons either side of a month dropdown, so stepping one month back or
 * forward is a single tap instead of opening the list each time. Disabled at
 * the ends of the list rather than wrapping round.
 */
export function MonthStepButton({
  months,
  current,
  step,
  onStep,
  size = "md",
}: {
  months: { value: string; label: string }[];
  current: string;
  step: -1 | 1;
  onStep: (month: string) => void;
  size?: "sm" | "md";
}) {
  const target = adjacentMonth(months, current, step);
  const label = months.find((m) => m.value === target)?.label;
  const Icon = step === -1 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={() => target && onStep(target)}
      disabled={!target}
      aria-label={step === -1 ? `Previous month${label ? ` (${label})` : ""}` : `Next month${label ? ` (${label})` : ""}`}
      title={label}
      className={cn(
        "flex shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--surface-card)] text-[var(--text-secondary)] transition-colors",
        "hover:border-[var(--border-hairline-strong)] hover:text-[var(--text-primary)]",
        "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[var(--border-hairline)] disabled:hover:text-[var(--text-secondary)]",
        size === "md" ? "h-10 w-10 rounded-xl shadow-[var(--shadow-card)]" : "h-7 w-7 rounded-lg",
      )}
    >
      <Icon size={size === "md" ? 16 : 14} />
    </button>
  );
}

/**
 * The header calendar chip — a real month selector, reused across every
 * dashboard page (not just /dashboard). Stays on whatever page it's rendered
 * on and preserves any other query params already present (e.g. Insights'
 * ?view=), rather than assuming it always lives at /dashboard.
 *
 * The page re-renders on the server for a new month, which takes a moment, so
 * the chip moves to the month you picked straight away and its calendar icon
 * turns into a spinner until the page arrives; then its cards fade in one by
 * one (BusyFrame). Stepping again while it loads steps from the month already requested.
 */
export function MonthPicker({ months, selected: loaded, currentMonth }: MonthPickerProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { push, pending } = useBusyNavigation();
  const [requested, setRequested] = useState(loaded);
  const selected = pending ? requested : loaded;

  const go = (v: string) => {
    setRequested(v);
    const params = new URLSearchParams(searchParams.toString());
    if (v === currentMonth) {
      params.delete("month");
    } else {
      params.set("month", v);
    }
    const query = params.toString();
    push(query ? `${pathname}?${query}` : pathname);
  };

  return (
    <div className="flex items-center gap-1.5">
      <MonthStepButton months={months} current={selected} step={-1} onStep={go} />
      <label aria-busy={pending} className="relative flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3.5 text-sm font-medium text-[var(--text-secondary)] shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-hairline-strong)] hover:text-[var(--text-primary)]">
        {pending ? (
          <Loader2 size={15} className="pointer-events-none animate-spin text-[var(--series-1)]" />
        ) : (
          <Calendar size={15} className="pointer-events-none text-[var(--text-muted)]" />
        )}
        <span className="pointer-events-none whitespace-nowrap">
          {months.find((m) => m.value === selected)?.label ?? selected}
        </span>
        <ChevronDown size={14} className="pointer-events-none text-[var(--text-muted)]" />
        <select
          value={selected}
          onChange={(e) => go(e.target.value)}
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
      <MonthStepButton months={months} current={selected} step={1} onStep={go} />
    </div>
  );
}
