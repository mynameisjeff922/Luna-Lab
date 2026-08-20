"use client";

import { useMemo } from "react";
import { BarChart3, CheckCircle2, Flame, Trophy } from "lucide-react";
import {
  activeDayStreak,
  completionsByDay,
  daysInMonth,
  isSameMonth,
  statsForPeriods,
  type Completion,
  type Task,
} from "@/lib/tasks";
import { parseIsoDate, toIsoDate } from "@/lib/payroll";

/**
 * The four headline figures above the grid. All are scoped to the month being
 * viewed except the streak, which is a live "right now" number and would be
 * meaningless recomputed against a month you are only browsing.
 */
export function TaskOverview({
  dailyTasks,
  completions,
  monthAnchor,
  today,
  currentDayKey,
}: {
  dailyTasks: Task[];
  completions: Completion[];
  monthAnchor: Date;
  today: Date;
  currentDayKey: string;
}) {
  const dayKeys = useMemo(() => daysInMonth(monthAnchor).map(toIsoDate), [monthAnchor]);

  const dailyAverage = useMemo(() => {
    const pcts = dailyTasks
      .map((t) => statsForPeriods(t, completions, dayKeys, currentDayKey).pct)
      .filter((p): p is number => p !== null);
    if (pcts.length === 0) return null;
    return Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
  }, [dailyTasks, completions, dayKeys, currentDayKey]);

  const monthCompletions = useMemo(() => {
    const inMonth = new Set(dayKeys);
    const byDay = completionsByDay(completions);
    let total = 0;
    let bestDay: string | null = null;
    let bestCount = 0;
    for (const [day, count] of byDay) {
      if (!inMonth.has(day)) continue;
      total += count;
      if (count > bestCount) {
        bestCount = count;
        bestDay = day;
      }
    }
    return { total, bestDay, bestCount };
  }, [completions, dayKeys]);

  const streak = useMemo(() => activeDayStreak(completions, today), [completions, today]);
  const viewingCurrentMonth = isSameMonth(monthAnchor, today);

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat
        icon={<BarChart3 size={15} className="text-[var(--series-1)]" />}
        label="Daily average"
        value={dailyAverage === null ? "—" : `${dailyAverage}%`}
        hint="across daily tasks"
      />
      <Stat
        icon={<Trophy size={15} className="text-amber-500" />}
        label="Best day"
        value={monthCompletions.bestDay ? `${monthCompletions.bestCount}` : "—"}
        hint={
          monthCompletions.bestDay
            ? parseIsoDate(monthCompletions.bestDay).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })
            : "nothing yet"
        }
      />
      <Stat
        icon={<Flame size={15} className="text-orange-500" />}
        label="Current streak"
        value={`${streak}`}
        // Deliberately not month-scoped: a streak is about now, not about
        // whichever month happens to be on screen.
        hint={viewingCurrentMonth ? "days in a row" : "days in a row (live)"}
      />
      <Stat
        icon={<CheckCircle2 size={15} className="text-emerald-600" />}
        label="Total completed"
        value={`${monthCompletions.total}`}
        hint="this month"
      />
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-hairline)] bg-white/85 p-3.5 backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
        {icon}
      </div>
      <p className="mt-1.5 text-xl font-bold tabular-nums text-[var(--text-primary)]">{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{hint}</p>
    </div>
  );
}
