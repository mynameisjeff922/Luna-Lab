import { Bitcoin, Landmark, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { AssetBalance } from "@/lib/finance";

const SERIES_VARS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-5)",
  "var(--series-8)",
  "var(--series-7)",
  "var(--series-4)",
  "var(--series-6)",
];

function iconFor(asset: string): LucideIcon {
  const name = asset.toLowerCase();
  if (name.includes("cash")) return Wallet;
  if (name.includes("crypto") || name.includes("bitcoin")) return Bitcoin;
  return Landmark;
}

/** Sits inside a Card, which it shares with the budgets. */
export function AssetsList({ assets }: { assets: AssetBalance[] }) {
  const positiveTotal = assets.reduce((sum, a) => sum + Math.max(a.balance, 0), 0);

  return (
    <>
      <CardHeader>
        <CardTitle>Assets breakdown</CardTitle>
      </CardHeader>
      <CardContent>
        {assets.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">No assets yet.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {assets.map((entry, i) => {
              const Icon = iconFor(entry.asset);
              const color = SERIES_VARS[i % SERIES_VARS.length];
              const share = positiveTotal > 0 ? Math.round((Math.max(entry.balance, 0) / positiveTotal) * 100) : 0;
              return (
                <li key={entry.asset} className="flex items-center gap-3 text-sm">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
                  >
                    <Icon size={15} strokeWidth={2.25} />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{entry.asset}</span>
                  <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                    <span className="amount">{formatCurrency(entry.balance)}</span>
                    <span className="ml-1.5 text-xs text-[var(--text-muted)]">{share}%</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </>
  );
}
