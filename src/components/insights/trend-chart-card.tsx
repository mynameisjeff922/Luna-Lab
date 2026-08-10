"use client";

import { useId, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { MonthlyFlowPoint } from "@/lib/finance";
import { RangeToggle, type Range } from "./range-toggle";

interface TrendChartCardProps {
  title: string;
  /** Which field of MonthlyFlowPoint this card plots. */
  metric: "income" | "expense";
  color: string;
  /** Pre-computed series for each selectable range — no fetching happens in here. */
  series: Record<Range, MonthlyFlowPoint[]>;
}

function TrendTooltip({
  active,
  payload,
  metric,
}: {
  active?: boolean;
  payload?: { value: number; payload: MonthlyFlowPoint }[];
  metric: "income" | "expense";
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
      <p className="text-xs text-[var(--text-muted)]">{point.label}</p>
      <p className="amount mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
        {formatCurrency(point[metric])}
      </p>
    </div>
  );
}

export function TrendChartCard({ title, metric, color, series }: TrendChartCardProps) {
  const [range, setRange] = useState<Range>("6M");
  const gradientId = useId();
  const data = series[range];
  const hasData = data.some((d) => d[metric] > 0);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <RangeToggle value={range} onChange={setRange} />
      </CardHeader>
      <CardContent className="pt-2">
        {!hasData ? (
          <div className="flex h-[220px] items-center justify-center text-sm text-[var(--text-muted)]">
            Nothing recorded for this period.
          </div>
        ) : (
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={{ stroke: "var(--axis)" }}
                  tickLine={false}
                  minTickGap={30}
                />
                <YAxis
                  tickFormatter={formatCompactCurrency}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  content={<TrendTooltip metric={metric} />}
                  cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ zIndex: 30 }}
                />
                <Area
                  type="monotone"
                  dataKey={metric}
                  stroke={color}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: color }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
