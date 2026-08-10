"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";
import type { CategorySpending } from "@/lib/finance";
import { CATEGORY_PALETTES as PALETTES } from "@/lib/insights-colors";

const MAX_SLICES = 5;

interface BreakdownDonutProps {
  title: string;
  data: CategorySpending[];
  palette: keyof typeof PALETTES;
  /** When set, shows a "View Details" link to the Financial Insights page. */
  detailsHref?: string;
}

function condense(data: CategorySpending[]): CategorySpending[] {
  if (data.length <= MAX_SLICES) return data;
  const head = data.slice(0, MAX_SLICES - 1);
  const tail = data.slice(MAX_SLICES - 1);
  // Fold the tail's categories into an "Others" slice whose subs are the categories themselves.
  return [
    ...head,
    {
      category: "Others",
      amount: tail.reduce((sum, c) => sum + c.amount, 0),
      subs: tail.map((c) => ({ name: c.category, amount: c.amount })),
    },
  ];
}

const MAX_TOOLTIP_SUBS = 6;

function DonutTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { value: number; name: string; payload: CategorySpending }[];
}) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  const subs = entry.payload.subs ?? [];
  const shown = subs.slice(0, MAX_TOOLTIP_SUBS);
  const hiddenCount = subs.length - shown.length;

  return (
    <div className="min-w-[170px] rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
      <p className="text-xs text-[var(--text-muted)]">{entry.name}</p>
      <p className="amount mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
        {formatCurrency(entry.value)}
      </p>
      {shown.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-0.5 border-t border-[var(--border-hairline)] pt-1.5">
          {shown.map((sub) => (
            <li key={sub.name} className="flex items-center justify-between gap-4 text-xs">
              <span className="truncate text-[var(--text-secondary)]">{sub.name}</span>
              <span className="amount shrink-0 tabular-nums text-[var(--text-primary)]">
                {formatCurrency(sub.amount)}
              </span>
            </li>
          ))}
          {hiddenCount > 0 && (
            <li className="text-[10px] text-[var(--text-muted)]">+{hiddenCount} more</li>
          )}
        </ul>
      )}
    </div>
  );
}

export function BreakdownDonut({ title, data, palette, detailsHref }: BreakdownDonutProps) {
  const rows = condense(data);
  const total = data.reduce((sum, c) => sum + c.amount, 0);
  const colors = PALETTES[palette];

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {rows.length === 0 ? (
          <div className="flex h-[180px] items-center justify-center text-center text-sm text-[var(--text-muted)]">
            Nothing recorded this month.
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="relative h-[112px] w-[112px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={rows}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={36}
                    outerRadius={52}
                    paddingAngle={2}
                    cornerRadius={3}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {rows.map((entry, i) => (
                      <Cell key={entry.category} fill={colors[i % colors.length]} />
                    ))}
                  </Pie>
                  {/* The chart box is only 112px wide: let the tooltip escape it, and lift it
                      above the absolutely-positioned center "Total" label. */}
                  <Tooltip
                    content={<DonutTooltip />}
                    allowEscapeViewBox={{ x: true, y: true }}
                    wrapperStyle={{ zIndex: 30, outline: "none" }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] text-[var(--text-muted)]">Total</span>
                <span className="amount text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatCompactCurrency(total)}
                </span>
              </div>
            </div>

            <ul className="flex w-full flex-col gap-1.5">
              {rows.map((entry, i) => {
                const share = total > 0 ? Math.round((entry.amount / total) * 100) : 0;
                return (
                  <li key={entry.category} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--text-primary)]">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colors[i % colors.length] }} />
                      <span className="truncate">{entry.category}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                      <span className="amount">{formatCurrency(entry.amount)}</span>
                      <span className="ml-1.5 text-[var(--text-muted)]">{share}%</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {detailsHref && (
          <Link
            href={detailsHref}
            className="mt-3 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-[var(--series-1)] transition-colors hover:bg-[var(--gridline)]"
          >
            View Details
            <ArrowRight size={12} />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
