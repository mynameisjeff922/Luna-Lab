import { HeartPulse, PiggyBank, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BUDGETS, BUDGET_START, INVESTMENT_ASSET, INVESTMENT_TARGET } from "@/lib/budget";
import type { BudgetKind, BudgetLine, BudgetSummary } from "@/lib/budget";
import { monthLabel } from "@/lib/finance";
import { formatCurrency } from "@/lib/format";

const LOOKS: Record<BudgetKind, { name: string; icon: LucideIcon; color: string }> = {
  necessity: { name: "Necessities", icon: HeartPulse, color: "var(--series-1)" },
  personal: { name: "Personal", icon: Sparkles, color: "var(--series-5)" },
};
const INVESTMENT_LOOK = { name: "Investments", icon: PiggyBank, color: "var(--series-2)" };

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

function Bar({ share, color }: { share: number; color: string }) {
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--gridline)]">
      <div className="h-full rounded-full" style={{ width: `${Math.min(share, 1) * 100}%`, background: color }} />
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
      <Bar share={line.spent / line.budget} color={over ? "var(--status-critical)" : color} />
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
      <Bar share={investment.moved / investment.target} color={color} />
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
function NotStarted() {
  const rows = [
    { ...LOOKS.necessity, amount: BUDGETS.necessity },
    { ...LOOKS.personal, amount: BUDGETS.personal },
    { ...INVESTMENT_LOOK, amount: INVESTMENT_TARGET },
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

/** `month` is "YYYY-MM", the month the rest of the dashboard is showing. */
export function BudgetCard({ summary, month }: { summary: BudgetSummary | null; month: string }) {
  const [year, monthNumber] = (summary ? month : BUDGET_START).split("-").map(Number);
  const label = monthLabel(year, monthNumber - 1);

  return (
    <Card className="flex-1">
      <CardHeader>
        <CardTitle>Budgets</CardTitle>
        <span className="text-xs text-[var(--text-muted)]">{summary ? label : `Starts ${label}`}</span>
      </CardHeader>
      <CardContent>
        {summary ? (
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
          <NotStarted />
        )}
      </CardContent>
    </Card>
  );
}
