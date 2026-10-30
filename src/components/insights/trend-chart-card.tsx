"use client";

import { useId } from "react";
import { Area, AreaChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { MonthlyFlowPoint } from "@/lib/finance";
import { dataLabel, peakLabels, useChartWidth } from "@/components/dashboard/chart-data-labels";

interface TrendChartCardProps {
  title: string;
  /** Which field of MonthlyFlowPoint this card plots. */
  metric: "income" | "expense";
  color: string;
  /** The points to plot, already cut to the page's period. */
  data: MonthlyFlowPoint[];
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

export function TrendChartCard({ title, metric, color, data }: TrendChartCardProps) {
  const gradientId = useId();
  const [chartRef, chartWidth] = useChartWidth<HTMLDivElement>();
  const label = dataLabel({ color, count: data.length, only: peakLabels(data.map((d) => d[metric]), chartWidth), placement: () => "above" });
  const hasData = data.some((d) => d[metric] > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {!hasData ? (
          <div className="flex h-[260px] items-center justify-center text-sm text-[var(--text-muted)]">
            Nothing recorded for this period.
          </div>
        ) : (
          <div ref={chartRef} className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 22, right: 8, bottom: 0, left: 0 }}>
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
                >
                  <LabelList dataKey={metric} content={label} />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
