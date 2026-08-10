import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { NatureSplit } from "@/lib/finance";

export function EssentialDiscretionarySplit({ split }: { split: NatureSplit }) {
  const total = split.essential + split.discretionary;
  const essentialPct = total > 0 ? Math.round((split.essential / total) * 100) : 0;
  const discretionaryPct = total > 0 ? 100 - essentialPct : 0;

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Essential vs. Discretionary</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {total === 0 ? (
          <div className="flex h-32 items-center justify-center text-sm text-[var(--text-muted)]">Nothing recorded this period.</div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--gridline)]">
              <div style={{ width: `${essentialPct}%`, background: "var(--series-1)" }} />
              <div style={{ width: `${discretionaryPct}%`, background: "var(--series-8)" }} />
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--series-1)" }} />
                Essential
              </span>
              <span className="amount tabular-nums text-[var(--text-secondary)]">
                {formatCurrency(split.essential)} <span className="text-[var(--text-muted)]">· {essentialPct}%</span>
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--series-8)" }} />
                Discretionary
              </span>
              <span className="amount tabular-nums text-[var(--text-secondary)]">
                {formatCurrency(split.discretionary)} <span className="text-[var(--text-muted)]">· {discretionaryPct}%</span>
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
