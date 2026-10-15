"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Briefcase, Car, House, Loader2, Store, X, type LucideIcon } from "lucide-react";
import type { Transaction } from "@/lib/types";
import { getCategoryTotals, isInPeriod, periodLabel, type AssetBalance } from "@/lib/finance";
import { formatCurrency, formatCurrencyPrecise } from "@/lib/format";
import { buildWorld, getMoneyFlows, nextHouse, type Building, type BuildingKind, type MoneyFlow } from "@/lib/world";
import { PeriodFilter, useFlowPeriod } from "@/components/dashboard/period-filter";
import { PrivacyToggle } from "@/components/dashboard/privacy";
import { cn } from "@/lib/utils";

// three.js only ever loads on this page, and only in the browser.
const TownScene = dynamic(() => import("./town-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
      <Loader2 size={16} className="animate-spin" />
      Building the neighbourhood…
    </div>
  ),
});

const KIND_META: Record<BuildingKind, { label: string; plural: string; icon: LucideIcon; tint: string }> = {
  home: { label: "Home", plural: "Homes", icon: House, tint: "#c0583f" },
  income: { label: "Workplace", plural: "Income", icon: Briefcase, tint: "#2a78d6" },
  expense: { label: "Store", plural: "Spending", icon: Store, tint: "#e34948" },
};

interface MoneyTownProps {
  transactions: Transaction[];
  assets: AssetBalance[];
  months: { value: string; label: string }[];
  initialMonth: string;
}

/** Signed effect on the account, for a home's recent-activity list. */
function signed(t: Transaction): number {
  return t.type === "Income" || t.type === "Transfer In" ? Math.abs(t.amount) : -Math.abs(t.amount);
}

function newestFirst(a: Transaction, b: Transaction) {
  return (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0);
}

function shortDate(date: Date | null) {
  return date ? date.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
}

function pct(share: number | null) {
  return share === null ? null : `${Math.round(share * 100)}%`;
}

/** Below Tailwind's `sm`, streets hold fewer lots so the town suits a portrait canvas. */
function useNarrowScreen() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return narrow;
}

export function MoneyTown({ transactions, assets, months, initialMonth }: MoneyTownProps) {
  const { period, setPeriod, lastMonth } = useFlowPeriod(initialMonth);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrowScreen();

  const [traffic, setTraffic] = useState(true);

  // Transfers too: they don't count as income or spending, but they do drive.
  const flowRows = useMemo(() => {
    const now = new Date();
    return transactions.filter((t) => isInPeriod(t, period, now));
  }, [transactions, period]);
  const periodRows = useMemo(() => flowRows.filter((t) => t.type === "Income" || t.type === "Expense"), [flowRows]);

  const { world, totals } = useMemo(() => {
    const income = getCategoryTotals(periodRows, "Income");
    const expenses = getCategoryTotals(periodRows, "Expense");
    return {
      world: buildWorld({ assets, income, expenses, flows: getMoneyFlows(flowRows) }, narrow ? 3 : undefined),
      totals: {
        income: income.reduce((sum, c) => sum + c.amount, 0),
        expense: expenses.reduce((sum, c) => sum + c.amount, 0),
        homes: assets.reduce((sum, a) => sum + a.balance, 0),
      },
    };
  }, [assets, periodRows, flowRows, narrow]);

  // A period without that category simply closes the panel.
  const selected = world.buildings.find((b) => b.id === selectedId) ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelectedId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const label = periodLabel(period);
  const hasFlow = totals.income > 0 || totals.expense > 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Money Town</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Each account is a home — the bigger the balance, the nicer the house. Workplaces earn your income; stores are where it goes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodFilter value={period} onChange={setPeriod} months={months} lastMonth={lastMonth} />
          <button
            onClick={() => setTraffic(!traffic)}
            aria-pressed={traffic}
            title={traffic ? "Stop traffic" : "Show traffic"}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
              traffic
                ? "border-transparent bg-[var(--text-primary)] text-white"
                : "border-[var(--border-hairline)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
            )}
          >
            <Car size={13} />
            Traffic {traffic ? "on" : "off"}
          </button>
          <PrivacyToggle variant="light" />
        </div>
      </header>

      <div
        ref={sceneRef}
        className="relative h-[58vh] min-h-[400px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] shadow-[var(--shadow-card)] lg:h-[calc(100dvh-170px)] lg:min-h-[560px]"
        style={{ background: "linear-gradient(180deg, #cfe6fb 0%, #e9f3fc 55%, #f7fafd 100%)" }}
      >
        <TownScene world={world} selectedId={selectedId} onSelect={setSelectedId} traffic={traffic} />

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5 pr-3">
          <Chip label={`Income · ${label}`} value={totals.income} color={KIND_META.income.tint} />
          <Chip label={`Spent · ${label}`} value={totals.expense} color={KIND_META.expense.tint} />
          <Chip label="Balances" value={totals.homes} color={KIND_META.home.tint} />
        </div>

        {!hasFlow && (
          <p className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm backdrop-blur">
            No income or spending in {label} — only the homes are standing.
          </p>
        )}

        {selected && (
          <BuildingPanel
            building={selected}
            flows={world.flows}
            transactions={transactions}
            periodRows={periodRows}
            periodLabel={label}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>

      <Directory
        buildings={world.buildings}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          // On a phone the list sits below the scene; bring the panel into view.
          sceneRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }}
      />
    </div>
  );
}

function Chip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-xs shadow-sm backdrop-blur">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      <span className="text-[var(--text-muted)]">{label}</span>
      <span className="amount font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(value)}</span>
    </div>
  );
}

interface BuildingPanelProps {
  building: Building;
  flows: MoneyFlow[];
  transactions: Transaction[];
  periodRows: Transaction[];
  periodLabel: string;
  onClose: () => void;
}

/** "income:Salary" → "Salary". */
function nameOf(id: string) {
  return id.slice(id.indexOf(":") + 1);
}

/**
 * Where this lot's money came from and went, worded from its side of the
 * street: a home has money "From Salary" and "To Food", a store is "Paid
 * from RCBC", a workplace "Paid into RCBC".
 */
function moneyFlowRows(building: Building, flows: MoneyFlow[]): { label: string; amount: number }[] {
  const incoming = flows.filter((f) => f.to === building.id);
  const outgoing = flows.filter((f) => f.from === building.id);
  if (building.kind === "home") {
    return [
      ...incoming.map((f) => ({ label: `From ${nameOf(f.from)}`, amount: f.amount })),
      ...outgoing.map((f) => ({ label: `To ${nameOf(f.to)}`, amount: f.amount })),
    ];
  }
  if (building.kind === "expense") return incoming.map((f) => ({ label: `Paid from ${nameOf(f.from)}`, amount: f.amount }));
  if (building.kind === "income") return outgoing.map((f) => ({ label: `Paid into ${nameOf(f.to)}`, amount: f.amount }));
  return [];
}

/** Side panel on desktop, bottom sheet on a phone — both over the scene. */
function BuildingPanel({ building, flows, transactions, periodRows, periodLabel, onClose }: BuildingPanelProps) {
  const meta = KIND_META[building.kind];
  const Icon = meta.icon;
  const flowRows = useMemo(() => moneyFlowRows(building, flows), [building, flows]);

  const recent = useMemo(() => {
    if (building.kind === "home") {
      return transactions.filter((t) => t.asset === building.name).sort(newestFirst).slice(0, 6);
    }
    const type = building.kind === "income" ? "Income" : "Expense";
    // "Other" stands for the categories it folded, which are its subs.
    const names =
      building.name === "Other" && building.subs.length > 0
        ? new Set(building.subs.map((s) => s.name))
        : new Set([building.name]);
    return periodRows
      .filter((t) => t.type === type && names.has(t.category || "Uncategorized"))
      .sort(newestFirst)
      .slice(0, building.subs.length > 0 ? 4 : 6);
  }, [building, transactions, periodRows]);

  const share = pct(building.share);
  const upgrade = building.kind === "home" ? nextHouse(building.amount) : null;
  const shareOf =
    building.kind === "home" ? "of positive balances" : building.kind === "income" ? `of ${periodLabel} income` : `of ${periodLabel} spending`;

  return (
    <aside
      aria-label={`${building.name} details`}
      className="absolute inset-x-2 bottom-2 flex max-h-[58%] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/90 shadow-[var(--shadow-card-hover)] backdrop-blur lg:inset-x-auto lg:bottom-3 lg:right-3 lg:top-3 lg:max-h-none lg:w-[340px]"
    >
      <div className="flex items-start gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `color-mix(in srgb, ${building.color} 16%, transparent)`, color: building.color }}
        >
          <Icon size={17} strokeWidth={2.25} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{meta.label} · {building.style}</p>
          <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">{building.name}</h2>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--gridline)] hover:text-[var(--text-primary)]"
        >
          <X size={16} />
        </button>
      </div>

      <div className="overflow-y-auto px-4 py-3">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "amount text-2xl font-semibold tabular-nums",
              building.amount < 0 ? "text-[var(--status-critical)]" : "text-[var(--text-primary)]",
            )}
          >
            {formatCurrency(building.amount)}
          </span>
          {share ? (
            <span className="text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-secondary)]">{share}</span> {shareOf}
            </span>
          ) : building.kind === "home" && building.amount < 0 ? (
            <span className="text-xs text-[var(--text-muted)]">Owed</span>
          ) : null}
        </div>
        {building.share !== null && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--gridline)]">
            <div className="h-full rounded-full" style={{ width: `${building.share * 100}%`, background: building.color }} />
          </div>
        )}
        {upgrade && (
          <p className="mt-3 rounded-lg bg-[var(--gridline)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {building.amount < 0 ? "Back to a shack at " : `Upgrades to a ${upgrade.label.toLowerCase()} at `}
            <span className="amount font-semibold text-[var(--text-primary)]">{formatCurrency(upgrade.min)}</span>
          </p>
        )}

        {flowRows.length > 0 && (
          <section className="mt-4">
            <h3 className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Money flow · {periodLabel}</h3>
            <ul className="flex flex-col gap-1.5">
              {flowRows.map((row) => (
                <li key={row.label} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{row.label}</span>
                  <span className="amount shrink-0 tabular-nums text-[var(--text-secondary)]">{formatCurrency(row.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {building.subs.length > 0 && (
          <section className="mt-4">
            <h3 className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
              {building.name === "Other" ? "Categories" : "Subcategories"}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {building.subs.map((s) => (
                <li key={s.name} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{s.name}</span>
                  <span className="amount shrink-0 tabular-nums text-[var(--text-secondary)]">{formatCurrency(s.amount)}</span>
                  <span className="w-9 shrink-0 text-right text-xs text-[var(--text-muted)]">
                    {building.amount > 0 ? `${Math.round((s.amount / building.amount) * 100)}%` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-4">
          <h3 className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Recent transactions</h3>
          {recent.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Nothing yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-[var(--border-hairline)]">
              {recent.map((t, i) => {
                const value = building.kind === "home" ? signed(t) : Math.abs(t.amount);
                return (
                  <li key={`${t.index}-${i}`} className="flex items-center gap-2 py-1.5 text-sm">
                    <span className="w-12 shrink-0 text-xs tabular-nums text-[var(--text-muted)]">{shortDate(t.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                      {t.description || t.subCategory || t.category || t.type}
                    </span>
                    <span
                      className={cn(
                        "amount shrink-0 tabular-nums",
                        building.kind === "home" && value > 0 && "text-[var(--status-good)]",
                        building.kind === "home" && value < 0 && "text-[var(--status-critical)]",
                        building.kind !== "home" && "text-[var(--text-secondary)]",
                      )}
                    >
                      {building.kind === "home" && value > 0 ? "+" : ""}
                      {formatCurrencyPrecise(value)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}

/** Every building as a plain button — the same selection without needing to find it in 3D. */
function Directory({
  buildings,
  selectedId,
  onSelect,
}: {
  buildings: Building[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const kinds: BuildingKind[] = ["home", "income", "expense"];
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {kinds.map((kind) => {
        const meta = KIND_META[kind];
        const Icon = meta.icon;
        const items = buildings.filter((b) => b.kind === kind);
        return (
          <section
            key={kind}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-4 py-3 shadow-[var(--shadow-card)]"
          >
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Icon size={15} style={{ color: meta.tint }} />
              {meta.plural}
            </h2>
            {items.length === 0 ? (
              <p className="py-2 text-sm text-[var(--text-muted)]">None this period.</p>
            ) : (
              <ul className="flex flex-col">
                {items.map((b) => (
                  <li key={b.id}>
                    <button
                      onClick={() => onSelect(b.id)}
                      aria-pressed={b.id === selectedId}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-[var(--gridline)]",
                        b.id === selectedId && "bg-[var(--gridline)]",
                      )}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: b.color }} />
                      <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{b.name}</span>
                      <span className="amount shrink-0 tabular-nums text-[var(--text-secondary)]">
                        {formatCurrency(b.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
