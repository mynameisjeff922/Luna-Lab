"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export type RangeWindow = [start: number, end: number];

type Preset = "3M" | "6M" | "12M" | "YTD";
const PRESETS: Preset[] = ["3M", "6M", "12M", "YTD"];

/**
 * The window a preset selects, always ending on the latest point. YTD starts
 * at January of the latest point's year — read off the labels, which are
 * "Mon YYYY" (see monthLabel in finance.ts).
 */
function presetWindow(preset: Preset, labels: string[]): RangeWindow {
  const last = labels.length - 1;
  if (preset === "YTD") {
    const year = labels[last]?.slice(-4);
    const first = labels.findIndex((l) => l.endsWith(year));
    return [Math.max(0, first), last];
  }
  const months = { "3M": 3, "6M": 6, "12M": 12 }[preset];
  return [Math.max(0, last - months + 1), last];
}

/**
 * The visible window over a series of `length` points, as inclusive indexes.
 * Starts on the last `defaultSpan` points (all of them when omitted), and
 * resets when the series itself changes length — a new month picked on the
 * dashboard hands the chart a different series, and a window over the old
 * one would point at the wrong months.
 */
export function useRangeWindow(length: number, defaultSpan?: number) {
  const initial = (): RangeWindow => {
    const last = Math.max(0, length - 1);
    const span = defaultSpan ?? length;
    return [Math.max(0, length - span), last];
  };
  const [range, setRange] = useState<RangeWindow>(initial);

  useEffect(() => {
    setRange(initial());
    // Only a change of series should reset the window, not each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [length, defaultSpan]);

  return [range, setRange] as const;
}

/**
 * A between-dates slicer in the style of Power BI's: the start date on the
 * left, the end date on the right, and a track with one handle for each that
 * you drag to zoom the chart in or out.
 *
 * It works over the chart's own points (months here) rather than free dates,
 * so every position a handle can land on is a point that actually exists.
 *
 * Built from two native range inputs stacked on one track, so dragging works
 * with touch and the handles stay keyboard-operable. The inputs ignore the
 * pointer; only their thumbs take it (see `.dual-range` in globals.css).
 */
export function DateRangeSlicer({
  labels,
  value,
  onChange,
}: {
  labels: string[];
  value: RangeWindow;
  onChange: (next: RangeWindow) => void;
}) {
  const max = labels.length - 1;
  const [start, end] = value;
  const pct = (i: number) => (max > 0 ? (i / max) * 100 : 0);
  // With both handles parked at the far right, the start handle must sit on
  // top, or it could never be dragged back out from under the end handle.
  const startOnTop = start >= max;
  const active = PRESETS.find((p) => {
    const [s, e] = presetWindow(p, labels);
    return s === start && e === end;
  });

  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="Date range presets">
        {PRESETS.map((p) => (
          <button
            key={p}
            onClick={() => onChange(presetWindow(p, labels))}
            aria-pressed={active === p}
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition-colors",
              active === p
                ? "bg-[color-mix(in_srgb,var(--series-1)_12%,white)] text-[var(--series-1)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
            )}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="shrink-0 whitespace-nowrap rounded-md border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-1.5 py-1 text-center text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
          {labels[start]}
        </span>

        <div className="relative h-5 flex-1">
          {/* Inset by the thumb's radius, so the track's ends line up with
              where a thumb's centre can actually go. */}
          <div className="absolute inset-x-2 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--gridline)]">
            <div
              className="absolute inset-y-0 rounded-full bg-[var(--series-1)]"
              style={{ left: `${pct(start)}%`, right: `${100 - pct(end)}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={max}
            step={1}
            value={start}
            onChange={(e) => onChange([Math.min(Number(e.target.value), end), end])}
            aria-label="Start date"
            aria-valuetext={labels[start]}
            className="dual-range"
            style={{ zIndex: startOnTop ? 3 : 2 }}
          />
          <input
            type="range"
            min={0}
            max={max}
            step={1}
            value={end}
            onChange={(e) => onChange([start, Math.max(Number(e.target.value), start)])}
            aria-label="End date"
            aria-valuetext={labels[end]}
            className="dual-range"
            style={{ zIndex: startOnTop ? 2 : 3 }}
          />
        </div>

        <span className="shrink-0 whitespace-nowrap rounded-md border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-1.5 py-1 text-center text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
          {labels[end]}
        </span>
      </div>
    </div>
  );
}
