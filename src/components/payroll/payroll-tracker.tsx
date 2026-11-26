"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Check, Copy, Hourglass, Pencil, ReceiptText, Timer, Trash2, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUsd, formatUsdWhole } from "@/lib/invoice";
import { paymentsFromEntries } from "@/lib/payroll-chart";
import { PayChart } from "./pay-chart";
import {
  PAST_DUE_DAYS,
  averageDaysToPay,
  daysSinceInvoice,
  daysToPay,
  daysWorked,
  estimatedPayDate,
  formatDays,
  parseIsoDate,
  readLegacyEntries,
  toIsoDate,
  type PayrollEntry,
} from "@/lib/payroll";
import { cn } from "@/lib/utils";
import { todayInAppZone } from "@/lib/tasks";

const usdCompact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const formatUsdCompact = (value: number) => usdCompact.format(value);

const JSON_HEADERS = { "Content-Type": "application/json" };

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

/**
 * `initial` is the entries as the server read them, so the page arrives
 * filled in. null means the server read failed; the tracker then loads from
 * the API itself.
 */
export function PayrollTracker({ initial = null }: { initial?: PayrollEntry[] | null }) {
  const [loaded, setLoaded] = useState(initial !== null);
  const [entries, setEntries] = useState<PayrollEntry[]>(initial ?? []);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editingRateId, setEditingRateId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [legacy, setLegacy] = useState<PayrollEntry[] | null>(null);
  const [importing, setImporting] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/payroll");
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Couldn't load payroll entries.");
      return null;
    }
    const data = (await res.json()) as { entries: PayrollEntry[] };
    setEntries(data.entries);
    return data;
  }, []);

  useEffect(() => {
    (async () => {
      const data = initial ? { entries: initial } : await refresh();
      // Offer the import only when the table is empty, so it can't duplicate.
      if (data && data.entries.length === 0) {
        const found = readLegacyEntries();
        if (found.length > 0) setLegacy(found);
      }
      setLoaded(true);
    })();
  }, [initial, refresh]);

  /** Runs a write, re-syncing from the server on failure so the UI can't drift. */
  const write = useCallback(
    async (request: () => Promise<Response>) => {
      try {
        const res = await request();
        if (res.status === 401) {
          setNeedsAuth(true);
          setError("Sign in to save changes.");
          await refresh();
          return false;
        }
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          setError(data?.error ?? "Couldn't save that change.");
          await refresh();
          return false;
        }
        setNeedsAuth(false);
        setError(null);
        return true;
      } catch {
        setError("Couldn't reach the server — your change wasn't saved.");
        await refresh();
        return false;
      }
    },
    [refresh],
  );

  /** Optimistic local edit + persist. */
  const patchEntry = useCallback(
    (id: string, patch: Partial<PayrollEntry>) => {
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
      void write(() =>
        fetch("/api/payroll", { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ id, patch }) }),
      );
    },
    [write],
  );

  const importLegacy = async () => {
    if (!legacy || importing) return;
    setImporting(true);
    const ok = await write(() =>
      fetch("/api/payroll", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ entries: legacy }) }),
    );
    if (ok) {
      await refresh();
      // localStorage is deliberately left untouched as a fallback copy.
      setLegacy(null);
    }
    setImporting(false);
  };

  const payments = useMemo(() => paymentsFromEntries(entries), [entries]);

  const avgDays = useMemo(() => averageDaysToPay(entries), [entries]);
  // The Manila day, not the device's, so the server render and the phone count the same days.
  const today = todayInAppZone();

  const totals = useMemo(() => {
    const received = entries.filter((e) => e.paid).reduce((sum, e) => sum + e.amount, 0);
    const receivable = entries.filter((e) => !e.paid).reduce((sum, e) => sum + e.amount, 0);
    return { received, receivable, total: received + receivable, paidCount: entries.filter((e) => e.paid).length };
  }, [entries]);

  const togglePaid = (id: string) => {
    const entry = entries.find((e) => e.id === id);
    if (!entry) return;
    patchEntry(
      id,
      entry.paid ? { paid: false, datePaid: null } : { paid: true, datePaid: toIsoDate(new Date()) },
    );
  };

  const setDatePaid = (id: string, value: string) => patchEntry(id, { datePaid: value || null });

  const setLink = (id: string, value: string) => patchEntry(id, { link: value });

  const setRate = (id: string, value: number) => patchEntry(id, { rate: value });

  const setHoursPerDay = (id: string, value: number) => patchEntry(id, { hoursPerDay: value });

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    void write(() =>
      fetch("/api/payroll", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ id }) }),
    );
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
      {error && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href="/login?next=/dashboard/payroll" className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
        </div>
      )}

      {legacy && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 py-3 backdrop-blur">
          <Upload size={16} className="text-[var(--series-1)]" />
          <p className="min-w-0 flex-1 text-sm text-[var(--text-secondary)]">
            Found <span className="font-semibold text-[var(--text-primary)]">{legacy.length}</span> invoice
            {legacy.length === 1 ? "" : "s"} saved in this browser
            {legacy.filter((e) => e.paid).length > 0 && ` (${legacy.filter((e) => e.paid).length} paid)`}. Import them
            so they sync across devices?
          </p>
          <button
            onClick={importLegacy}
            disabled={importing}
            className="rounded-lg bg-[var(--series-1)] px-3.5 py-2 text-sm font-semibold text-white transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-md disabled:opacity-60"
          >
            {importing ? "Importing…" : "Import"}
          </button>
          <button
            onClick={() => setLegacy(null)}
            className="rounded-lg px-2.5 py-2 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            Not now
          </button>
        </div>
      )}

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

      <PayChart payments={payments} format={formatUsd} compact={formatUsdCompact} />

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
                // Unpaid: how long it has been waiting so far.
                const waiting = entry.paid ? null : daysSinceInvoice(entry, today);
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
                          aria-label={`Invoice link for ${entry.week}`}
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
                            aria-label={`Hourly rate for ${entry.week}`}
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
                            aria-label={`Hours per day for ${entry.week}`}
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
                          aria-label={`Date paid for ${entry.week}`}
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
                        aria-label={`Paid: ${entry.week}`}
                        type="checkbox"
                        checked={entry.paid}
                        onChange={() => togglePaid(entry.id)}
                        className="h-4 w-4 cursor-pointer accent-emerald-600"
                      />
                    </td>
                    <td
                      className="py-2.5 pr-2 text-center tabular-nums text-[var(--text-secondary)]"
                      title={
                        waiting !== null
                          ? `${waiting} day${waiting === 1 ? "" : "s"} since the invoice date${avgDays !== null ? ` · usually paid in ~${Math.round(avgDays)}` : ""}`
                          : undefined
                      }
                    >
                      {waiting !== null ? (
                        <span
                          className={cn(
                            "inline-flex flex-col items-center leading-tight",
                            waiting > PAST_DUE_DAYS ? "text-[var(--status-critical)]" : "text-amber-700",
                          )}
                        >
                          <span className="font-semibold">{waiting}</span>
                          <span className="text-[10px] font-medium uppercase tracking-wide opacity-80">so far</span>
                        </span>
                      ) : (
                        (days ?? "")
                      )}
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
