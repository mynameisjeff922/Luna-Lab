import { TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GrowthChart } from "./growth-chart";

interface GrowthCardProps {
  title: string;
  changePct: number | null;
  prevMonthLabel: string;
  consecutiveMonths: number;
  color: string;
  data: { label: string; value: number }[];
}

export function GrowthCard({ title, changePct, prevMonthLabel, consecutiveMonths, color, data }: GrowthCardProps) {
  const up = changePct != null && changePct >= 0;
  const summary =
    consecutiveMonths >= 2
      ? `Trending ${up ? "up" : "down"} for ${consecutiveMonths} consecutive months.`
      : changePct == null
        ? "Not enough history to show a trend yet."
        : up
          ? "Up from last month, but not yet a multi-month trend."
          : "Down from last month, but not yet a multi-month trend.";

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {changePct != null && (
          <p className="flex items-center gap-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {up ? (
              <TrendingUp size={20} className="text-[var(--status-good-text)]" />
            ) : (
              <TrendingDown size={20} className="text-[var(--status-critical)]" />
            )}
            <span className={up ? "text-[var(--status-good-text)]" : "text-[var(--status-critical)]"}>
              {up ? "+" : ""}
              {changePct.toFixed(1)}%
            </span>
          </p>
        )}
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">vs {prevMonthLabel}</p>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{summary}</p>
        <div className="mt-3">
          <GrowthChart data={data} color={color} />
        </div>
      </CardContent>
    </Card>
  );
}
