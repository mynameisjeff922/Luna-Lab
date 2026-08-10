import { HelpCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { SavingsOpportunity } from "@/lib/finance";

/**
 * Categories currently spending above their own trailing average — the most
 * important section per the original spec. Every number here is this user's
 * own history, never a generic budgeting rule.
 */
export function SavingsOpportunitiesCard({ opportunities }: { opportunities: SavingsOpportunity[] }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Savings Opportunities</CardTitle>
        <span
          title="Categories spending above their own trailing average (the months before this one, excluding it). The amount is simply current minus that average — not a generic budget rule."
          className="text-[var(--text-muted)]"
        >
          <HelpCircle size={15} />
        </span>
      </CardHeader>
      <CardContent className="pt-2">
        {opportunities.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-center text-sm text-[var(--text-muted)]">
            No category is currently spending above its own average.
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {opportunities.map((o) => (
              <li key={o.category} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">{o.category}</p>
                  <p className="text-xs text-[var(--text-muted)]">Potential improvement</p>
                </div>
                <span className="amount shrink-0 text-sm font-semibold tabular-nums text-[var(--status-critical)]">
                  {formatCurrency(o.potentialSavings)}/mo
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
