"use client";

import { LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { MonthlyFlowPoint } from "@/lib/finance";
import { dataLabel, labelStep, useChartWidth } from "./chart-data-labels";
import { DateRangeSlicer, useRangeWindow } from "./date-range-slicer";

/** Months shown before the slicer is touched — the chart's old fixed window. */
const DEFAULT_MONTHS = 12;

function TrendTooltip({ active, payload }: { active?: boolean; payload?: { value: number; payload: MonthlyFlowPoint }[] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
      <p className="text-xs text-[var(--text-muted)]">{point.label}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm tabular-nums text-[var(--text-primary)]">
        <span className="h-2 w-2 rounded-full bg-[var(--series-1)]" />
        Income
        <span className="amount ml-auto pl-3 font-semibold">{formatCurrency(point.income)}</span>
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 text-sm tabular-nums text-[var(--text-primary)]">
        <span className="h-2 w-2 rounded-full bg-[var(--series-6)]" />
        Expense
        <span className="amount ml-auto pl-3 font-semibold">{formatCurrency(point.expense)}</span>
      </p>
    </div>
  );
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

export function IncomeExpenseTrend({ data }: { data: MonthlyFlowPoint[] }) {
  const [range, setRange] = useRangeWindow(data.length, DEFAULT_MONTHS);
  const [chartRef, chartWidth] = useChartWidth<HTMLDivElement>();
  const visible = data.slice(range[0], range[1] + 1);
  const hasData = visible.some((d) => d.income > 0 || d.expense > 0);

  // Whichever line is higher at a point gets its label above it and the
  // other below, so the two labels never land on top of each other.
  const step = labelStep(visible.length, chartWidth);
  const incomeAbove = (i: number) => (visible[i].income >= visible[i].expense ? "above" : "below");
  const incomeLabel = dataLabel({ color: "var(--series-1)", step, count: visible.length, placement: incomeAbove });
  const expenseLabel = dataLabel({
    color: "var(--series-6)",
    step,
    count: visible.length,
    placement: (i) => (incomeAbove(i) === "above" ? "below" : "above"),
  });

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Monthly income vs expense</CardTitle>
        <div className="flex items-center gap-3">
          <LegendKey color="var(--series-1)" label="Income" />
          <LegendKey color="var(--series-6)" label="Expense" />
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        {data.length > 1 && (
          <div className="mb-2">
            <DateRangeSlicer labels={data.map((d) => d.label)} value={range} onChange={setRange} />
          </div>
        )}
        {!hasData ? (
          <div className="flex h-[220px] items-center justify-center text-sm text-[var(--text-muted)]">
            No income or expenses recorded in this range.
          </div>
        ) : (
          <div ref={chartRef} className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={visible} margin={{ top: 20, right: 24, bottom: 4, left: 0 }}>
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={{ stroke: "var(--axis)" }}
                  tickLine={false}
                  minTickGap={40}
                />
                <YAxis
                  tickFormatter={formatCompactCurrency}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  content={<TrendTooltip />}
                  cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ zIndex: 30 }}
                />
                <Line
                  type="monotone"
                  dataKey="income"
                  stroke="var(--series-1)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: "var(--series-1)" }}
                >
                  <LabelList dataKey="income" content={incomeLabel} />
                </Line>
                <Line
                  type="monotone"
                  dataKey="expense"
                  stroke="var(--series-6)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: "var(--series-6)" }}
                >
                  <LabelList dataKey="expense" content={expenseLabel} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
