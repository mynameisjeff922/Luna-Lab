"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LandBoardData } from "@/lib/land-server";
import { Banknote, CalendarDays, Check, FileText, Plus, ReceiptText, Trash2, Upload, Wallet } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DEFAULT_PAID,
  LEGACY_EXPENSES_KEY,
  LEGACY_PAID_KEY,
  PAYABLE_TOTAL,
  SCHEDULE,
  SEED_EXPENSES,
  isValidExpense,
  isValidPaidMap,
  type OtherExpense,
} from "@/lib/land";
import { parseIsoDate } from "@/lib/payroll";
import { todayInAppZone } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const JSON_HEADERS = { "Content-Type": "application/json" };

/** Land data still in this browser's localStorage from before the Supabase move. */
function readLegacyData(): { paid: Record<string, boolean> | null; expenses: OtherExpense[] } | null {
  try {
    let paid: Record<string, boolean> | null = null;
    const rawPaid = window.localStorage.getItem(LEGACY_PAID_KEY);
    if (rawPaid) {
      const parsed: unknown = JSON.parse(rawPaid);
      if (isValidPaidMap(parsed)) paid = parsed;
    }

    let expenses: OtherExpense[] = [];
    const rawExp = window.localStorage.getItem(LEGACY_EXPENSES_KEY);
    if (rawExp) {
      const parsed: unknown = JSON.parse(rawExp);
      if (Array.isArray(parsed)) expenses = parsed.filter(isValidExpense);
    }

    if (!paid && expenses.length === 0) return null;
    return { paid, expenses };
  } catch {
    return null;
  }
}

function daysUntil(due: Date): number {
  // The app's Manila day, not the device's: the page is rendered on the
  // server too (UTC on Vercel), and both must agree on what "today" is.
  const today = todayInAppZone();
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const b = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

function DueBadge({ due }: { due: Date }) {
  const days = daysUntil(due);
  let cls = "bg-slate-100 text-slate-600";
  let label = `Due in ${days} days`;
  if (days < 0) {
    cls = "bg-red-100 text-red-700";
    label = `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`;
  } else if (days === 0) {
    cls = "bg-red-100 text-red-700";
    label = "Due today";
  } else if (days <= 7) {
    cls = "bg-red-50 text-red-600";
  } else if (days <= 30) {
    cls = "bg-amber-50 text-amber-700";
  }
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums", cls)}>
      {label}
    </span>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-28 w-28">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e5efe9" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#047857"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-bold tabular-nums text-[var(--text-primary)]">{Math.round(pct)}%</span>
        <span className="text-[10px] text-[var(--text-muted)]">Progress</span>
      </div>
    </div>
  );
}

/**
 * `initial` is the board as the server read it, so the page arrives filled in.
 * null means the server read failed; the board then loads from the API itself.
 */
export function LandPayments({ initial = null }: { initial?: LandBoardData | null }) {
  // Nothing saved server-side yet: show the default schedule state rather
  // than an all-unpaid board. The first toggle persists the whole map.
  const [paid, setPaid] = useState<Record<string, boolean>>(() =>
    initial && Object.keys(initial.paid).length > 0 ? initial.paid : DEFAULT_PAID,
  );
  const [expenses, setExpenses] = useState<OtherExpense[]>(initial?.expenses ?? []);
  const [draft, setDraft] = useState({ date: "", description: "", amount: "" });
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [legacy, setLegacy] = useState<{ paid: Record<string, boolean> | null; expenses: OtherExpense[] } | null>(null);
  const [importing, setImporting] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/land");
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Couldn't load land payments.");
      return null;
    }
    const data = (await res.json()) as { paid: Record<string, boolean>; expenses: OtherExpense[] };
    // Nothing saved server-side yet: show the default schedule state rather
    // than an all-unpaid board. The first toggle persists the whole map.
    setPaid(Object.keys(data.paid).length > 0 ? data.paid : DEFAULT_PAID);
    setExpenses(data.expenses);
    return data;
  }, []);

  useEffect(() => {
    (async () => {
      const data = initial ?? (await refresh());
      if (data && Object.keys(data.paid).length === 0 && data.expenses.length === 0) {
        setLegacy(readLegacyData() ?? { paid: null, expenses: SEED_EXPENSES });
      }
    })();
  }, [initial, refresh]);

  /** Runs a write, re-syncing from the server on any failure so the UI can't drift. */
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

  const togglePaid = (id: string) => {
    // Persist the whole map so the first-ever toggle also writes the defaults.
    const next = { ...paid, [id]: !paid[id] };
    setPaid(next);
    void write(() => fetch("/api/land", { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ paid: next }) }));
  };

  const importLegacy = async () => {
    if (!legacy || importing) return;
    setImporting(true);
    let ok = true;
    if (legacy.paid) {
      ok = await write(() =>
        fetch("/api/land", { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ paid: legacy.paid }) }),
      );
    }
    if (ok && legacy.expenses.length > 0) {
      ok = await write(() =>
        fetch("/api/land", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ expenses: legacy.expenses }) }),
      );
    }
    if (ok) {
      await refresh();
      // localStorage is deliberately left untouched as a fallback copy.
      setLegacy(null);
    }
    setImporting(false);
  };

  const totals = useMemo(() => {
    const totalPaid = SCHEDULE.filter((p) => paid[p.id]).reduce((sum, p) => sum + p.amount, 0);
    const expensesTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
    return {
      totalPaid,
      remaining: PAYABLE_TOTAL - totalPaid,
      pct: (totalPaid / PAYABLE_TOTAL) * 100,
      withExpenses: totalPaid + expensesTotal,
      paidCount: SCHEDULE.filter((p) => paid[p.id]).length,
    };
  }, [paid, expenses]);

  const addExpense = () => {
    const amount = parseFloat(draft.amount);
    if (!draft.description.trim() || Number.isNaN(amount) || amount <= 0) return;
    const expense: OtherExpense = {
      id: crypto.randomUUID(),
      date: draft.date || new Date().toISOString().slice(0, 10),
      description: draft.description.trim(),
      amount,
    };
    setExpenses((prev) => [...prev, expense]);
    setDraft({ date: "", description: "", amount: "" });
    void write(() => fetch("/api/land", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ expense }) }));
  };

  const removeExpense = (id: string) => {
    setExpenses((prev) => prev.filter((x) => x.id !== id));
    void write(() => fetch("/api/land", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ id }) }));
  };

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href="/login?next=/dashboard/land" className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
        </div>
      )}

      {legacy && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 py-3 backdrop-blur">
          <Upload size={16} className="text-emerald-600" />
          <p className="min-w-0 flex-1 text-sm text-[var(--text-secondary)]">
            Found land payment data saved in this browser
            {legacy.expenses.length > 0 && ` (${legacy.expenses.length} expense${legacy.expenses.length === 1 ? "" : "s"})`}.
            Import it so it syncs across devices?
          </p>
          <button
            onClick={importLegacy}
            disabled={importing}
            className="rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-md disabled:opacity-60"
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(4,120,87,0.5)] [background:linear-gradient(135deg,#10b981,#047857)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Payable amount</p>
            <FileText size={16} className="text-white/70" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight">{formatCurrency(PAYABLE_TOTAL)}</p>
        </div>

        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(4,120,87,0.5)] [background:linear-gradient(135deg,#059669,#065f46)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Total paid</p>
            <Wallet size={16} className="text-white/70" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight">{formatCurrency(totals.totalPaid)}</p>
          <div className="mt-3 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-white" style={{ width: `${totals.pct}%` }} />
            </div>
            <span className="text-xs font-semibold tabular-nums">{Math.round(totals.pct)}%</span>
          </div>
        </div>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Remaining balance
              </p>
              <Banknote size={16} className="text-emerald-600" />
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {formatCurrency(totals.remaining)}
            </p>
            <span className="mt-3 inline-block rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
              {Math.round(100 - totals.pct)}% remaining
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-center pt-5">
            <ProgressRing pct={totals.pct} />
          </CardContent>
        </Card>

        <div className="rounded-2xl p-5 text-white shadow-[0_12px_24px_-10px_rgba(6,78,59,0.55)] [background:linear-gradient(135deg,#065f46,#022c22)]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Total amount paid</p>
            <ReceiptText size={16} className="text-white/70" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight">{formatCurrency(totals.withExpenses)}</p>
          <p className="mt-1 text-xs text-white/60">Including other expenses</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        {/* Scheduled payments */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CalendarDays size={16} className="text-emerald-600" />
              <CardTitle>Scheduled land payments</CardTitle>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              {totals.paidCount} of {SCHEDULE.length} paid
            </span>
          </CardHeader>
          <CardContent className="pt-2">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-left text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="pb-1.5 pr-2 font-medium">Paid</th>
                  <th className="pb-1.5 pr-2 font-medium">Date</th>
                  <th className="pb-1.5 pr-2 font-medium">Description</th>
                  <th className="pb-1.5 pr-2 text-right font-medium">Amount</th>
                  <th className="pb-1.5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {SCHEDULE.map((p) => {
                  const isPaid = !!paid[p.id];
                  return (
                    <tr key={p.id} className="border-b border-[var(--border-hairline)] last:border-b-0">
                      <td className="py-1 pr-2">
                        <button
                          onClick={() => togglePaid(p.id)}
                          aria-label={isPaid ? `Mark ${p.description} unpaid` : `Mark ${p.description} paid`}
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded border transition-colors",
                            isPaid
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-[var(--border-hairline-strong)] bg-white hover:border-emerald-500",
                          )}
                        >
                          {isPaid && <Check size={11} strokeWidth={3} />}
                        </button>
                      </td>
                      <td className="py-1 pr-2 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                        {p.date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="py-1 pr-2 font-medium text-[var(--text-primary)]">{p.description}</td>
                      <td className="py-1 pr-2 text-right tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-1 text-right">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            <Check size={10} strokeWidth={3} />
                            Paid
                          </span>
                        ) : (
                          <DueBadge due={p.date} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Other expenses */}
        <Card className="h-fit">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ReceiptText size={16} className="text-violet-600" />
              <CardTitle>Other expenses</CardTitle>
            </div>
            <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700">
              {expenses.length} expense{expenses.length === 1 ? "" : "s"}
            </span>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Expense date"
                type="date"
                value={draft.date}
                onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
                className="h-9 rounded-lg border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-secondary)] outline-none focus:border-emerald-500"
              />
              <input
                aria-label="Expense description"
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && addExpense()}
                placeholder="Description"
                className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-sm outline-none placeholder:text-[var(--text-muted)] focus:border-emerald-500"
              />
              <input
                aria-label="Expense amount"
                type="number"
                min="0"
                value={draft.amount}
                onChange={(e) => setDraft((d) => ({ ...d, amount: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && addExpense()}
                placeholder="Amount"
                className="h-9 w-24 rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-sm tabular-nums outline-none placeholder:text-[var(--text-muted)] focus:border-emerald-500"
              />
              <button
                onClick={addExpense}
                aria-label="Add expense"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-md"
              >
                <Plus size={16} />
              </button>
            </div>

            {expenses.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">
                No other expenses yet — add one above.
              </p>
            ) : (
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="pb-2 pr-2 font-medium">Date</th>
                    <th className="pb-2 pr-2 font-medium">Description</th>
                    <th className="pb-2 pr-2 text-right font-medium">Amount</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((e) => (
                    <tr key={e.id} className="group border-b border-[var(--border-hairline)] last:border-b-0">
                      <td className="py-2 pr-2 tabular-nums text-[var(--text-secondary)]">
                        {parseIsoDate(e.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="py-2 pr-2 font-medium text-[var(--text-primary)]">{e.description}</td>
                      <td className="py-2 pr-2 text-right tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(e.amount)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          onClick={() => removeExpense(e.id)}
                          aria-label={`Delete ${e.description}`}
                          className="rounded p-1 text-[var(--text-muted)] opacity-0 transition-all hover:text-red-600 group-hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
