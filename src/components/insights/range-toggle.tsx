"use client";

import { cn } from "@/lib/utils";

export type Range = "6M" | "12M" | "All";

const RANGES: Range[] = ["6M", "12M", "All"];

export function RangeToggle({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-[var(--gridline)] p-0.5">
      {RANGES.map((r) => (
        <button
          key={r}
          onClick={() => onChange(r)}
          aria-pressed={value === r}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
            value === r
              ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
          )}
        >
          {r}
        </button>
      ))}
    </div>
  );
}
