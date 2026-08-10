"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { formatCurrency } from "@/lib/format";

interface GrowthPoint {
  label: string;
  value: number;
}

function GrowthTooltip({ active, payload }: { active?: boolean; payload?: { value: number; payload: GrowthPoint }[] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-hairline-strong)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card-hover)]">
      <p className="text-xs text-[var(--text-muted)]">{point.label}</p>
      <p className="amount mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(point.value)}</p>
    </div>
  );
}

/** Small bar chart — just enough to see the shape of the last few months, no Y axis clutter. */
export function GrowthChart({ data, color }: { data: GrowthPoint[]; color: string }) {
  return (
    <div className="h-24 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
          <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip content={<GrowthTooltip />} cursor={{ fill: "var(--gridline)" }} />
          <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
