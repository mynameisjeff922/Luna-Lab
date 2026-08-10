import { TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CategoryChange } from "@/lib/finance";
import { cn } from "@/lib/utils";

/** Ranked by magnitude of change (up or down) — answers "what's getting worse or better?". */
export function ExpenseChangesList({ changes }: { changes: CategoryChange[] }) {
  const ranked = changes
    .filter((c) => c.pct !== null)
    .sort((a, b) => Math.abs(b.pct as number) - Math.abs(a.pct as number))
    .slice(0, 5);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Expense Changes</CardTitle>
        <span className="text-xs text-[var(--text-muted)]">vs 3 months ago</span>
      </CardHeader>
      <CardContent className="pt-2">
        {ranked.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-sm text-[var(--text-muted)]">Not enough history yet.</div>
        ) : (
          <ul className="flex flex-col gap-3">
            {ranked.map((c) => {
              const up = (c.pct as number) >= 0;
              return (
                <li key={c.category} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">{c.category}</span>
                  <span
                    className={cn(
                      "flex shrink-0 items-center gap-1 font-semibold tabular-nums",
                      up ? "text-[var(--status-critical)]" : "text-[var(--status-good-text)]",
                    )}
                  >
                    {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                    {up ? "+" : ""}
                    {Math.round(c.pct as number)}%
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
