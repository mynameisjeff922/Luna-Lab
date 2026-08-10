"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { CategorySpending } from "@/lib/finance";

const MAX_BARS = 8;

function RankTooltip({ active, payload }: { active?: boolean; payload?: { value: number; payload: CategorySpending }[] }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
      <p className="text-xs text-[var(--text-muted)]">{entry.category}</p>
      <p className="amount mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(entry.amount)}</p>
    </div>
  );
}

/** Ranked horizontal bars — answers "what's costing me the most?" at a glance. Doubles as the amount breakdown, so there's no separate redundant list. */
export function CategoryRankBars({ title, data }: { title: string; data: CategorySpending[] }) {
  // `data` is already sorted highest-to-lowest; Recharts renders a vertical
  // category axis top-to-bottom in array order, so no reversal is needed —
  // the biggest category lands at the top, matching the sort order directly.
  const chartData = data.slice(0, MAX_BARS);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {chartData.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-[var(--text-muted)]">
            Nothing recorded this period.
          </div>
        ) : (
          <div style={{ height: Math.max(180, chartData.length * 32) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                <XAxis
                  type="number"
                  tickFormatter={formatCompactCurrency}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={92}
                  tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<RankTooltip />} cursor={{ fill: "var(--gridline)" }} />
                <Bar dataKey="amount" fill="var(--series-6)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
