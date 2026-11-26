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

/** Commission stacks on the salary in amber, so the two read apart at a glance. */
const COMMISSION_COLOR = "var(--series-3)";

/** Bars closer than this (px) can't fit three labels each, so they thin out. */
const STACK_LABEL_PITCH = 40;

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
  const labelled = useMemo(() => {
    const peaks = peakLabels(points.map((p) => p.amount), chartWidth);
    if (!stacked) return peaks;
    // Months with commission get all three labels (salary, commission, total)
    // when the bars are far enough apart for them; on a narrow screen they
    // thin out like any other label rather than piling on top of each other.
    const pitch = (chartWidth - 54) / Math.max(1, points.length);
    if (pitch < STACK_LABEL_PITCH) return peaks;
    const all = new Set(peaks);
    points.forEach((p, i) => p.commission > 0 && all.add(i));
    return all;
  }, [points, chartWidth, stacked]);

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

  /** Above a stacked bar: the total, and the commission just under it. */
  function StackTopLabel({ x, y, width, index }: BarLabelProps) {
    if (index === undefined || !labelled.has(index)) return null;
    const point = points[index];
    const cx = Number(x) + Number(width) / 2;
    const top = Number(y);
    const text = (dy: number, fill: string, value: string, weight = 600) => (
      <text
        x={cx}
        y={top + dy}
        textAnchor="middle"
        className="chart-data-label"
        fill={fill}
        stroke="var(--surface-card)"
        strokeWidth={3}
        paintOrder="stroke"
        fontSize={10}
        fontWeight={weight}
      >
        {value}
      </text>
    );
    if (point.commission <= 0) return text(-6, color, compact(point.amount));
    return (
      <g>
        {text(-18, "var(--text-primary)", compact(point.amount), 700)}
        {text(-6, COMMISSION_COLOR, `+${compact(point.commission)}`)}
      </g>
    );
  }

  /** Inside the salary part of a month that had commission, reading upwards. */
  function SalaryLabel({ x, y, width, height, index }: BarLabelProps & { height?: number | string }) {
    if (index === undefined || !labelled.has(index)) return null;
    const point = points[index];
    if (point.commission <= 0 || Number(height) < 40) return null;
    const cx = Number(x) + Number(width) / 2;
    const cy = Number(y) + Number(height) / 2;
    return (
      <text
        x={cx}
        y={cy}
        transform={`rotate(-90 ${cx} ${cy})`}
        textAnchor="middle"
        dominantBaseline="central"
        className="chart-data-label"
        fill="white"
        fontSize={10}
        fontWeight={600}
      >
        {compact(point.salary)}
      </text>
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
                <BarChart data={points} margin={{ top: stacked ? 34 : 20, right: 8, bottom: 4, left: 0 }}>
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
                        <LabelList dataKey="salary" content={SalaryLabel} />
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
