import type { LucideIcon } from "lucide-react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Insight } from "@/lib/finance";
import { cn } from "@/lib/utils";

const TONE_ICON: Record<Insight["tone"], LucideIcon> = {
  positive: CheckCircle2,
  neutral: Info,
  warning: AlertTriangle,
};

const TONE_STYLE: Record<Insight["tone"], string> = {
  positive: "bg-[color-mix(in_srgb,var(--status-good)_12%,transparent)] text-[var(--status-good-text)]",
  neutral: "bg-[color-mix(in_srgb,var(--series-1)_12%,transparent)] text-[var(--series-1)]",
  warning: "bg-[color-mix(in_srgb,var(--status-warning)_16%,transparent)] text-[#9a6b00]",
};

/**
 * One reusable list card for both "observations" (Top Insights) and
 * "actions" (Opportunities) — the same shape, just different data and title,
 * so we don't maintain two near-identical components.
 */
export function InsightListCard({
  title,
  icon: HeaderIcon,
  items,
  emptyLabel,
}: {
  title: string;
  icon: LucideIcon;
  items: Insight[];
  emptyLabel: string;
}) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HeaderIcon size={15} className="text-[var(--text-muted)]" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {items.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-center text-sm text-[var(--text-muted)]">
            {emptyLabel}
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item, i) => {
              const ItemIcon = TONE_ICON[item.tone];
              return (
                <li key={i} className="flex items-start gap-2.5">
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", TONE_STYLE[item.tone])}>
                    <ItemIcon size={13} strokeWidth={2.25} />
                  </span>
                  <p className="text-sm leading-snug text-[var(--text-secondary)]">{item.text}</p>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
