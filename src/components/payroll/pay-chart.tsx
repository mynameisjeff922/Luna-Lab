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
  const labelled = useMemo(() => peakLabels(points.map((p) => p.amount), chartWidth), [points, chartWidth]);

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

  function PayTooltip({ active, payload }: { active?: boolean; payload?: { payload: PayPoint }[] }) {
    if (!active || !payload?.length) return null;
    const point = payload[0].payload;
    return (
      <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
        <p className="text-xs text-[var(--text-muted)]">{point.label}</p>
        <p className="amount mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{format(point.amount)}</p>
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
                  <Bar dataKey="amount" fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                    <LabelList dataKey="amount" content={BarLabel} />
                  </Bar>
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
