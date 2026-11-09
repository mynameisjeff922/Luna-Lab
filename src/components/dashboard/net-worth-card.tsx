import { TrendingDown, TrendingUp } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { PrivacyToggle } from "@/components/dashboard/privacy";

interface NetWorthCardProps {
  netWorth: number;
  changePct: number | null;
  prevMonthLabel: string;
  /** Spent but not yet paid (future paid dates) — left out of `netWorth`. 0 hides the line. */
  scheduled?: number;
}

function ChipGraphic() {
  return (
    <div className="h-8 w-11 rounded-md bg-[linear-gradient(135deg,#f5d76e,#e3b23c)] p-1">
      <div className="grid h-full w-full grid-cols-2 gap-px rounded-sm border border-black/15">
        <div className="border-r border-black/15" />
        <div className="border-b border-black/15" />
      </div>
    </div>
  );
}

export function NetWorthCard({ netWorth, changePct, prevMonthLabel, scheduled = 0 }: NetWorthCardProps) {
  const up = changePct != null && changePct >= 0;

  return (
    <div data-card className="relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-[0_16px_32px_-12px_rgba(11,26,74,0.45)] [background:var(--hero-card-gradient)]">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/5"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-28 top-6 h-56 w-56 rounded-full bg-white/5"
      />

      <div className="relative flex items-start justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">Total net worth</p>
        <ChipGraphic />
      </div>

      <div className="relative mt-3">
        <div className="flex items-center gap-2.5">
          <p className="amount text-[32px] font-semibold leading-tight tracking-tight">{formatCurrency(netWorth)}</p>
          <PrivacyToggle />
        </div>
        <p className="mt-1 text-xs text-white/60">
          Across all assets
          {scheduled > 0 && (
            <>
              {" · "}
              <span className="amount">{formatCurrency(scheduled)}</span> still to pay
            </>
          )}
        </p>
      </div>

      <div className="relative mt-4 flex items-end justify-between">
        {changePct != null ? (
          <span className="flex items-center gap-1.5 text-sm font-medium">
            {up ? (
              <TrendingUp size={15} className="text-emerald-300" />
            ) : (
              <TrendingDown size={15} className="text-red-300" />
            )}
            <span className={up ? "text-emerald-300" : "text-red-300"}>
              {up ? "+" : ""}
              {changePct.toFixed(1)}%
            </span>
            <span className="text-xs text-white/50">vs {prevMonthLabel}</span>
          </span>
        ) : (
          <span className="text-xs text-white/50">No prior month to compare</span>
        )}
        <div aria-hidden className="flex">
          <span className="h-6 w-6 rounded-full bg-[#eb001b]/85" />
          <span className="-ml-2.5 h-6 w-6 rounded-full bg-[#f79e1b]/85" />
        </div>
      </div>
    </div>
  );
}
