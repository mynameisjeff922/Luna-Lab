"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { peakLabels, useChartWidth } from "@/components/dashboard/chart-data-labels";
import { groupPayments, type PayInterval, type PayPoint, type Payment } from "@/lib/payroll-chart";
import { cn } from "@/lib/utils";

const INTERVALS: { value: PayInterval; label: string }[] = [
  { value: "date", label: "By date paid" },
  { value: "month", label: "Monthly" },
];

/** Commission stacks on the salary in a faded tint of the salary blue, so it stays in the theme. */
const COMMISSION_COLOR = "color-mix(in srgb, var(--series-1) 40%, white)";

/** The commission figure inside a blue bar: a pale blue, set apart from the white salary. */
const COMMISSION_INSIDE = "#cfe2fb";

/** Bold digits run about this many em wide. */
const CHAR_EM = 0.62;

/** Largest label size, and the smallest worth drawing, for text inside a bar. */
const INSIDE_FONT_MAX = 10;
const INSIDE_FONT_MIN = 6;

/** "₱27.3K" -> "27.3K": drops the leading currency sign for labels inside a bar. */
function bare(value: string): string {
  return value.replace(/^[^\d-]+/, "");
}

/** A font size that fits `chars` characters across a bar `width` wide, or null if none does. */
function fitFont(chars: number, width: number): number | null {
  // Keep 2px clear on each side.
  const size = Math.min(INSIDE_FONT_MAX, (width - 4) / (chars * CHAR_EM));
  return size >= INSIDE_FONT_MIN ? Math.round(size * 2) / 2 : null;
}

/** Below this, the totals above the bars would be unreadable, so they thin out to the peaks. */
const TOP_FONT_MIN = 7;

interface BarLabelProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: number | string;
  index?: number;
}

/**
 * Payments received as bars: one per date paid, or one per month. `format`
 * and `compact` carry the currency (USD for PITC, PHP for Twin Home Buyer).
 */
export function PayChart({
  payments,
  format,
  compact,
  color = "var(--series-1)",
}: {
  payments: Payment[];
  format: (value: number) => string;
  compact: (value: number) => string;
  color?: string;
}) {
  const [interval, setPayInterval] = useState<PayInterval>("month");
  const [chartRef, chartWidth] = useChartWidth<HTMLDivElement>();
  const points = useMemo(() => groupPayments(payments, interval), [payments, interval]);
  // Stacked salary + commission when the payments say which is which (Twin Home Buyer).
  const stacked = useMemo(() => payments.some((p) => p.kind), [payments]);
  const peaks = useMemo(() => peakLabels(points.map((p) => p.amount), chartWidth), [points, chartWidth]);
  // Stacked: every month with commission gets its total above, shrunk to the
  // gap between bars; only when even TOP_FONT_MIN won't fit do the totals thin
  // out to the peaks. The labels inside the bars fit themselves (InsideLabels).
  const top = useMemo(() => {
    if (!stacked) return { labelled: peaks, size: 10 };
    const pitch = (chartWidth - 54) / Math.max(1, points.length);
    const chars = Math.max(0, ...points.map((p) => compact(p.amount).length));
    const size = Math.min(10, (pitch - 2) / (chars * CHAR_EM));
    if (size < TOP_FONT_MIN) return { labelled: peaks, size: 10 };
    const all = new Set(peaks);
    points.forEach((p, i) => p.commission > 0 && all.add(i));
    return { labelled: all, size: Math.round(size * 2) / 2 };
  }, [points, chartWidth, stacked, peaks, compact]);
  const labelled = top.labelled;

  const paidMonths = points.filter((p) => p.amount > 0);
  const average = paidMonths.length ? paidMonths.reduce((s, p) => s + p.amount, 0) / paidMonths.length : 0;

  function BarLabel({ x, y, width, value, index }: BarLabelProps) {
    if (index === undefined || typeof value !== "number" || !labelled.has(index)) return null;
    return (
      <text
        x={Number(x) + Number(width) / 2}
        y={Number(y) - 6}
        textAnchor="middle"
        className="chart-data-label"
        fill={color}
        stroke="var(--surface-card)"
        strokeWidth={3}
        paintOrder="stroke"
        fontSize={10}
        fontWeight={600}
      >
        {compact(value)}
      </text>
    );
  }

  /** Above a stacked bar: the month's total, in the salary blue. */
  function StackTopLabel({ x, y, width, index }: BarLabelProps) {
    if (index === undefined || !labelled.has(index)) return null;
    return (
      <text
        x={Number(x) + Number(width) / 2}
        y={Number(y) - 6}
        textAnchor="middle"
        className="chart-data-label"
        fill={color}
        stroke="var(--surface-card)"
        strokeWidth={3}
        paintOrder="stroke"
        fontSize={top.size}
        fontWeight={700}
      >
        {compact(points[index].amount)}
      </text>
    );
  }

  /**
   * Inside the salary part of a month with commission, both horizontal: the
   * commission just under the light-blue cap, the salary at the bottom. Each
   * shrinks to fit the bar's width (never below 6px), and is dropped when
   * the bar is too short to hold it.
   */
  function InsideLabels({ x, y, width, height, index }: BarLabelProps & { height?: number | string }) {
    if (index === undefined) return null;
    const point = points[index];
    if (point.commission <= 0) return null;
    const cx = Number(x) + Number(width) / 2;
    const top = Number(y);
    const h = Number(height);
    // No currency sign or "+" inside the bars: the room goes to the digits.
    const commission = bare(compact(point.commission));
    const salary = bare(compact(point.salary));
    const size = fitFont(Math.max(commission.length, salary.length), Number(width));
    if (size === null) return null;
    const label = (yPos: number, fill: string, value: string) => (
      <text
        x={cx}
        y={yPos}
        textAnchor="middle"
        className="chart-data-label"
        fill={fill}
        fontSize={size}
        fontWeight={600}
      >
        {value}
      </text>
    );
    const pad = 3;
    const fitsBoth = h >= size * 2 + pad * 3;
    const fitsOne = h >= size + pad * 2;
    return (
      <g>
        {fitsOne && label(top + pad + size * 0.85, COMMISSION_INSIDE, commission)}
        {fitsBoth && label(top + h - pad - size * 0.15, "white", salary)}
      </g>
    );
  }

  function PayTooltip({ active, payload }: { active?: boolean; payload?: { payload: PayPoint }[] }) {
    if (!active || !payload?.length) return null;
    const point = payload[0].payload;
    return (
      <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
        <p className="text-xs text-[var(--text-muted)]">{point.label}</p>
        <p className="amount mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{format(point.amount)}</p>
        {stacked && (
          <div className="mt-1 space-y-0.5 text-xs tabular-nums text-[var(--text-secondary)]">
            <p className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: color }} />
              Salary <span className="amount ml-auto pl-3 font-medium">{format(point.salary)}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: COMMISSION_COLOR }} />
              Commission <span className="amount ml-auto pl-3 font-medium">{format(point.commission)}</span>
            </p>
          </div>
        )}
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {point.count} payment{point.count === 1 ? "" : "s"}
        </p>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 size={16} className="text-[var(--series-1)]" />
          <CardTitle>Payments received</CardTitle>
          {stacked && (
            <span className="ml-2 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                Salary
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: COMMISSION_COLOR }} />
                Commission
              </span>
            </span>
          )}
        </div>
        <div role="group" aria-label="Chart interval" className="flex rounded-lg bg-[var(--surface-page)] p-0.5">
          {INTERVALS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={interval === option.value}
              onClick={() => setPayInterval(option.value)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                interval === option.value
                  ? "bg-white text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        {points.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center text-sm text-[var(--text-muted)]">
            No payments received yet.
          </div>
        ) : (
          <>
            <div ref={chartRef} className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={points} margin={{ top: 20, right: 8, bottom: 4, left: 0 }}>
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={{ stroke: "var(--axis)" }}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tickFormatter={compact}
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <Tooltip
                    content={<PayTooltip />}
                    cursor={{ fill: "var(--surface-page)" }}
                    allowEscapeViewBox={{ x: true, y: true }}
                    wrapperStyle={{ zIndex: 30 }}
                  />
                  {/* Direct children, not a fragment: Recharts only finds bars it can see. Commission stacks on top of salary. */}
                  {stacked && (
                    <Bar dataKey="salary" stackId="pay" fill={color} maxBarSize={36} isAnimationActive={false}>
                        <LabelList dataKey="salary" content={InsideLabels} />
                      </Bar>
                  )}
                  {stacked && (
                    <Bar
                        dataKey="commission"
                        stackId="pay"
                        fill={COMMISSION_COLOR}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={36}
                        isAnimationActive={false}
                      >
                        <LabelList dataKey="commission" content={StackTopLabel} />
                      </Bar>
                  )}
                  {!stacked && (
                    <Bar dataKey="amount" fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                      <LabelList dataKey="amount" content={BarLabel} />
                    </Bar>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {interval === "month" ? "Average month with pay" : "Average payment day"}:{" "}
              <span className="amount font-semibold text-[var(--text-secondary)]">{format(average)}</span>
              {" · "}
              {paidMonths.length} {interval === "month" ? "months" : "dates"}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
