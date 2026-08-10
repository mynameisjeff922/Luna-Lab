"use client";

import { Line, LineChart, ResponsiveContainer } from "recharts";

/**
 * Split out from StatCard because Recharts needs a client boundary. StatCard
 * itself stays a plain server-renderable function (it's given `icon` as a raw
 * component reference from server pages, which can't cross a client boundary
 * as a prop) — it just renders this client component as a normal JSX child.
 */
export function StatSparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="h-10 w-20 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
