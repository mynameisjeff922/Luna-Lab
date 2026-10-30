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

const CARD_HOLDER = "Jeff Placido";

function ChipGraphic() {
  return (
    <div aria-hidden className="h-9 w-12 shrink-0 rounded-md bg-[linear-gradient(135deg,#f5e2a0,#d9b25a)] p-1 shadow-sm">
      <div className="grid h-full w-full grid-cols-3 grid-rows-3 rounded-sm border border-black/20">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="border-[0.5px] border-black/15" />
        ))}
      </div>
    </div>
  );
}

/** The four arcs of a contactless card. */
function ContactlessMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 9.5a7 7 0 0 1 0 5" />
      <path d="M10 7a12 12 0 0 1 0 10" />
      <path d="M14 4.5a17 17 0 0 1 0 15" />
      <path d="M18 2.5a21 21 0 0 1 0 19" />
    </svg>
  );
}

/** A rounded hexagon, standing where a bank's logo would. */
function CardMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 2.5 20.5 7.3v9.4L12 21.5l-8.500-4.800V7.300z" />
    </svg>
  );
}

/** Faint continents behind the card, like the map printed on a bank card. */
function WorldMap() {
  return (
    <svg aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full text-white/10" fill="currentColor">
      <path d="M38 52c18-14 52-20 78-12 12 4 10 14 0 18-6 3-4 10-12 16-8 6-12 14-22 12-8-2-10-10-20-14-14-6-30-12-24-20z" />
      <path d="M92 104c12-4 26 2 30 14 4 12-6 22-10 34-3 8-8 16-14 12-6-4-2-16-6-26-3-8-12-30 0-34z" />
      <path d="M186 44c12-8 34-10 46-4 8 4 4 12-4 14-8 2-6 10-16 12-12 2-34-14-26-22z" />
      <path d="M194 82c16-6 38-2 46 8 8 10 0 20-6 32-5 10-10 22-20 20-10-2-10-18-16-28-6-10-16-28-4-32z" />
      <path d="M244 40c26-12 72-14 102-2 14 6 10 16-2 22-10 5-14 16-28 20-12 3-16 14-26 10-10-4-4-16-16-20-14-5-46-18-30-30z" />
      <path d="M322 130c10-6 30-4 34 6 3 8-8 14-20 14-10 0-22-14-14-20z" />
    </svg>
  );
}

export function NetWorthCard({ netWorth, changePct, prevMonthLabel, scheduled = 0 }: NetWorthCardProps) {
  const up = changePct != null && changePct >= 0;

  return (
    <div className="relative flex min-h-[200px] flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-[0_16px_32px_-12px_rgba(11,26,74,0.45)] [background:var(--bank-card-gradient)] [text-shadow:0_1px_2px_rgb(0_0_0/0.3)]">
      <WorldMap />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <CardMark />
          <p className="text-base font-bold tracking-tight">
            Total <span className="font-medium">net worth</span>
          </p>
        </div>
        <ChipGraphic />
      </div>

      <div className="relative mt-2 flex items-center gap-2">
        <ContactlessMark />
        <p className="amount text-[30px] font-semibold leading-tight tracking-tight">{formatCurrency(netWorth)}</p>
        <PrivacyToggle />
      </div>

      <div className="relative mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-white/80">
            Across all assets
            {scheduled > 0 && (
              <>
                {" · "}
                <span className="amount">{formatCurrency(scheduled)}</span> still to pay
              </>
            )}
          </p>
          <p className="mt-1.5 text-sm font-semibold uppercase tracking-[0.08em]">{CARD_HOLDER}</p>
          {changePct != null ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
              {up ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
              <span>
                {up ? "+" : ""}
                {changePct.toFixed(1)}%
              </span>
              <span className="text-xs text-white/70">vs {prevMonthLabel}</span>
            </p>
          ) : (
            <p className="mt-1 text-xs text-white/70">No prior month to compare</p>
          )}
        </div>
        <div aria-hidden className="flex shrink-0">
          <span className="h-8 w-8 rounded-full bg-[#eb001b]/90" />
          <span className="-ml-3 h-8 w-8 rounded-full bg-[#f79e1b]/90" />
        </div>
      </div>
    </div>
  );
}
