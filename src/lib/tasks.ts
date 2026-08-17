/**
 * Daily Tasks — cadences, period maths, and consistency stats.
 *
 * Every date here is a LOCAL calendar day (project date rule): periods are
 * derived with getFullYear/getMonth/getDate and formatted by hand, never via
 * new Date(string) or toISOString, both of which shift by timezone and would
 * roll the day over at 08:00 Philippine time instead of midnight.
 */

import { parseIsoDate, toIsoDate } from "@/lib/payroll";

/**
 * The day boundary is pinned to Philippine time rather than read from the
 * device clock. A laptop set to another timezone — or a phone that travels —
 * would otherwise disagree with the laptop about which day a tick belongs to,
 * and the two would fight over the same checklist.
 */
export const APP_TIME_ZONE = "Asia/Manila";

/**
 * Today's calendar date in APP_TIME_ZONE, returned as a Date at local midnight
 * so the period helpers below can use plain getFullYear/getMonth/getDate.
 */
export function todayInAppZone(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(part("year"), part("month") - 1, part("day"));
}

export type Cadence = "daily" | "weekly" | "monthly" | "once";

export const CADENCES: Cadence[] = ["daily", "weekly", "monthly", "once"];

export const CADENCE_META: Record<Cadence, { label: string; plural: string; accent: string }> = {
  daily: { label: "Daily", plural: "days", accent: "var(--series-1)" },
  weekly: { label: "Weekly", plural: "weeks", accent: "var(--series-5)" },
  monthly: { label: "Monthly", plural: "months", accent: "var(--series-3)" },
  once: { label: "One-off", plural: "", accent: "var(--series-6)" },
};

export interface Task {
  id: string;
  title: string;
  cadence: Cadence;
  link: string | null;
  sortOrder: number;
  archived: boolean;
}

export interface TaskRow {
  id: string;
  title: string;
  cadence: Cadence;
  link: string | null;
  sort_order: number;
  archived: boolean;
}

export const rowToTask = (r: TaskRow): Task => ({
  id: r.id,
  title: r.title,
  cadence: r.cadence,
  link: r.link,
  sortOrder: r.sort_order,
  archived: r.archived,
});

/** A completion, keyed by the period it belongs to (yyyy-mm-dd). */
export interface Completion {
  taskId: string;
  periodStart: string;
  /**
   * When it was actually ticked. Distinct from periodStart, which is the start
   * of the containing period — a weekly task ticked on a Thursday has a Monday
   * periodStart, so only this field can answer "which days was I active?".
   */
  completedAt: string | null;
}

export interface CompletionRow {
  task_id: string;
  period_start: string;
  completed_at: string | null;
}

export const rowToCompletion = (r: CompletionRow): Completion => ({
  taskId: r.task_id,
  periodStart: r.period_start,
  completedAt: r.completed_at,
});

/** The APP_TIME_ZONE calendar date of a timestamp, as yyyy-mm-dd. */
export function isoDateInAppZone(timestamp: string): string | null {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return null;
  return toIsoDate(todayInAppZone(d));
}

export function isCadence(value: unknown): value is Cadence {
  return typeof value === "string" && (CADENCES as string[]).includes(value);
}

/** Monday of the week containing `date`. Weeks run Mon–Sun. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // getDay(): 0 = Sunday. Shift so Monday is the week's first day.
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return d;
}

/**
 * The period key a completion on `date` belongs to. `once` tasks use the day
 * they were done — they're "done" whenever any row exists, so the value is
 * only a record of when.
 */
export function periodStartFor(cadence: Cadence, date: Date): string {
  switch (cadence) {
    case "daily":
    case "once":
      return toIsoDate(date);
    case "weekly":
      return toIsoDate(startOfWeek(date));
    case "monthly":
      return toIsoDate(new Date(date.getFullYear(), date.getMonth(), 1));
  }
}

/** Start of the period `offset` periods before the one containing `date`. */
export function periodBefore(cadence: Cadence, date: Date, offset: number): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  switch (cadence) {
    case "daily":
    case "once":
      d.setDate(d.getDate() - offset);
      return toIsoDate(d);
    case "weekly": {
      const monday = startOfWeek(d);
      monday.setDate(monday.getDate() - offset * 7);
      return toIsoDate(monday);
    }
    case "monthly":
      return toIsoDate(new Date(d.getFullYear(), d.getMonth() - offset, 1));
  }
}

/** Completion period keys for one task, newest first. */
function periodsFor(taskId: string, completions: Completion[]): Set<string> {
  const set = new Set<string>();
  for (const c of completions) if (c.taskId === taskId) set.add(c.periodStart);
  return set;
}

export function isDone(task: Task, completions: Completion[], today = new Date()): boolean {
  const periods = periodsFor(task.id, completions);
  // A one-off is done forever once it's been ticked, whenever that was.
  if (task.cadence === "once") return periods.size > 0;
  return periods.has(periodStartFor(task.cadence, today));
}

/**
 * Consecutive completed periods ending with the current one — or with the
 * previous one if today isn't done yet. A daily task you haven't got to
 * *yet* today shouldn't read as a broken streak; one you missed *yesterday*
 * should.
 */
export function getStreak(task: Task, completions: Completion[], today = new Date()): number {
  if (task.cadence === "once") return isDone(task, completions, today) ? 1 : 0;
  const periods = periodsFor(task.id, completions);
  if (periods.size === 0) return 0;

  const start = periods.has(periodStartFor(task.cadence, today)) ? 0 : 1;
  let streak = 0;
  for (let offset = start; ; offset++) {
    if (!periods.has(periodBefore(task.cadence, today, offset))) break;
    streak++;
    if (streak > 999) break; // pathological guard
  }
  return streak;
}

/**
 * Share of the last `window` periods that were completed, as 0–100. Counts the
 * current period only once it's done, so an unfinished today can't drag the
 * figure down mid-morning.
 */
export function getConsistency(
  task: Task,
  completions: Completion[],
  window = 30,
  today = new Date(),
): number | null {
  if (task.cadence === "once") return null;
  const periods = periodsFor(task.id, completions);
  const currentDone = periods.has(periodStartFor(task.cadence, today));

  let hits = 0;
  let considered = 0;
  for (let offset = currentDone ? 0 : 1; considered < window; offset++) {
    if (periods.has(periodBefore(task.cadence, today, offset))) hits++;
    considered++;
  }
  return Math.round((hits / window) * 100);
}

/** Completed / total for the tasks due in the current period, by cadence. */
export function progressFor(
  tasks: Task[],
  completions: Completion[],
  cadence: Cadence,
  today = new Date(),
): { done: number; total: number } {
  const set = tasks.filter((t) => !t.archived && t.cadence === cadence);
  return { done: set.filter((t) => isDone(t, completions, today)).length, total: set.length };
}

/**
 * Per-day completion counts across the trailing `days`, oldest first — the
 * heatmap series.
 *
 * Buckets on completedAt, NOT periodStart: a weekly task ticked on Thursday
 * carries a Monday periodStart, and counting that would mark Monday as an
 * active day when nothing was actually done then.
 */
export function dailyActivity(
  completions: Completion[],
  days = 30,
  today = new Date(),
): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const c of completions) {
    const day = c.completedAt ? isoDateInAppZone(c.completedAt) : c.periodStart;
    if (day) counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const out: { date: string; count: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = toIsoDate(d);
    out.push({ date: key, count: counts.get(key) ?? 0 });
  }
  return out;
}

/** "Mon 18" — short label for the activity strip. */
export function shortDayLabel(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
}
