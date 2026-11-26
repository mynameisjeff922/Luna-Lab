"use client";

import { useMemo } from "react";
import { ReceiptText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactCurrency, formatCurrency, formatCurrencyPrecise } from "@/lib/format";
import { groupPayments, type Payment } from "@/lib/payroll-chart";
import { EmployerCards, shortDate } from "./employer-cards";
import { PayChart } from "./pay-chart";

/**
 * Twin Home Buyer, the previous job: read-only, straight from the
 * transactions (Income rows described "Twinhomebuyer" / "THB …"), in PHP as
 * it reached the account. `payments` null means the transactions couldn't be read.
 */
export function TwinHomeBuyer({ payments }: { payments: Payment[] | null }) {
  const stats = useMemo(() => {
    if (!payments || payments.length === 0) return null;
    const total = payments.reduce((s, p) => s + p.amount, 0);
    const paidMonths = groupPayments(payments, "month").filter((m) => m.amount > 0);
    return {
      total,
      count: payments.length,
      first: payments[0].date,
      last: payments[payments.length - 1].date,
      monthly: total / paidMonths.length,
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
      <EmployerCards
        total={formatCurrency(stats.total)}
        totalSub={`${stats.count} payment${stats.count === 1 ? "" : "s"}`}
        monthly={formatCurrency(stats.monthly)}
        first={stats.first}
        last={stats.last}
        lastPayment={stats.last}
        lastPaymentSub="Previous job · all paid"
      />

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
