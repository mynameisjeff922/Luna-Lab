"use client";

import { useEffect, useMemo, useState } from "react";
import { Banknote, Check, Copy, Hourglass, Pencil, ReceiptText, Timer, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUsdWhole } from "@/lib/invoice";
import {
  averageDaysToPay,
  daysToPay,
  daysWorked,
  estimatedPayDate,
  formatDays,
  loadPayrollEntries,
  parseIsoDate,
  savePayrollEntries,
  toIsoDate,
  type PayrollEntry,
} from "@/lib/payroll";
import { cn } from "@/lib/utils";

function formatShortDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function linkFileName(link: string): string {
  try {
    const decoded = decodeURIComponent(link);
    return decoded.slice(decoded.lastIndexOf("/") + 1) || decoded;
  } catch {
    return link;
  }
}

export function PayrollTracker() {
  const [loaded, setLoaded] = useState(false);
  const [entries, setEntries] = useState<PayrollEntry[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editingRateId, setEditingRateId] = useState<string | null>(null);

  useEffect(() => {
    setEntries(loadPayrollEntries());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) savePayrollEntries(entries);
  }, [entries, loaded]);

  const avgDays = useMemo(() => averageDaysToPay(entries), [entries]);

  const totals = useMemo(() => {
    const received = entries.filter((e) => e.paid).reduce((sum, e) => sum + e.amount, 0);
    const receivable = entries.filter((e) => !e.paid).reduce((sum, e) => sum + e.amount, 0);
    return { received, receivable, total: received + receivable, paidCount: entries.filter((e) => e.paid).length };
  }, [entries]);

  const togglePaid = (id: string) => {
    setEntries((prev) =>
      prev.map((e) =>
        e.id === id
          ? e.paid
            ? { ...e, paid: false, datePaid: null }
            : { ...e, paid: true, datePaid: toIsoDate(new Date()) }
          : e,
      ),
    );
  };

  const setDatePaid = (id: string, value: string) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, datePaid: value || null } : e)));
  };

  const setLink = (id: string, value: string) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, link: value } : e)));
  };

  const setRate = (id: string, value: number) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, rate: value } : e)));
  };

  const setHoursPerDay = (id: string, value: number) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, hoursPerDay: value } : e)));
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const copyLink = async (entry: PayrollEntry) => {
    try {
      await navigator.clipboard.writeText(entry.link);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 1500);
    } catch {
      // Clipboard unavailable — nothing to do.
    }
  };

  if (!loaded) return null;

  return (
    <div className="flex flex-col gap-4">
      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(4,120,87,0.5)] [background:linear-gradient(135deg,#10b981,#047857)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Total received</p>
            <Banknote size={16} className="text-white/70" />
          </div>
          <p className="amount mt-3 text-2xl font-bold tracking-tight">{formatUsdWhole(totals.received)}</p>
          <p className="mt-1 text-xs text-white/60">{totals.paidCount} paid invoice{totals.paidCount === 1 ? "" : "s"}</p>
        </div>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Receivable</p>
              <Hourglass size={16} className="text-amber-500" />
            </div>
            <p className="amount mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {formatUsdWhole(totals.receivable)}
            </p>
            <span className="mt-3 inline-block rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700">
              {entries.length - totals.paidCount} awaiting payment
            </span>
          </CardContent>
        </Card>

        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(11,26,74,0.55)] [background:var(--hero-card-gradient)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Total pay</p>
            <ReceiptText size={16} className="text-white/70" />
          </div>
          <p className="amount mt-3 text-2xl font-bold tracking-tight">{formatUsdWhole(totals.total)}</p>
          <p className="mt-1 text-xs text-white/60">Received + receivable</p>
        </div>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Avg days to get paid</p>
              <Timer size={16} className="text-[var(--series-1)]" />
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {avgDays === null ? "—" : `~${Math.round(avgDays)} days`}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Rolling last 4 payments, excl. first two</p>
          </CardContent>
        </Card>
      </div>

      {/* Invoice table */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ReceiptText size={16} className="text-[var(--series-1)]" />
            <CardTitle>Submitted invoices</CardTitle>
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
            {totals.paidCount} of {entries.length} paid
          </span>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-2">
          <table className="w-full min-w-[920px] text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <th className="pb-2 pr-3 text-center font-medium">#</th>
                <th className="pb-2 pr-3 font-medium">Invoice date</th>
                <th className="pb-2 pr-3 font-medium">Payroll week</th>
                <th className="pb-2 pr-3 font-medium">Link</th>
                <th className="pb-2 pr-3 text-center font-medium">Amount</th>
                <th className="pb-2 pr-3 text-center font-medium">Days worked</th>
                <th className="pb-2 pr-3 font-medium">Date paid</th>
                <th className="pb-2 pr-3 text-center font-medium">Paid</th>
                <th className="pb-2 pr-2 text-center font-medium">Days to pay</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const days = daysToPay(entry);
                const estimate = estimatedPayDate(entry, avgDays);
                const worked = daysWorked(entry);
                return (
                  <tr key={entry.id} className="border-b border-[var(--border-hairline)] last:border-0">
                    <td className="py-2.5 pr-3 text-center font-medium tabular-nums text-[var(--text-secondary)]">{entry.number}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--text-primary)]">
                      {formatShortDate(entry.invoiceDate)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--text-secondary)]">{entry.week}</td>
                    <td className="max-w-[240px] py-2.5 pr-3">
                      {editingLinkId === entry.id ? (
                        <input
                          autoFocus
                          defaultValue={entry.link}
                          onBlur={(e) => {
                            setLink(entry.id, e.target.value.trim());
                            setEditingLinkId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setEditingLinkId(null);
                          }}
                          className="w-full rounded-md border border-[var(--border-hairline-strong)] px-2 py-1 text-xs outline-none focus:border-[var(--series-1)]"
                        />
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs text-[var(--text-secondary)]" title={entry.link}>
                            {linkFileName(entry.link)}
                          </span>
                          <button
                            onClick={() => copyLink(entry)}
                            title="Copy file path"
                            className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-blue-50 hover:text-[var(--series-1)]"
                          >
                            {copiedId === entry.id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                          </button>
                          <button
                            onClick={() => setEditingLinkId(entry.id)}
                            title="Edit file path"
                            className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-blue-50 hover:text-[var(--series-1)]"
                          >
                            <Pencil size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="amount py-2.5 pr-3 text-center font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatUsdWhole(entry.amount)}
                    </td>
                    <td className="py-2.5 pr-3 text-center tabular-nums text-[var(--text-secondary)]">
                      {editingRateId === entry.id ? (
                        <div className="flex items-center justify-center gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            defaultValue={entry.rate || ""}
                            placeholder="$/hr"
                            title="Rate, USD per hour"
                            autoFocus
                            onBlur={(e) => setRate(entry.id, Number(e.target.value) || 0)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") setEditingRateId(null);
                            }}
                            className="w-14 rounded-md border border-[var(--border-hairline-strong)] px-1 py-0.5 text-center text-xs outline-none focus:border-[var(--series-1)]"
                          />
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            defaultValue={entry.hoursPerDay || ""}
                            placeholder="hrs/day"
                            title="Hours worked per day"
                            onBlur={(e) => setHoursPerDay(entry.id, Number(e.target.value) || 0)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") setEditingRateId(null);
                            }}
                            className="w-14 rounded-md border border-[var(--border-hairline-strong)] px-1 py-0.5 text-center text-xs outline-none focus:border-[var(--series-1)]"
                          />
                          <button
                            onClick={() => setEditingRateId(null)}
                            title="Done"
                            className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-blue-50 hover:text-[var(--series-1)]"
                          >
                            <Check size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1" title="Amount ÷ rate ÷ hours per day">
                          {worked !== null ? (
                            <span>{formatDays(worked)}</span>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">—</span>
                          )}
                          <button
                            onClick={() => setEditingRateId(entry.id)}
                            title="Edit rate / hours per day"
                            className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-blue-50 hover:text-[var(--series-1)]"
                          >
                            <Pencil size={11} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {entry.paid ? (
                        <input
                          type="date"
                          value={entry.datePaid ?? ""}
                          onChange={(e) => setDatePaid(entry.id, e.target.value)}
                          className="rounded-md border border-transparent px-1 py-0.5 text-sm text-[var(--text-primary)] outline-none hover:border-[var(--border-hairline-strong)] focus:border-[var(--series-1)]"
                        />
                      ) : estimate ? (
                        <span className="text-xs italic text-amber-600" title="Estimated from average days to get paid">
                          ≈ {estimate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-center">
                      <input
                        type="checkbox"
                        checked={entry.paid}
                        onChange={() => togglePaid(entry.id)}
                        className="h-4 w-4 cursor-pointer accent-emerald-600"
                      />
                    </td>
                    <td
                      className={cn(
                        "py-2.5 pr-2 text-center tabular-nums",
                        days === null ? "text-xs italic text-[var(--text-muted)]" : "text-[var(--text-secondary)]",
                      )}
                    >
                      {days !== null ? days : avgDays !== null && !entry.paid ? `~${Math.round(avgDays)}` : ""}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => removeEntry(entry.id)}
                        title="Remove entry"
                        className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {entries.length === 0 && (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              No invoices tracked yet — generate one from the Invoice Generator and add it here.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
