"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  FileClock,
  House,
  Landmark,
  LandPlot,
  Loader2,
  Moon,
  Pause,
  PersonStanding,
  Play,
  Store,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Transaction } from "@/lib/types";
import {
  balanceDate,
  getAssetBalancesAsOf,
  getCategoryTotals,
  getNetWorth,
  getNetWorthAsOf,
  getNetWorthOverTime,
  isInPeriod,
  monthLabel,
  periodLabel,
  withNetWorthGoal,
  type AssetBalance,
} from "@/lib/finance";
import { formatCurrency, formatCurrencyPrecise, formatFullDate } from "@/lib/format";
import { getLandProgress } from "@/lib/land";
import { formatUsd } from "@/lib/invoice";
import { PAST_DUE_DAYS, unpaidInvoicesAsOf, type PayrollEntry } from "@/lib/payroll";
import {
  buildWorld,
  getMoneyFlows,
  getTownRoster,
  nextHouse,
  type Building,
  type BuildingKind,
  type GroundSpot,
  type MoneyFlow,
} from "@/lib/world";
import { PeriodFilter, useFlowPeriod } from "@/components/dashboard/period-filter";
import { PrivacyToggle, usePrivacyHidden } from "@/components/dashboard/privacy";
import { useSyncedSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { ViewControls } from "./free-camera";
import { ResetViewButton } from "./reset-view-button";

// three.js only ever loads on this page, and only in the browser.
const TownScene = dynamic(() => import("./town-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
      <Loader2 size={16} className="animate-spin" />
      Building the town…
    </div>
  ),
});

function isGroundSpot(value: unknown): value is GroundSpot | null {
  if (value === null) return true;
  const spot = value as GroundSpot | undefined;
  return typeof spot?.x === "number" && typeof spot?.z === "number";
}

const KIND_META: Record<BuildingKind, { label: string; icon: LucideIcon; tint: string }> = {
  home: { label: "Home", icon: House, tint: "#c0583f" },
  income: { label: "Workplace", icon: Briefcase, tint: "#2a78d6" },
  expense: { label: "Store", icon: Store, tint: "#e34948" },
  townhall: { label: "Landmark", icon: Landmark, tint: "#1e3a6e" },
  land: { label: "Landmark", icon: LandPlot, tint: "#8a6440" },
  payroll: { label: "PITC Payroll", icon: FileClock, tint: "#2b9c95" },
};

const DIRECTORY: { title: string; kinds: BuildingKind[]; icon: LucideIcon; tint: string }[] = [
  { title: "Homes", kinds: ["home"], icon: House, tint: KIND_META.home.tint },
  { title: "Income", kinds: ["income"], icon: Briefcase, tint: KIND_META.income.tint },
  { title: "Spending", kinds: ["expense"], icon: Store, tint: KIND_META.expense.tint },
  { title: "Landmarks", kinds: ["townhall", "land", "payroll"], icon: Landmark, tint: KIND_META.townhall.tint },
];

/** Time-lapse speed: one month per step. */
const STEP_MS = 600;

/** The town turns from day to night (and back) on its own this often. */
const DAY_NIGHT_MS = 5 * 60 * 1000;

interface MoneyTownProps {
  transactions: Transaction[];
  assets: AssetBalance[];
  /** Newest first, from the first transaction's month to now. */
  months: { value: string; label: string }[];
  initialMonth: string;
  /** Land payment status, with DEFAULT_PAID already applied when nothing is saved. */
  landPaid: Record<string, boolean>;
  /** Every PITC Payroll entry; the page derives the unpaid queue for the day shown. Null: couldn't load, no office. */
  payroll: PayrollEntry[] | null;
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

/** The last instant of a "YYYY-MM" month, as a local date. */
function monthEnd(value: string): Date {
  const [y, m] = value.split("-").map(Number);
  return new Date(y, m, 0, 23, 59, 59, 999);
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

export function MoneyTown({ transactions, assets, months, initialMonth, landPaid, payroll }: MoneyTownProps) {
  const { period, setPeriod, lastMonth } = useFlowPeriod(initialMonth);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [traffic, setTraffic] = useState(true);

  // Day and night. Night sends everyone inside until morning. The town
  // also turns over on its own every DAY_NIGHT_MS; any switch, by hand or
  // not, restarts that clock, so a manual "Night" gets its full five minutes.
  const [night, setNight] = useState(false);
  // The garden signboards paint balances into the scene, so they need privacy mode passed in.
  const hideAmounts = usePrivacyHidden();
  useEffect(() => {
    const id = window.setTimeout(() => setNight((n) => !n), DAY_NIGHT_MS);
    return () => window.clearTimeout(id);
  }, [night]);
  const sceneRef = useRef<HTMLDivElement>(null);
  const cameraView = useRef<ViewControls | null>(null);
  // Where Snorlax was left. It syncs like any other setting, so he's in the same place on every device.
  const [sleeperSpot, setSleeperSpot] = useSyncedSetting<GroundSpot | null>("snorlax-spot", null, isGroundSpot);
  const narrow = useNarrowScreen();

  // ── Time-lapse ──
  // `replay` is an index into the timeline (oldest first); null means live.
  const timeline = useMemo(() => [...months].reverse(), [months]);
  const last = timeline.length - 1;
  const [replay, setReplay] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setReplay((i) => Math.min(last, (i ?? -1) + 1)), STEP_MS);
    return () => window.clearInterval(id);
  }, [playing, last]);
  // Stop on the last month rather than looping.
  useEffect(() => {
    if (playing && replay === last) setPlaying(false);
  }, [playing, replay, last]);

  const play = () => {
    if (replay === null || replay >= last) setReplay(0);
    setPlaying(true);
  };
  const pause = () => setPlaying(false);
  const backToLive = () => {
    setPlaying(false);
    setReplay(null);
  };

  // Lots the time-lapse lays out, from the whole history, so nothing moves month to month.
  const roster = useMemo(() => getTownRoster(transactions), [transactions]);
  const goals = useMemo(() => {
    const series = withNetWorthGoal(getNetWorthOverTime(transactions, new Date()));
    return new Map(series.map((p) => [p.label, p.goal ?? null]));
  }, [transactions]);

  // Everything the town shows, live (the period filter) or as of a replayed month.
  const view = useMemo(() => {
    const now = new Date();
    if (replay === null) {
      const flowRows = transactions.filter((t) => isInPeriod(t, period, now));
      return {
        label: periodLabel(period, now),
        flowRows,
        assets,
        asOf: null as Date | null,
        civic: {
          netWorth: getNetWorth(transactions),
          goal: goals.get(monthLabel(now.getFullYear(), now.getMonth())) ?? null,
          land: getLandProgress(landPaid),
        },
        payroll: payroll ? unpaidInvoicesAsOf(payroll, now) : undefined,
      };
    }
    const month = timeline[replay].value;
    const [y, m] = month.split("-").map(Number);
    const end = monthEnd(month);
    return {
      label: monthLabel(y, m - 1),
      flowRows: transactions.filter((t) => isInPeriod(t, { kind: "month", month }, now)),
      assets: getAssetBalancesAsOf(transactions, end),
      asOf: end,
      civic: {
        netWorth: getNetWorthAsOf(transactions, end),
        goal: goals.get(monthLabel(y, m - 1)) ?? null,
        land: getLandProgress(landPaid, end),
      },
      // The invoices that were outstanding at that month's end.
      payroll: payroll ? unpaidInvoicesAsOf(payroll, end) : undefined,
    };
  }, [replay, timeline, transactions, period, assets, goals, landPaid, payroll]);

  // Transfers too: they don't count as income or spending, but they do drive.
  const periodRows = useMemo(
    () => view.flowRows.filter((t) => t.type === "Income" || t.type === "Expense"),
    [view.flowRows],
  );

  const { world, totals } = useMemo(() => {
    const income = getCategoryTotals(periodRows, "Income");
    const expenses = getCategoryTotals(periodRows, "Expense");
    return {
      world: buildWorld(
        {
          assets: view.assets,
          income,
          expenses,
          flows: getMoneyFlows(view.flowRows),
          civic: view.civic,
          roster: replay === null ? undefined : roster,
          payroll: view.payroll,
        },
        narrow ? 3 : undefined,
      ),
      totals: {
        income: income.reduce((sum, c) => sum + c.amount, 0),
        expense: expenses.reduce((sum, c) => sum + c.amount, 0),
        homes: view.assets.reduce((sum, a) => sum + a.balance, 0),
      },
    };
  }, [view, periodRows, roster, replay, narrow]);

  // A period without that category simply closes the panel.
  const selected = world.buildings.find((b) => b.id === selectedId) ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelectedId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const label = view.label;
  const hasFlow = totals.income > 0 || totals.expense > 0;
  const replaying = replay !== null;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">Money Town</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            A Hoenn town of your money: each account is a home — the bigger the balance, the nicer the house. Townsfolk in
            blue carry income home from work, shoppers in red carry spending out to the shops, Poké Balls roll transfers
            between accounts, and the Gym grows with your net worth. Drag on the town to move around, drag outside it
            to turn, scroll or pinch to zoom — and drag Snorlax to wherever you want him.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {replaying ? (
            // The time-lapse overrides the period filter while it's on.
            <span className="flex h-7 items-center rounded-lg bg-[var(--gridline)] px-2.5 text-xs font-semibold text-[var(--text-primary)]">
              Replaying: {label}
            </span>
          ) : (
            <PeriodFilter value={period} onChange={setPeriod} months={months} lastMonth={lastMonth} />
          )}
          <button
            onClick={() => setTraffic(!traffic)}
            aria-pressed={traffic}
            title={traffic ? "Call everyone inside" : "Let the townsfolk out"}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
              traffic
                ? "border-transparent bg-[var(--text-primary)] text-white"
                : "border-[var(--border-hairline)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
            )}
          >
            <PersonStanding size={13} />
            Townsfolk {traffic ? "on" : "off"}
          </button>
          <button
            onClick={() => setNight(!night)}
            aria-pressed={night}
            title={night ? "Make it morning — everyone comes back out" : "Make it night — everyone goes inside"}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
              night
                ? "border-transparent bg-[#1f2a52] text-[#ffe08a]"
                : "border-[var(--border-hairline)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            {night ? <Moon size={13} /> : <Sun size={13} />}
            {night ? "Night" : "Day"}
          </button>
          <PrivacyToggle variant="light" />
        </div>
      </header>

      <div className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2 shadow-[var(--shadow-card)]">
        <button
          onClick={playing ? pause : play}
          aria-label={playing ? "Pause time-lapse" : "Play time-lapse"}
          disabled={timeline.length < 2}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--text-primary)] text-white transition-opacity disabled:opacity-40"
        >
          {playing ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, last)}
          value={replay ?? Math.max(0, last)}
          onChange={(e) => {
            // Dragging takes over from playback.
            setPlaying(false);
            setReplay(Number(e.target.value));
          }}
          aria-label="Time-lapse month"
          className="min-w-0 flex-1 accent-[var(--text-primary)]"
        />
        <span className="w-[4.5rem] shrink-0 text-right text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
          {replaying ? label : "Time-lapse"}
        </span>
        {replaying && (
          <button
            onClick={backToLive}
            className="shrink-0 rounded-lg border border-[var(--border-hairline)] px-2 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Live
          </button>
        )}
      </div>

      <div
        ref={sceneRef}
        // Tapping the scene pauses the time-lapse (and can still select a lot).
        onPointerDown={() => playing && pause()}
        // `isolate` keeps the chips and panel (z-20) under the shell's sticky top bar, also z-20.
        className="relative isolate h-[58vh] min-h-[400px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] shadow-[var(--shadow-card)] lg:h-[calc(100dvh-220px)] lg:min-h-[540px]"
        style={{
          background: night
            ? "linear-gradient(180deg, #0e1734 0%, #1c2a57 60%, #2b3b6b 100%)"
            : "linear-gradient(180deg, #78c6f4 0%, #b4e2fb 52%, #e4f5fd 100%)",
          transition: "background 0.8s ease",
        }}
      >
        <TownScene
          world={world}
          selectedId={selectedId}
          onSelect={setSelectedId}
          traffic={traffic}
          animate={!replaying}
          night={night}
          hideAmounts={hideAmounts}
          sleeperSpot={sleeperSpot}
          canMoveSleeper={!replaying}
          onMoveSleeper={setSleeperSpot}
          view={cameraView}
        />

        {/* z-20: above the signs pinned into the scene (their z-index tops out at 10). */}
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap gap-1.5 pr-3">
          <Chip label={`Income · ${label}`} value={totals.income} color={KIND_META.income.tint} />
          <Chip label={`Spent · ${label}`} value={totals.expense} color={KIND_META.expense.tint} />
          <Chip label="Balances" value={totals.homes} color={KIND_META.home.tint} />
        </div>

        {/* Left-hand corner: the details panel takes the right on a desktop. */}
        <ResetViewButton view={cameraView} className="absolute bottom-3 left-3 z-10" />

        {!hasFlow && !replaying && (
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
            asOf={view.asOf}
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
  /** Time-lapse: the end of the replayed month; a home's history stops there. */
  asOf: Date | null;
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

/** A label/value row; `value` is a currency amount and is masked in privacy mode. */
function Stat({ label, value, tone }: { label: string; value: number; tone?: "good" | "bad" }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <span className="min-w-0 flex-1 text-[var(--text-secondary)]">{label}</span>
      <span
        className={cn(
          "amount shrink-0 font-semibold tabular-nums",
          tone === "good" ? "text-[var(--status-good-text)]" : tone === "bad" ? "text-[var(--status-critical)]" : "text-[var(--text-primary)]",
        )}
      >
        {formatCurrency(value)}
      </span>
    </li>
  );
}

function ProgressBar({ share, color }: { share: number; color: string }) {
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--gridline)]">
      <div className="h-full rounded-full" style={{ width: `${Math.min(1, Math.max(0, share)) * 100}%`, background: color }} />
    </div>
  );
}

function TownHallDetails({ building }: { building: Building }) {
  const goal = building.goal ?? null;
  const reached = goal && goal > 0 ? building.amount / goal : null;
  return (
    <>
      <p className="text-xs text-[var(--text-muted)]">Net worth</p>
      <p className="amount text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(building.amount)}</p>
      {goal === null ? (
        <p className="mt-3 rounded-lg bg-[var(--gridline)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          No net-worth goal for this month — the flag flies white.
        </p>
      ) : (
        <>
          <ProgressBar share={reached ?? 0} color={reached !== null && reached >= 1 ? "#2e9e5b" : "#2a78d6"} />
          <ul className="mt-3 flex flex-col gap-1.5">
            <Stat label="Goal" value={goal} />
            {building.amount >= goal ? (
              <Stat label="Ahead of goal by" value={building.amount - goal} tone="good" />
            ) : (
              <Stat label="Gap to goal" value={goal - building.amount} tone="bad" />
            )}
            <li className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 text-[var(--text-secondary)]">Reached</span>
              <span className="shrink-0 font-semibold tabular-nums text-[var(--text-primary)]">
                {reached === null ? "—" : `${Math.round(reached * 100)}%`}
              </span>
            </li>
          </ul>
        </>
      )}
    </>
  );
}

function LandDetails({ building }: { building: Building }) {
  const land = building.land;
  if (!land) return null;
  return (
    <>
      <p className="text-xs text-[var(--text-muted)]">Payments made</p>
      <p className="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
        {land.paidCount} <span className="text-base font-medium text-[var(--text-muted)]">of {land.total}</span>
      </p>
      <ProgressBar share={land.paidCount / land.total} color={building.color} />
      <ul className="mt-3 flex flex-col gap-1.5">
        <li className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 text-[var(--text-secondary)]">Paid</span>
          <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
            <span className="amount font-semibold text-[var(--text-primary)]">{formatCurrency(land.paidAmount)}</span> of{" "}
            <span className="amount">{formatCurrency(land.payable)}</span>
          </span>
        </li>
        <li className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 text-[var(--text-secondary)]">Next due</span>
          <span className="shrink-0 font-semibold text-[var(--text-primary)]">
            {land.nextDue ? formatFullDate(land.nextDue) : "Fully paid"}
          </span>
        </li>
      </ul>
    </>
  );
}

/**
 * The PITC Payroll office: what's still owed (in USD, like the payroll
 * tracker) and each unpaid invoice — one per person in the queue outside.
 */
function PayrollDetails({ building }: { building: Building }) {
  const unpaid = building.unpaid ?? [];
  const pastDue = unpaid.filter((inv) => inv.pastDue);
  return (
    <>
      <p className="text-xs text-[var(--text-muted)]">Receivable</p>
      <p className="amount text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{formatUsd(building.amount)}</p>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">
        {unpaid.length === 0
          ? "Every invoice is paid — nobody's waiting outside."
          : `${unpaid.length} unpaid ${unpaid.length === 1 ? "invoice" : "invoices"}, ${pastDue.length} past due (over ${PAST_DUE_DAYS} days since the invoice date).`}
      </p>
      {unpaid.length > 0 && (
        <ul className="mt-3 flex flex-col divide-y divide-[var(--border-hairline)]">
          {unpaid.map((inv) => (
            <li key={inv.id} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="w-10 shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]">#{inv.number}</span>
              <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                {shortDate(parseLocalDate(inv.invoiceDate))}
                <span className={cn("ml-1.5 text-xs", inv.pastDue ? "font-semibold text-[var(--status-critical)]" : "text-[var(--text-muted)]")}>
                  {inv.pastDue ? `! ${inv.daysOut} days` : `${inv.daysOut} days`}
                </span>
              </span>
              <span className="amount shrink-0 tabular-nums text-[var(--text-secondary)]">{formatUsd(inv.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** yyyy-mm-dd as a local date — never `new Date(string)`, which parses as UTC. */
function parseLocalDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Side panel on desktop, bottom sheet on a phone — both over the scene. */
function BuildingPanel({ building, flows, transactions, periodRows, periodLabel, asOf, onClose }: BuildingPanelProps) {
  const meta = KIND_META[building.kind];
  const Icon = meta.icon;
  const flowRows = useMemo(() => moneyFlowRows(building, flows), [building, flows]);
  const civic = building.kind === "townhall" || building.kind === "land" || building.kind === "payroll";

  const recent = useMemo(() => {
    if (building.kind === "home") {
      return transactions
        .filter((t) => {
          if (t.asset !== building.name) return false;
          // A home is a balance, so "as of" goes by when the money moved.
          const d = balanceDate(t);
          return !asOf || (d !== null && d <= asOf);
        })
        .sort(newestFirst)
        .slice(0, 6);
    }
    if (building.kind !== "income" && building.kind !== "expense") return [];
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
  }, [building, transactions, periodRows, asOf]);

  const share = pct(building.share);
  const upgrade = building.kind === "home" && !building.vacant ? nextHouse(building.amount) : null;
  const shareOf =
    building.kind === "home" ? "of positive balances" : building.kind === "income" ? `of ${periodLabel} income` : `of ${periodLabel} spending`;

  return (
    <aside
      aria-label={`${building.name} details`}
      className="absolute inset-x-2 bottom-2 z-20 flex max-h-[58%] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/90 shadow-[var(--shadow-card-hover)] backdrop-blur lg:inset-x-auto lg:bottom-3 lg:right-3 lg:top-3 lg:max-h-none lg:w-[340px]"
    >
      <div className="flex items-start gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ background: `color-mix(in srgb, ${building.color} 16%, transparent)`, color: building.color }}
        >
          <Icon size={17} strokeWidth={2.25} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {meta.label} · {building.style}
          </p>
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
        {building.kind === "townhall" ? (
          <TownHallDetails building={building} />
        ) : building.kind === "land" ? (
          <LandDetails building={building} />
        ) : building.kind === "payroll" ? (
          <PayrollDetails building={building} />
        ) : (
          <>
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
            {building.share !== null && <ProgressBar share={building.share} color={building.color} />}
            {building.vacant && (
              <p className="mt-3 rounded-lg bg-[var(--gridline)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                Nothing here in {periodLabel} — the lot is kept so the street doesn&apos;t shift.
              </p>
            )}
            {upgrade && (
              <p className="mt-3 rounded-lg bg-[var(--gridline)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                {building.amount < 0 ? "Back to a shack at " : `Upgrades to a ${upgrade.label.toLowerCase()} at `}
                <span className="amount font-semibold text-[var(--text-primary)]">{formatCurrency(upgrade.min)}</span>
              </p>
            )}
          </>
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

        {!civic && (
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
        )}
      </div>
    </aside>
  );
}

/** Every lot as a plain button — the same selection without needing to find it in 3D. */
function Directory({
  buildings,
  selectedId,
  onSelect,
}: {
  buildings: Building[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {DIRECTORY.map(({ title, kinds, icon: Icon, tint }) => {
        const items = buildings.filter((b) => kinds.includes(b.kind));
        return (
          <section
            key={title}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-4 py-3 shadow-[var(--shadow-card)]"
          >
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Icon size={15} style={{ color: tint }} />
              {title}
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
                        b.vacant && "opacity-60",
                      )}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: b.color }} />
                      <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{b.name}</span>
                      {b.kind === "land" && b.land ? (
                        <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                          {b.land.paidCount}/{b.land.total} paid
                        </span>
                      ) : b.kind === "payroll" ? (
                        <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                          {b.unpaid?.length ?? 0} unpaid · <span className="amount">{formatUsd(b.amount)}</span>
                        </span>
                      ) : (
                        <span className="amount shrink-0 tabular-nums text-[var(--text-secondary)]">
                          {formatCurrency(b.amount)}
                        </span>
                      )}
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
