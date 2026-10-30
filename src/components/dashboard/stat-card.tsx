import type { LucideIcon } from "lucide-react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { StatSparkline } from "./stat-sparkline";

type Tone = "good" | "critical" | "accent" | "info";

interface StatCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: Tone;
  /** Percent change vs the previous month; null hides the delta row. */
  changePct: number | null;
  prevMonthLabel: string;
  /** Whether an increase is a good thing (income: yes, expense: no). */
  upIsGood: boolean;
  /** Optional trailing mini trend line — last N values, oldest first. Omit for the plain card. */
  sparkline?: number[];
  /**
   * Unit shown after the delta number. Default "%" treats changePct as a percent
   * change of the value. Pass "pts" (and a raw point difference, not a % change)
   * for values that are themselves already a percentage, like Savings Rate —
   * "2.8 pts" is correct there; "2.8%" would misleadingly read as a % of a %.
   */
  deltaSuffix?: string;
}

const TONE_BADGE: Record<Tone, string> = {
  good: "bg-[color-mix(in_srgb,var(--status-good)_12%,transparent)] text-[var(--status-good-text)]",
  critical: "bg-[color-mix(in_srgb,var(--status-critical)_10%,transparent)] text-[var(--status-critical)]",
  accent: "bg-[color-mix(in_srgb,var(--series-1)_12%,transparent)] text-[var(--series-1)]",
  info: "bg-[color-mix(in_srgb,var(--series-5)_12%,transparent)] text-[var(--series-5)]",
};

const TONE_LINE: Record<Tone, string> = {
  good: "var(--status-good-text)",
  critical: "var(--status-critical)",
  accent: "var(--series-1)",
  info: "var(--series-5)",
};

export function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  changePct,
  prevMonthLabel,
  upIsGood,
  sparkline,
  deltaSuffix = "%",
}: StatCardProps) {
  const up = changePct != null && changePct >= 0;
  const good = changePct != null && up === upIsGood;

  return (
    <Card className="flex flex-col justify-between p-5">
      <div className="flex items-center gap-3">
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONE_BADGE[tone])}>
          <Icon size={18} strokeWidth={2.25} />
        </div>
        <p className="min-w-0 text-sm font-medium text-[var(--text-secondary)]">{label}</p>
        {sparkline && (
          <div className="ml-auto shrink-0">
            <StatSparkline values={sparkline} color={TONE_LINE[tone]} />
          </div>
        )}
      </div>

      {/* The amount gets the card's full width: a YTD or all-time total must never be cut off. */}
      <p className="amount mt-3 text-[26px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">{value}</p>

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
              {changePct.toFixed(1)}
              {deltaSuffix === "pts" ? " pts" : deltaSuffix}
            </span>
            <span className="text-[var(--text-muted)]">vs {prevMonthLabel}</span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">Nothing earlier to compare</span>
        )}
      </div>
    </Card>
  );
}
