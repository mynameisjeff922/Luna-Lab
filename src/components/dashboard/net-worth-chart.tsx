"use client";

import { Area, ComposedChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { NetWorthPoint } from "@/lib/finance";
import { dataLabel, labelStep, useChartWidth } from "./chart-data-labels";
import { DateRangeSlicer, useRangeWindow } from "./date-range-slicer";

const GOAL_COLOR = "var(--series-3)";

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { value: number; payload: NetWorthPoint }[] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
      <p className="text-xs text-[var(--text-muted)]">{point.label}</p>
      <p className="amount mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
        {formatCurrency(point.netWorth)}
      </p>
      {point.goal !== undefined && (
        <p className="amount mt-0.5 text-xs font-medium tabular-nums" style={{ color: GOAL_COLOR }}>
          Goal: {formatCurrency(point.goal)}
        </p>
      )}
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

export function NetWorthChart({ data }: { data: NetWorthPoint[] }) {
  // Opens on the whole history, as before; the slicer zooms in from there.
  const [range, setRange] = useRangeWindow(data.length);
  const [chartRef, chartWidth] = useChartWidth<HTMLDivElement>();
  const visible = data.slice(range[0], range[1] + 1);
  const hasGoal = visible.some((point) => point.goal !== undefined);

  // Whichever line is higher at a point gets its label above it and the
  // other below, so the two never land on top of each other. Before the goal
  // starts there is no goal value, and net worth just sits above its line.
  const step = labelStep(visible.length, chartWidth);
  const netWorthAbove = (i: number) => {
    const goal = visible[i].goal;
    return goal === undefined || visible[i].netWorth >= goal ? "above" : "below";
  };
  const netWorthLabel = dataLabel({ color: "var(--series-1)", step, count: visible.length, placement: netWorthAbove });
  const goalLabel = dataLabel({
    color: GOAL_COLOR,
    step,
    count: visible.length,
    placement: (i) => (netWorthAbove(i) === "above" ? "below" : "above"),
  });

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Net worth over time</CardTitle>
        <div className="flex items-center gap-3">
          <LegendKey color="var(--series-1)" label="Net worth" />
          {hasGoal && <LegendKey color={GOAL_COLOR} label="Goal" />}
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        {data.length > 1 && (
          <div className="mb-2">
            <DateRangeSlicer labels={data.map((d) => d.label)} value={range} onChange={setRange} />
          </div>
        )}
        {visible.length < 2 ? (
          <div className="flex h-[220px] items-center justify-center text-sm text-[var(--text-muted)]">
            {data.length < 2 ? "Not enough history yet." : "Widen the range to at least two months."}
          </div>
        ) : (
          <div ref={chartRef} className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={visible} margin={{ top: 20, right: 24, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="netWorthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.16} />
                    <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="goalFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={GOAL_COLOR} stopOpacity={0.16} />
                    <stop offset="100%" stopColor={GOAL_COLOR} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={{ stroke: "var(--axis)" }}
                  tickLine={false}
                  minTickGap={48}
                />
                <YAxis
                  tickFormatter={formatCompactCurrency}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ zIndex: 30 }}
                />
                <Area
                  type="monotone"
                  dataKey="goal"
                  stroke={GOAL_COLOR}
                  strokeWidth={2}
                  fill="url(#goalFill)"
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: GOAL_COLOR }}
                >
                  <LabelList dataKey="goal" content={goalLabel} />
                </Area>
                <Area
                  type="monotone"
                  dataKey="netWorth"
                  stroke="var(--series-1)"
                  strokeWidth={2}
                  fill="url(#netWorthFill)"
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: "var(--series-1)" }}
                >
                  <LabelList dataKey="netWorth" content={netWorthLabel} />
                </Area>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}