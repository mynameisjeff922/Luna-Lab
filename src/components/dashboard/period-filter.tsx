"use client";

import { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import type { FlowPeriod } from "@/lib/finance";
import { MonthStepButton } from "@/components/dashboard/month-picker";
import { cn } from "@/lib/utils";

const KINDS: { kind: FlowPeriod["kind"]; label: string }[] = [
  { kind: "month", label: "Month" },
  { kind: "ytd", label: "YTD" },
  { kind: "ly", label: "Last year" },
  { kind: "all", label: "All time" },
];

interface PeriodFilterProps {
  value: FlowPeriod;
  onChange: (period: FlowPeriod) => void;
  /** Months to offer under "Month", newest first. */
  months: { value: string; label: string }[];
  /** The month "Month" switches back to — whichever was last picked. */
  lastMonth: string;
  /** The figures are still catching up with the chosen period: shows a spinner. */
  pending?: boolean;
}

/**
 * Period state for a PeriodFilter. Opens on `initialMonth` (the page's month
 * picker) and remembers the last month chosen, so flipping to YTD and back
 * returns to it. Key the owner on `initialMonth` to follow the page picker.
 * `initial` starts it on another period instead (Insights, from its URL).
 */
export function useFlowPeriod(initialMonth: string, initial?: FlowPeriod) {
  const [period, setPeriodState] = useState<FlowPeriod>(initial ?? { kind: "month", month: initialMonth });
  const [lastMonth, setLastMonth] = useState(initialMonth);
  const setPeriod = (next: FlowPeriod) => {
    if (next.kind === "month") setLastMonth(next.month);
    setPeriodState(next);
  };
  return { period, setPeriod, lastMonth };
}

/** Month / YTD / Last year / All time, plus a ‹ month dropdown › while "Month" is on. */
export function PeriodFilter({ value, onChange, months, lastMonth, pending = false }: PeriodFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      {/* First in the row, so in a right-aligned header it grows leftwards
          and the buttons you just pressed don't move. */}
      {pending && <Loader2 size={14} aria-hidden className="animate-spin text-[var(--series-1)]" />}
      <div className="flex items-center gap-0.5 rounded-lg bg-[var(--gridline)] p-0.5">
        {KINDS.map(({ kind, label }) => (
          <button
            key={kind}
            onClick={() => onChange(kind === "month" ? { kind, month: lastMonth } : { kind })}
            aria-pressed={value.kind === kind}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
              value.kind === kind
                ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {value.kind === "month" && months.length > 0 && (
        <div className="flex items-center gap-1">
          <MonthStepButton
            size="sm"
            months={months}
            current={value.month}
            step={-1}
            onStep={(month) => onChange({ kind: "month", month })}
          />
          <label className="relative flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] pl-2.5 pr-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-hairline-strong)]">
            <span className="pointer-events-none whitespace-nowrap">{months.find((m) => m.value === value.month)?.label ?? value.month}</span>
            <ChevronDown size={12} className="pointer-events-none text-[var(--text-muted)]" />
            <select
              value={value.month}
              onChange={(e) => onChange({ kind: "month", month: e.target.value })}
              aria-label="Month"
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <MonthStepButton
            size="sm"
            months={months}
            current={value.month}
            step={1}
            onStep={(month) => onChange({ kind: "month", month })}
          />
        </div>
      )}
    </div>
  );
}
