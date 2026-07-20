import type { LucideIcon } from "lucide-react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: "good" | "critical" | "accent";
  /** Percent change vs the previous month; null hides the delta row. */
  changePct: number | null;
  prevMonthLabel: string;
  /** Whether an increase is a good thing (income: yes, expense: no). */
  upIsGood: boolean;
}

const TONE_BADGE: Record<StatCardProps["tone"], string> = {
  good: "bg-[color-mix(in_srgb,var(--status-good)_12%,transparent)] text-[var(--status-good-text)]",
  critical: "bg-[color-mix(in_srgb,var(--status-critical)_10%,transparent)] text-[var(--status-critical)]",
  accent: "bg-[color-mix(in_srgb,var(--series-1)_12%,transparent)] text-[var(--series-1)]",
};

export function StatCard({ label, value, icon: Icon, tone, changePct, prevMonthLabel, upIsGood }: StatCardProps) {
  const up = changePct != null && changePct >= 0;
  const good = changePct != null && up === upIsGood;

  return (
    <Card className="flex flex-col justify-between p-5">
      <div className="flex items-center gap-3">
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONE_BADGE[tone])}>
          <Icon size={18} strokeWidth={2.25} />
        </div>
        <p className="text-sm font-medium text-[var(--text-secondary)]">{label}</p>
      </div>

      <p className="amount mt-3 truncate text-[26px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
        {value}
      </p>

      <div className="mt-2 flex items-center gap-1.5 text-xs">
        {changePct != null ? (
          <>
            {up ? (
              <TrendingUp size={13} className={good ? "text-[var(--status-good-text)]" : "text-[var(--status-critical)]"} />
            ) : (
              <TrendingDown size={13} className={good ? "text-[var(--status-good-text)]" : "text-[var(--status-critical)]"} />
            )}
            <span className={cn("font-semibold", good ? "text-[var(--status-good-text)]" : "text-[var(--status-critical)]")}>
              {up ? "+" : ""}
              {changePct.toFixed(1)}%
            </span>
            <span className="text-[var(--text-muted)]">vs {prevMonthLabel}</span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No prior month to compare</span>
        )}
      </div>
    </Card>
  );
}
