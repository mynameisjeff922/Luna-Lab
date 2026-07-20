"use client";

import { useEffect, useMemo, useState } from "react";
import { Banknote, CalendarDays, Check, FileText, Plus, ReceiptText, Trash2, Wallet } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const PAID_KEY = "land-paid";
const EXPENSES_KEY = "land-expenses";

interface ScheduledPayment {
  id: string;
  date: Date;
  description: string;
  amount: number;
}

/** Fixed schedule: ₱300k downpayment + 16 monthly installments of ₱50k (₱1.1M total). */
const SCHEDULE: ScheduledPayment[] = [
  { id: "down", date: new Date(2025, 3, 28), description: "Downpayment", amount: 300_000 },
  ...Array.from({ length: 16 }, (_, i) => {
    const date = new Date(2025, 4 + i, 25);
    return {
      id: `inst-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      date,
      description: "Installment",
      amount: 50_000,
    };
  }),
];

const PAYABLE_TOTAL = SCHEDULE.reduce((sum, p) => sum + p.amount, 0);

/** Default state: everything paid except the last two installments. */
const DEFAULT_PAID: Record<string, boolean> = Object.fromEntries(
  SCHEDULE.slice(0, -2).map((p) => [p.id, true]),
);

interface OtherExpense {
  id: string;
  date: string;
  description: string;
  amount: number;
}

const SEED_EXPENSES: OtherExpense[] = [
  { id: "seed-notary", date: "2025-06-25", description: "Notary Fee", amount: 2050 },
];

function daysUntil(due: Date): number {
  const today = new Date();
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

export function LandPayments() {
  const [loaded, setLoaded] = useState(false);
  const [paid, setPaid] = useState<Record<string, boolean>>(DEFAULT_PAID);
  const [expenses, setExpenses] = useState<OtherExpense[]>(SEED_EXPENSES);
  const [draft, setDraft] = useState({ date: "", description: "", amount: "" });

  useEffect(() => {
    try {
      const rawPaid = window.localStorage.getItem(PAID_KEY);
      if (rawPaid) setPaid(JSON.parse(rawPaid) as Record<string, boolean>);
      const rawExp = window.localStorage.getItem(EXPENSES_KEY);
      if (rawExp) setExpenses(JSON.parse(rawExp) as OtherExpense[]);
    } catch {
      // Corrupt storage — keep defaults.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) window.localStorage.setItem(PAID_KEY, JSON.stringify(paid));
  }, [paid, loaded]);

  useEffect(() => {
    if (loaded) window.localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
  }, [expenses, loaded]);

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
    setExpenses((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        date: draft.date || new Date().toISOString().slice(0, 10),
        description: draft.description.trim(),
        amount,
      },
    ]);
    setDraft({ date: "", description: "", amount: "" });
  };

  return (
    <div className="flex flex-col gap-4">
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
                          onClick={() => setPaid((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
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
                type="date"
                value={draft.date}
                onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
                className="h-9 rounded-lg border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-secondary)] outline-none focus:border-emerald-500"
              />
              <input
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && addExpense()}
                placeholder="Description"
                className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-sm outline-none placeholder:text-[var(--text-muted)] focus:border-emerald-500"
              />
              <input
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
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white transition-transform hover:scale-105 active:scale-95"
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
                        {new Date(e.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="py-2 pr-2 font-medium text-[var(--text-primary)]">{e.description}</td>
                      <td className="py-2 pr-2 text-right tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(e.amount)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          onClick={() => setExpenses((prev) => prev.filter((x) => x.id !== e.id))}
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
