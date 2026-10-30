"use client";

import { useEffect, useState } from "react";
import { formatCompactCurrency } from "@/lib/format";

/** Roughly how wide one compact label ("₱123.4K") needs to stay clear of the next. */
const LABEL_SPACING_PX = 58;

/**
 * Width of a chart's container, tracked live so the label density can follow
 * it: twelve labels fit on a laptop, but would pile on top of each other on a
 * phone.
 *
 * Returns a callback ref rather than a ref object: the chart's container only
 * mounts once there's data in range, which can be well after first render,
 * and an effect keyed on a ref object would never notice it arrive.
 */
export function useChartWidth<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);

  return [setEl, width] as const;
}

/**
 * Every how-many points to label, so labels don't overlap. The y-axis eats
 * ~54px of the width, hence the subtraction.
 */
export function labelStep(points: number, width: number): number {
  if (width <= 0) return points;
  const fit = Math.max(1, Math.floor((width - 54) / LABEL_SPACING_PX));
  return Math.max(1, Math.ceil(points / fit));
}

/**
 * Which points to label when a series is spiky (a month day by day, mostly
 * zeros): the highest first, skipping any that would crowd a label already
 * placed, so the peaks always get theirs. Zeros are never labelled.
 */
export function peakLabels(values: number[], width: number): Set<number> {
  const picked = new Set<number>();
  if (width <= 0 || values.length === 0) return picked;
  const pointGap = (width - 54) / Math.max(1, values.length - 1);
  const minGap = Math.max(1, Math.ceil(LABEL_SPACING_PX / Math.max(1, pointGap)));
  const byHeight = values.map((v, i) => [v, i] as const).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]);
  for (const [, i] of byHeight) {
    if ([...picked].every((p) => Math.abs(p - i) >= minGap)) picked.add(i);
  }
  return picked;
}

interface LabelProps {
  x?: number | string;
  y?: number | string;
  value?: number | string;
  index?: number;
}

/**
 * Builds a Recharts `LabelList` `content` renderer: a compact peso value
 * above or below each point in the series colour, with a halo so it stays
 * readable where it crosses a line.
 *
 * Labels thin out by `step`, counting back from the latest point so the most
 * recent month is always labelled. The `chart-data-label` class is what
 * privacy mode hides, the same way it hides the value axis. Pass `only`
 * instead (from `peakLabels`) to label exactly those points.
 */
export function dataLabel({
  color,
  step = 1,
  count = 0,
  only,
  placement,
}: {
  color: string;
  step?: number;
  count?: number;
  only?: Set<number>;
  /** Where the label sits for the point at `index`. */
  placement: (index: number) => "above" | "below";
}) {
  function DataLabel({ x, y, value, index }: LabelProps) {
    if (index === undefined || typeof value !== "number" || x === undefined || y === undefined) return null;
    if (only ? !only.has(index) : (count - 1 - index) % step !== 0) return null;
    const below = placement(index) === "below";
    return (
      <text
        x={Number(x)}
        y={Number(y) + (below ? 14 : -8)}
        // With `only`, the first and last points can be labelled: keep those clear of the axis and the edge.
        textAnchor={only && index === 0 ? "start" : only && index === count - 1 ? "end" : "middle"}
        className="chart-data-label"
        fill={color}
        stroke="var(--surface-card)"
        strokeWidth={3}
        paintOrder="stroke"
        fontSize={10}
        fontWeight={600}
      >
        {formatCompactCurrency(value)}
      </text>
    );
  }
  return DataLabel;
}
