"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { MonthlyFlowPoint } from "@/lib/finance";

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
  const hasData = data.some((d) => d.income > 0 || d.expense > 0);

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
        {!hasData ? (
          <div className="flex h-[180px] items-center justify-center text-sm text-[var(--text-muted)]">
            No income or expenses recorded yet.
          </div>
        ) : (
          <div className="h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
                <Tooltip content={<TrendTooltip />} cursor={{ stroke: "var(--axis)", strokeWidth: 1 }} />
                <Line
                  type="monotone"
                  dataKey="income"
                  stroke="var(--series-1)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: "var(--series-1)" }}
                />
                <Line
                  type="monotone"
                  dataKey="expense"
                  stroke="var(--series-6)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 5, stroke: "var(--surface-card)", strokeWidth: 2, fill: "var(--series-6)" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
