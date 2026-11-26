"use client";

import { useMemo } from "react";
import { Banknote, CalendarRange, ReceiptText, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency, formatCurrencyPrecise } from "@/lib/format";
import { parseIsoDate } from "@/lib/payroll";
import { groupPayments, type Payment } from "@/lib/payroll-chart";
import { PayChart } from "./pay-chart";

function shortDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function monthYear(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/**
 * Twin Home Buyer, the previous job: read-only, straight from the
 * transactions (Income rows described "Twinhomebuyer" / "THB …"), in PHP as
 * it reached the account. `payments` null means the transactions couldn't be read.
 */
export function TwinHomeBuyer({ payments }: { payments: Payment[] | null }) {
  const stats = useMemo(() => {
    if (!payments || payments.length === 0) return null;
    const total = payments.reduce((s, p) => s + p.amount, 0);
    const months = groupPayments(payments, "month");
    const paidMonths = months.filter((m) => m.amount > 0);
    return {
      total,
      count: payments.length,
      first: payments[0].date,
      last: payments[payments.length - 1].date,
      monthly: total / paidMonths.length,
      months: months.length,
    };
  }, [payments]);

  if (payments === null) {
    return (
      <p className="rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 py-3 text-sm text-[var(--status-critical)]">
        Couldn&apos;t load transactions, so Twin Home Buyer&apos;s payments can&apos;t be shown.
      </p>
    );
  }
  if (!stats) {
    return (
      <p className="py-6 text-center text-sm text-[var(--text-muted)]">
        No Twin Home Buyer payments found in the transactions.
      </p>
    );
  }

  const newestFirst = [...payments].reverse();

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(4,120,87,0.5)] [background:linear-gradient(135deg,#10b981,#047857)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Total received</p>
            <Banknote size={16} className="text-white/70" />
          </div>
          <p className="amount mt-3 text-2xl font-bold tracking-tight">{formatCurrency(stats.total)}</p>
          <p className="mt-1 text-xs text-white/60">
            {stats.count} payment{stats.count === 1 ? "" : "s"}
          </p>
        </div>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Average month</p>
              <TrendingUp size={16} className="text-[var(--series-1)]" />
            </div>
            <p className="amount mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {formatCurrency(stats.monthly)}
            </p>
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
              {stats.months} months
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {monthYear(stats.first)} – {monthYear(stats.last)}
            </p>
          </CardContent>
        </Card>

        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(11,26,74,0.55)] [background:var(--hero-card-gradient)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Last payment</p>
            <ReceiptText size={16} className="text-white/70" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight">{shortDate(stats.last)}</p>
          <p className="mt-1 text-xs text-white/60">Previous job · ended</p>
        </div>
      </div>

      <PayChart payments={payments} format={formatCurrency} compact={formatCompactCurrency} />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ReceiptText size={16} className="text-[var(--series-1)]" />
            <CardTitle>Payments</CardTitle>
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
            From transactions
          </span>
        </CardHeader>
        <CardContent className="max-h-[480px] overflow-y-auto pt-2">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--surface-card)]">
              <tr className="border-b border-[var(--border-hairline)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <th className="pb-2 pr-3 font-medium">Date paid</th>
                <th className="pb-2 pr-3 font-medium">Description</th>
                <th className="pb-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {newestFirst.map((p, i) => (
                <tr key={`${p.date}-${i}`} className="border-b border-[var(--border-hairline)] last:border-0">
                  <td className="py-2 pr-3 whitespace-nowrap text-[var(--text-primary)]">{shortDate(p.date)}</td>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">{p.description}</td>
                  <td className="amount py-2 text-right font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatCurrencyPrecise(p.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
