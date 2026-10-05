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
 * privacy mode hides, the same way it hides the value axis.
 */
export function dataLabel({
  color,
  step,
  count,
  placement,
}: {
  color: string;
  step: number;
  count: number;
  /** Where the label sits for the point at `index`. */
  placement: (index: number) => "above" | "below";
}) {
  function DataLabel({ x, y, value, index }: LabelProps) {
    if (index === undefined || typeof value !== "number" || x === undefined || y === undefined) return null;
    if ((count - 1 - index) % step !== 0) return null;
    const below = placement(index) === "below";
    return (
      <text
        x={Number(x)}
        y={Number(y) + (below ? 14 : -8)}
        textAnchor="middle"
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
