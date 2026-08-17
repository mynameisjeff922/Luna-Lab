"use client";

import { useMemo } from "react";
import { CalendarCheck, Flame, TrendingUp } from "lucide-react";
import {
  CADENCE_META,
  dailyActivity,
  getConsistency,
  getStreak,
  shortDayLabel,
  type Completion,
  type Task,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

const ACTIVITY_DAYS = 30;
const CONSISTENCY_WINDOW = 30;

/** Heat level 0–4 for the activity strip, scaled against the busiest day. */
function heatLevel(count: number, max: number): number {
  if (count === 0) return 0;
  if (max <= 1) return 4;
  return Math.min(4, Math.ceil((count / max) * 4));
}

const HEAT_BG = [
  "var(--surface-page)",
  "color-mix(in srgb, var(--series-1) 22%, white)",
  "color-mix(in srgb, var(--series-1) 45%, white)",
  "color-mix(in srgb, var(--series-1) 70%, white)",
  "var(--series-1)",
];

export function TaskAnalytics({
  tasks,
  completions,
  today,
}: {
  tasks: Task[];
  completions: Completion[];
  today: Date;
}) {
  const activity = useMemo(() => dailyActivity(completions, ACTIVITY_DAYS, today), [completions, today]);
  const maxCount = useMemo(() => Math.max(1, ...activity.map((a) => a.count)), [activity]);

  const recurring = useMemo(() => tasks.filter((t) => t.cadence !== "once"), [tasks]);

  const stats = useMemo(
    () =>
      recurring
        .map((task) => ({
          task,
          streak: getStreak(task, completions, today),
          consistency: getConsistency(task, completions, CONSISTENCY_WINDOW, today) ?? 0,
        }))
        .sort((a, b) => b.consistency - a.consistency || b.streak - a.streak),
    [recurring, completions, today],
  );

  const headline = useMemo(() => {
    if (stats.length === 0) return { avg: 0, best: 0, activeDays: 0 };
    const avg = Math.round(stats.reduce((s, x) => s + x.consistency, 0) / stats.length);
    const best = Math.max(...stats.map((x) => x.streak));
    const activeDays = activity.filter((a) => a.count > 0).length;
    return { avg, best, activeDays };
  }, [stats, activity]);

  if (stats.length === 0) return null;

  return (
    <section className="mt-6">
      <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Your consistency</h2>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-4 backdrop-blur">
          <div className="flex items-start justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Average consistency
            </p>
            <TrendingUp size={15} className="text-[var(--series-1)]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">{headline.avg}%</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">across your last {CONSISTENCY_WINDOW} periods</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-4 backdrop-blur">
          <div className="flex items-start justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Best streak</p>
            <Flame size={15} className="text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">{headline.best}</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">consecutive periods, current run</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-4 backdrop-blur">
          <div className="flex items-start justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Active days</p>
            <CalendarCheck size={15} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {headline.activeDays}
            <span className="text-sm font-medium text-[var(--text-muted)]"> / {ACTIVITY_DAYS}</span>
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">days with at least one task done</p>
        </div>
      </div>

      {/* Activity strip */}
      <div className="mt-3 rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-4 backdrop-blur">
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Last {ACTIVITY_DAYS} days
        </p>
        <div className="flex flex-wrap gap-1">
          {activity.map((day) => (
            <span
              key={day.date}
              title={`${shortDayLabel(day.date)} — ${day.count} completed`}
              className="h-6 w-6 rounded-[5px] border border-[var(--border-hairline)]"
              style={{ background: HEAT_BG[heatLevel(day.count, maxCount)] }}
            />
          ))}
        </div>
      </div>

      {/* Per-task */}
      <div className="mt-3 rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-4 backdrop-blur">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          By task, last {CONSISTENCY_WINDOW} periods
        </p>
        <ul className="flex flex-col gap-2.5">
          {stats.map(({ task, streak, consistency }) => (
            <li key={task.id} className="flex items-center gap-3">
              <span className="w-40 shrink-0 truncate text-sm text-[var(--text-primary)]" title={task.title}>
                {task.title}
              </span>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  background: `color-mix(in srgb, ${CADENCE_META[task.cadence].accent} 12%, transparent)`,
                  color: CADENCE_META[task.cadence].accent,
                }}
              >
                {CADENCE_META[task.cadence].label}
              </span>
              <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-page)]">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${consistency}%`,
                    background: CADENCE_META[task.cadence].accent,
                  }}
                />
              </div>
              <span
                className={cn(
                  "w-10 shrink-0 text-right text-xs font-semibold tabular-nums",
                  consistency >= 70 ? "text-[var(--status-good-text)]" : "text-[var(--text-secondary)]",
                )}
              >
                {consistency}%
              </span>
              <span className="w-9 shrink-0 text-right text-xs tabular-nums text-[var(--text-muted)]">
                {streak > 0 ? `🔥${streak}` : "—"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
