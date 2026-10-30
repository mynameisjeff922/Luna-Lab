"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, HeartPulse, Pencil, PiggyBank, Sparkles, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BUDGET_START, INVESTMENT_ASSET, MAX_BUDGET, amountsFor, editableMonths } from "@/lib/budget";
import type { BudgetAmounts, BudgetChange, BudgetKind, BudgetLine, BudgetSummary } from "@/lib/budget";
import { monthLabel } from "@/lib/finance";
import { formatCurrency } from "@/lib/format";

const LOOKS: Record<BudgetKind, { name: string; icon: LucideIcon; color: string }> = {
  necessity: { name: "Necessities", icon: HeartPulse, color: "var(--series-1)" },
  personal: { name: "Personal", icon: Sparkles, color: "var(--series-5)" },
};
const INVESTMENT_LOOK = { name: "Investments", icon: PiggyBank, color: "var(--series-2)" };

const AMOUNT_FIELDS: { key: keyof BudgetAmounts; name: string }[] = [
  { key: "necessity", name: LOOKS.necessity.name },
  { key: "personal", name: LOOKS.personal.name },
  { key: "investment", name: INVESTMENT_LOOK.name },
];

/** "2026-11" as "Nov 2026". */
function shortMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthLabel(year, monthNumber - 1);
}

function Badge({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
      style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
    >
      <Icon size={15} strokeWidth={2.25} />
    </span>
  );
}

/** A budget can be set to zero, and anything spent against zero is a full bar. */
function Bar({ spent, budget, color }: { spent: number; budget: number; color: string }) {
  const share = budget > 0 ? Math.min(spent / budget, 1) : spent > 0 ? 1 : 0;
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--gridline)]">
      <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: color }} />
    </div>
  );
}

/** A running total, signed and coloured: green saved, red overspent. */
function Running({ amount }: { amount: number }) {
  const tone =
    amount > 0 ? "text-[var(--status-good)]" : amount < 0 ? "text-[var(--status-critical)]" : "text-[var(--text-secondary)]";
  return (
    <span className={`amount font-medium tabular-nums ${tone}`}>
      {amount > 0 ? "+" : amount < 0 ? "−" : ""}
      {formatCurrency(Math.abs(amount))}
    </span>
  );
}

function BudgetRow({ line }: { line: BudgetLine }) {
  const { name, icon, color } = LOOKS[line.kind];
  const over = line.left < 0;
  return (
    <li>
      <div className="flex items-center gap-3 text-sm">
        <Badge icon={icon} color={color} />
        <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{name}</span>
        <span className={`shrink-0 font-medium tabular-nums ${over ? "text-[var(--status-critical)]" : "text-[var(--text-primary)]"}`}>
          <span className="amount">{formatCurrency(Math.abs(line.left))}</span> {over ? "over" : "left"}
        </span>
      </div>
      <Bar spent={line.spent} budget={line.budget} color={over ? "var(--status-critical)" : color} />
      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span>
          <span className="amount">{formatCurrency(line.spent)}</span> of{" "}
          <span className="amount">{formatCurrency(line.budget)}</span>
        </span>
        <span>
          Running <Running amount={line.running} />
        </span>
      </div>
    </li>
  );
}

function InvestmentRow({ investment }: { investment: BudgetSummary["investment"] }) {
  const { name, icon, color } = INVESTMENT_LOOK;
  const toMove = investment.target - investment.moved;
  return (
    <li>
      <div className="flex items-center gap-3 text-sm">
        <Badge icon={icon} color={color} />
        <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{name}</span>
        <span className="shrink-0 font-medium tabular-nums text-[var(--text-primary)]">
          {toMove > 0 ? (
            <>
              <span className="amount">{formatCurrency(toMove)}</span> to move
            </>
          ) : (
            "Done"
          )}
        </span>
      </div>
      <Bar spent={investment.moved} budget={investment.target} color={color} />
      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span>
          <span className="amount">{formatCurrency(investment.moved)}</span> of{" "}
          <span className="amount">{formatCurrency(investment.target)}</span> to {INVESTMENT_ASSET}
        </span>
        <span className="shrink-0">
          Total <span className="amount font-medium tabular-nums text-[var(--text-secondary)]">{formatCurrency(investment.total)}</span>
        </span>
      </div>
    </li>
  );
}

/** The amounts, for before the first budgeted month. */
function NotStarted({ amounts }: { amounts: BudgetAmounts }) {
  const rows = [
    { ...LOOKS.necessity, amount: amounts.necessity },
    { ...LOOKS.personal, amount: amounts.personal },
    { ...INVESTMENT_LOOK, amount: amounts.investment },
  ];
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map(({ name, icon, color, amount }) => (
        <li key={name} className="flex items-center gap-3 text-sm">
          <Badge icon={icon} color={color} />
          <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{name}</span>
          <span className="amount shrink-0 tabular-nums text-[var(--text-secondary)]">{formatCurrency(amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function toDraft(amounts: BudgetAmounts): Record<keyof BudgetAmounts, string> {
  return {
    necessity: String(amounts.necessity),
    personal: String(amounts.personal),
    investment: String(amounts.investment),
  };
}

/** A typed amount, or null when it isn't one. */
function parseBudget(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isNaN(value) || value > MAX_BUDGET ? null : value;
}

function BudgetEditor({
  plan,
  currentMonth,
  onClose,
}: {
  plan: BudgetChange[];
  currentMonth: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const months = editableMonths(currentMonth);
  const [from, setFrom] = useState(months[0]);
  const [draft, setDraft] = useState(() => toDraft(amountsFor(plan, months[0])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const scheduled = plan.filter((c) => c.from > currentMonth);

  /** Sends one write; true once it has landed and the page is refreshing. */
  async function send(method: "PUT" | "DELETE", body: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNeedsAuth(false);
    try {
      const res = await fetch("/api/budget", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        setError("Sign in to change budgets.");
        setNeedsAuth(true);
        return false;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Couldn't save the change.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Couldn't save the change.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const necessity = parseBudget(draft.necessity);
    const personal = parseBudget(draft.personal);
    const investment = parseBudget(draft.investment);
    if (necessity === null || personal === null || investment === null) {
      setError("Enter an amount for each budget.");
      return;
    }
    if (await send("PUT", { from, necessity, personal, investment })) onClose();
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="block text-xs font-medium text-[var(--text-secondary)]">
        Starting from
        <select
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setDraft(toDraft(amountsFor(plan, e.target.value)));
          }}
          className="mt-1 w-full rounded-lg border border-[var(--border-hairline-strong)] bg-transparent px-2 py-1.5 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--series-1)]"
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {shortMonth(m)}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-3 gap-2">
        {AMOUNT_FIELDS.map(({ key, name }) => (
          <label key={key} className="block min-w-0 text-xs font-medium text-[var(--text-secondary)]">
            {name}
            <input
              value={draft[key]}
              onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && save()}
              inputMode="decimal"
              className="mt-1 w-full rounded-lg border border-[var(--border-hairline-strong)] bg-transparent px-2 py-1.5 text-sm font-semibold tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--series-1)]"
            />
          </label>
        ))}
      </div>

      <p className="text-xs text-[var(--text-muted)]">
        These stay until you change them again. Earlier months keep their amounts.
      </p>

      {error && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--status-critical)]">
          <AlertCircle size={13} className="shrink-0" />
          {error}
          {needsAuth && (
            <Link href="/login?next=/dashboard" className="underline underline-offset-2">
              Sign in
            </Link>
          )}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          onClick={onClose}
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--gridline)]"
        >
          Cancel
        </button>
        <button
          onClick={save}
          disabled={busy}
          className="rounded-lg bg-[var(--series-1)] px-3 py-1.5 text-xs font-semibold text-white transition-opacity disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>

      {scheduled.length > 0 && (
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">Scheduled</p>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {scheduled.map((change) => (
              <li key={change.from} className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-[var(--text-primary)]">From {shortMonth(change.from)}</span>
                  <br />
                  {AMOUNT_FIELDS.map(({ key, name }, i) => (
                    <span key={key}>
                      {i > 0 && " · "}
                      {name} <span className="amount">{formatCurrency(change[key])}</span>
                    </span>
                  ))}
                </span>
                <button
                  onClick={() => send("DELETE", { from: change.from })}
                  disabled={busy}
                  aria-label={`Remove the change from ${shortMonth(change.from)}`}
                  className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--status-critical)]"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The budgets, drawn inside the assets card rather than as one of their own.
 * `month` is the month the rest of the dashboard is showing, `currentMonth`
 * today's month; both "YYYY-MM".
 */
export function BudgetPanel({
  summary,
  month,
  currentMonth,
  plan,
}: {
  summary: BudgetSummary | null;
  month: string;
  currentMonth: string;
  plan: BudgetChange[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <section className="mt-4">
      <CardHeader>
        <div className="flex items-center gap-1">
          <CardTitle>Budgets</CardTitle>
          {!editing && (
            <button
              onClick={() => setEditing(true)}
              aria-label="Adjust budgets"
              className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)]"
            >
              <Pencil size={13} />
            </button>
          )}
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          {editing ? "Adjust" : summary ? shortMonth(month) : `Starts ${shortMonth(BUDGET_START)}`}
        </span>
      </CardHeader>
      <CardContent>
        {editing ? (
          <BudgetEditor plan={plan} currentMonth={currentMonth} onClose={() => setEditing(false)} />
        ) : summary ? (
          <>
            <ul className="flex flex-col gap-4">
              {summary.lines.map((line) => (
                <BudgetRow key={line.kind} line={line} />
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3 text-sm">
              <span className="font-medium text-[var(--text-primary)]">Running total</span>
              <Running amount={summary.running} />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Savings count once a month ends. Overspending counts right away.
            </p>
            <ul className="mt-4">
              <InvestmentRow investment={summary.investment} />
            </ul>
          </>
        ) : (
          <NotStarted amounts={amountsFor(plan, BUDGET_START)} />
        )}
      </CardContent>
    </section>
  );
}
