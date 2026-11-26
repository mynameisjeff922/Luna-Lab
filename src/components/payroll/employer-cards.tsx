import type { ReactNode } from "react";
import { Banknote, CalendarRange, ReceiptText, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { parseIsoDate } from "@/lib/payroll";

export function shortDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function monthYear(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** Calendar months from `first` to `last`, both counted. */
export function monthSpan(first: string, last: string): number {
  const [y0, m0] = first.split("-").map(Number);
  const [y1, m1] = last.split("-").map(Number);
  return (y1 - y0) * 12 + (m1 - m0) + 1;
}

/**
 * The four cards a finished job gets on the Payroll page (Twin Home Buyer,
 * and PITC since the layoff): total received, average month, how long it
 * ran, and the last payment. Values arrive formatted so either currency fits.
 */
export function EmployerCards({
  total,
  totalSub,
  monthly,
  first,
  last,
  lastPayment,
  lastPaymentSub,
}: {
  total: string;
  totalSub: ReactNode;
  monthly: string;
  /** yyyy-mm-dd: first and last day of the job as the records show it. */
  first: string;
  last: string;
  lastPayment: string | null;
  lastPaymentSub: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(4,120,87,0.5)] [background:linear-gradient(135deg,#10b981,#047857)]">
        <div className="flex items-start justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Total received</p>
          <Banknote size={16} className="text-white/70" />
        </div>
        <p className="amount mt-3 text-2xl font-bold tracking-tight">{total}</p>
        <div className="mt-1 text-xs text-white/70">{totalSub}</div>
      </div>

      <Card>
        <CardContent className="pt-5">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Average month</p>
            <TrendingUp size={16} className="text-[var(--series-1)]" />
          </div>
          <p className="amount mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">{monthly}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Across months with pay</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Employed</p>
            <CalendarRange size={16} className="text-[var(--series-1)]" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {monthSpan(first, last)} months
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {monthYear(first)} – {monthYear(last)}
          </p>
        </CardContent>
      </Card>

      <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(11,26,74,0.55)] [background:var(--hero-card-gradient)]">
        <div className="flex items-start justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Last payment</p>
          <ReceiptText size={16} className="text-white/70" />
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight">{lastPayment ? shortDate(lastPayment) : "—"}</p>
        <div className="mt-1 text-xs text-white/70">{lastPaymentSub}</div>
      </div>
    </div>
  );
}
