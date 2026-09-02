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
  /**
   * yyyy-mm-dd (Manila) the task was created. Periods before this are not
   * misses - the task did not exist yet - so the grid excludes them from its
   * done/missed counts and percentage.
   */
  createdAt: string | null;
    /** Optional deadline, yyyy-mm-dd. Only surfaced for one-off tasks. */
  dueDate: string | null;
}

export interface TaskRow {
  id: string;
  title: string;
  cadence: Cadence;
  link: string | null;
  sort_order: number;
  archived: boolean;
  created_at: string | null;
  due_date: string | null;
}

export const rowToTask = (r: TaskRow): Task => ({
  id: r.id,
  title: r.title,
  cadence: r.cadence,
  link: r.link,
  sortOrder: r.sort_order,
  archived: r.archived,
  createdAt: r.created_at ? isoDateInAppZone(r.created_at) : null,
  dueDate: r.due_date,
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

// ── Month grid ──────────────────────────────────────────────────────────────
//
// The board renders a habit-tracker matrix: one row per task, one column per
// day (or per week) of the month being viewed. Everything below turns a month
// anchor into the period keys that grid needs.

/** First of the month containing `date`. */
export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Every calendar day of the anchor's month, in order. */
export function daysInMonth(monthAnchor: Date): Date[] {
  const year = monthAnchor.getFullYear();
  const month = monthAnchor.getMonth();
  const last = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: last }, (_, i) => new Date(year, month, i + 1));
}

/**
 * The month's days grouped into Mon–Sun weeks. The first and last groups are
 * partial whenever the month doesn't start on a Monday, which is why this
 * returns the actual days rather than a fixed 7-wide grid.
 */
export function weeksInMonth(monthAnchor: Date): Date[][] {
  const weeks: Date[][] = [];
  let current: Date[] = [];
  for (const day of daysInMonth(monthAnchor)) {
    // Start a new group on Monday, unless we haven't opened one yet.
    if (day.getDay() === 1 && current.length > 0) {
      weeks.push(current);
      current = [];
    }
    current.push(day);
  }
  if (current.length > 0) weeks.push(current);
  return weeks;
}

/** Monday key for each week group of the month — the weekly grid's columns. */
export function weekStartsInMonth(monthAnchor: Date): string[] {
  return weeksInMonth(monthAnchor).map((week) => toIsoDate(startOfWeek(week[0])));
}

/** "Aug 3 – Aug 9" for a week group. */
export function weekRangeLabel(week: Date[]): string {
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return week.length === 1 ? fmt(week[0]) : `${fmt(week[0])} – ${fmt(week[week.length - 1])}`;
}

export function monthLabel(monthAnchor: Date): string {
  return monthAnchor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** Same calendar month? */
export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/**
 * Whether a blank in this period should count against the task: not in the
 * future, and not before the task existed. A task added mid-month must not
 * read as having missed the first half of it.
 *
 * This governs the STATS only - see isFuturePeriod for what is clickable.
 * Past days before creation stay tickable so history can be backfilled.
 */
export function isEligiblePeriod(task: Task, periodKey: string, currentPeriodKey: string): boolean {
  if (periodKey > currentPeriodKey) return false;
  if (!task.createdAt) return true;
  // Compare against the created day's own period so a weekly task created
  // mid-week still counts that week.
  const createdPeriod = periodStartFor(task.cadence, parseIsoDate(task.createdAt));
  return periodKey >= createdPeriod;
}

/** Cells after the current period are inert - you cannot pre-tick tomorrow. */
export function isFuturePeriod(periodKey: string, currentPeriodKey: string): boolean {
  return periodKey > currentPeriodKey;
}

export interface PeriodStats {
  done: number;
  missed: number;
  /** null when no period was eligible yet — "—" rather than a misleading 0%. */
  pct: number | null;
}

/** Done/missed across the supplied period keys, ignoring ineligible ones. */
export function statsForPeriods(
  task: Task,
  completions: Completion[],
  periodKeys: string[],
  currentPeriodKey: string,
): PeriodStats {
  const periods = new Set(completions.filter((c) => c.taskId === task.id).map((c) => c.periodStart));
  let done = 0;
  let missed = 0;
  for (const key of periodKeys) {
    // The future is not knowable, so it is neither done nor missed.
    if (key > currentPeriodKey) continue;
    // A tick counts wherever it lands, including a day backfilled from before
    // the task was created - you did the thing, the app just did not exist yet.
    if (periods.has(key)) {
      done++;
      continue;
    }
    // A blank only counts against you once the task actually existed.
    if (isEligiblePeriod(task, key, currentPeriodKey)) missed++;
  }
  const total = done + missed;
  return { done, missed, pct: total === 0 ? null : Math.round((done / total) * 100) };
}

/** Completions per day of the month, keyed yyyy-mm-dd — drives "best day". */
export function completionsByDay(completions: Completion[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of completions) {
    const day = c.completedAt ? isoDateInAppZone(c.completedAt) : c.periodStart;
    if (day) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return counts;
}

/**
 * Consecutive days ending today (or yesterday, if nothing is done yet today)
 * on which at least one task was completed. The headline "current streak".
 */
export function activeDayStreak(completions: Completion[], today: Date): number {
  const byDay = completionsByDay(completions);
  const has = (offset: number) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    return (byDay.get(toIsoDate(d)) ?? 0) > 0;
  };
  let streak = 0;
  for (let offset = has(0) ? 0 : 1; offset < 3650; offset++) {
    if (!has(offset)) break;
    streak++;
  }
  return streak;
}
// ── Deadlines ───────────────────────────────────────────────────────────────

export type DueStatus = "overdue" | "today" | "tomorrow" | "upcoming";

/**
 * Urgency relative to the Manila calendar day. Compared as yyyy-mm-dd strings,
 * which sort chronologically, so no Date parsing and no timezone can creep in.
 */
export function dueStatusFor(dueDate: string, today: Date): DueStatus {
  const todayIso = toIsoDate(today);
  if (dueDate < todayIso) return "overdue";
  if (dueDate === todayIso) return "today";
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (dueDate === toIsoDate(tomorrow)) return "tomorrow";
  return "upcoming";
}

/** Whole days from today to the deadline; negative once it has passed. */
export function daysUntilDue(dueDate: string, today: Date): number {
  const due = parseIsoDate(dueDate);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - start.getTime()) / 86_400_000);
}

/** Label for the deadline chip. */
export function dueLabel(dueDate: string, today: Date): string {
  const status = dueStatusFor(dueDate, today);
  if (status === "today") return "Due today";
  if (status === "tomorrow") return "Due tomorrow";
  if (status === "overdue") {
    const late = Math.abs(daysUntilDue(dueDate, today));
    return late === 1 ? "1 day overdue" : `${late} days overdue`;
  }
  const days = daysUntilDue(dueDate, today);
  if (days <= 7) return `in ${days} days`;
  return parseIsoDate(dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Soonest deadline first, undated last, then alphabetical. */
export function byDueDate(a: Task, b: Task): number {
  if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title);
  if (a.dueDate) return -1;
  if (b.dueDate) return 1;
  return a.title.localeCompare(b.title);
}

// ── Subtasks ────────────────────────────────────────────────────────────────
//
// A parent task can be satisfied by alternative routes. Subtasks are grouped,
// and completing EVERY subtask in ANY ONE group completes the parent for that
// period. A group of one (Badminton) is therefore a standalone shortcut.

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  /** Subtasks sharing a groupKey must ALL be done together. */
  groupKey: string;
  sortOrder: number;
  archived: boolean;
}

export interface SubtaskRow {
  id: string;
  task_id: string;
  title: string;
  group_key: string;
  sort_order: number;
  archived: boolean;
}

export const rowToSubtask = (r: SubtaskRow): Subtask => ({
  id: r.id,
  taskId: r.task_id,
  title: r.title,
  groupKey: r.group_key,
  sortOrder: r.sort_order,
  archived: r.archived,
});

export interface SubtaskCompletion {
  subtaskId: string;
  periodStart: string;
}

export interface SubtaskCompletionRow {
  subtask_id: string;
  period_start: string;
}

export const rowToSubtaskCompletion = (r: SubtaskCompletionRow): SubtaskCompletion => ({
  subtaskId: r.subtask_id,
  periodStart: r.period_start,
});

/** Active subtasks of one task, in display order, grouped by route. */
export function groupSubtasks(subtasks: Subtask[]): Map<string, Subtask[]> {
  const groups = new Map<string, Subtask[]>();
  for (const s of subtasks) {
    if (s.archived) continue;
    const list = groups.get(s.groupKey) ?? [];
    list.push(s);
    groups.set(s.groupKey, list);
  }
  for (const list of groups.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);
  return groups;
}

/**
 * Is the parent satisfied for this period? True when every subtask of at least
 * one group is ticked. An empty group cannot satisfy anything.
 */
export function isSatisfiedBySubtasks(
  subtasks: Subtask[],
  done: Set<string>,
  periodKey: string,
): boolean {
  for (const group of groupSubtasks(subtasks).values()) {
    if (group.length === 0) continue;
    if (group.every((s) => done.has(`${s.id}|${periodKey}`))) return true;
  }
  return false;
}

/**
 * Parent completions implied by subtask ticks.
 *
 * Derived rather than stored: the parent's state is a pure function of its
 * subtasks, and writing it to task_completions as well would create a second
 * source of truth that could drift. Only periods with some subtask activity
 * are considered, so this stays cheap.
 */
export function derivedParentCompletions(
  subtasks: Subtask[],
  subtaskCompletions: SubtaskCompletion[],
): Completion[] {
  if (subtasks.length === 0) return [];

  const byTask = new Map<string, Subtask[]>();
  const taskOf = new Map<string, string>();
  for (const s of subtasks) {
    taskOf.set(s.id, s.taskId);
    const list = byTask.get(s.taskId) ?? [];
    list.push(s);
    byTask.set(s.taskId, list);
  }

  const done = new Set(subtaskCompletions.map((c) => `${c.subtaskId}|${c.periodStart}`));

  // Which periods to test, per parent: only those where something was ticked.
  const periodsByTask = new Map<string, Set<string>>();
  for (const c of subtaskCompletions) {
    const taskId = taskOf.get(c.subtaskId);
    if (!taskId) continue;
    const set = periodsByTask.get(taskId) ?? new Set<string>();
    set.add(c.periodStart);
    periodsByTask.set(taskId, set);
  }

  const out: Completion[] = [];
  for (const [taskId, periods] of periodsByTask) {
    const group = byTask.get(taskId) ?? [];
    for (const periodKey of periods) {
      if (isSatisfiedBySubtasks(group, done, periodKey)) {
        out.push({ taskId, periodStart: periodKey, completedAt: null });
      }
    }
  }
  return out;
}

/**
 * Completions to render with: stored rows, plus parent state derived from
 * subtasks.
 *
 * A stored parent row is dropped ONLY for periods where that task has subtask
 * activity — there, the subtasks are the truth and a leftover manual tick
 * would contradict them. Periods with no subtask activity keep their stored
 * row, because those are genuine manual ticks from before the task gained
 * subtasks, and silently hiding that history would rewrite the past.
 */
export function mergeCompletions(
  stored: Completion[],
  subtasks: Subtask[],
  subtaskCompletions: SubtaskCompletion[],
): Completion[] {
  const active = subtasks.filter((s) => !s.archived);
  if (active.length === 0) return stored;

  const taskOf = new Map(active.map((s) => [s.id, s.taskId]));

  // Periods where subtasks were actually used, per parent.
  const superseded = new Set<string>();
  for (const c of subtaskCompletions) {
    const taskId = taskOf.get(c.subtaskId);
    if (taskId) superseded.add(`${taskId}|${c.periodStart}`);
  }

  return [
    ...stored.filter((c) => !superseded.has(`${c.taskId}|${c.periodStart}`)),
    ...derivedParentCompletions(active, subtaskCompletions),
  ];
}

/** How far through the best route the parent is, for a progress hint like "3/5". */
export function subtaskProgress(
  subtasks: Subtask[],
  done: Set<string>,
  periodKey: string,
): { done: number; total: number } {
  let best = { done: 0, total: 0 };
  for (const group of groupSubtasks(subtasks).values()) {
    if (group.length === 0) continue;
    const hits = group.filter((s) => done.has(`${s.id}|${periodKey}`)).length;
    // Prefer the route closest to completion, by share rather than raw count.
    if (best.total === 0 || hits / group.length > best.done / best.total) {
      best = { done: hits, total: group.length };
    }
  }
  return best;
}
