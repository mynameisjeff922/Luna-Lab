"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, ArrowLeft, ChevronLeft, ChevronRight, Plus, RotateCcw } from "lucide-react";
import {
  CADENCES,
  CADENCE_META,
  daysInMonth,
  isSameMonth,
  monthLabel,
  periodStartFor,
  startOfMonth,
  weekRangeLabel,
  weeksInMonth,
  todayInAppZone,
  mergeCompletions,
  type Cadence,
  type Completion,
  type Subtask,
  type SubtaskCompletion,
  type Task,
} from "@/lib/tasks";
import { toIsoDate } from "@/lib/payroll";
import { TaskGrid, type GridColumn, type GridGroup } from "@/components/tasks/task-grid";
import { TaskOverview } from "@/components/tasks/task-overview";
import { TaskOnceList } from "@/components/tasks/task-once-list";
import { TaskTodayList } from "@/components/tasks/task-today-list";
import { cn } from "@/lib/utils";
import type { TaskBoardData } from "@/lib/tasks-server";

const JSON_HEADERS = { "Content-Type": "application/json" };
const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * `initial` is the board as the server read it, so the page arrives filled in
 * instead of empty-then-populated. null means the server read failed; the
 * board then loads from the API itself and shows that error if it fails too.
 */
export function TaskBoard({ initial = null }: { initial?: TaskBoardData | null }) {
  // Philippine calendar day, not the device's. Re-checked below so a tab left
  // open overnight rolls over instead of showing yesterday.
  const [today, setToday] = useState(() => todayInAppZone());
  const [monthAnchor, setMonthAnchor] = useState(() => startOfMonth(todayInAppZone()));
  const [showArchived, setShowArchived] = useState(false);
  // null means "follow the screen size"; an explicit pick sticks for the session.
  const [viewChoice, setViewChoice] = useState<"today" | "month" | null>(null);
  // null until measured: the board now arrives server-rendered, and guessing
  // "wide" would paint the 31-column grid on a phone before swapping it out.
  const [isNarrow, setIsNarrow] = useState<boolean | null>(null);

  const [tasks, setTasks] = useState<Task[]>(initial?.tasks ?? []);
  const [completions, setCompletions] = useState<Completion[]>(initial?.completions ?? []);
  const [subtasks, setSubtasks] = useState<Subtask[]>(initial?.subtasks ?? []);
  const [subtaskCompletions, setSubtaskCompletions] = useState<SubtaskCompletion[]>(
    initial?.subtaskCompletions ?? [],
  );
  const [loaded, setLoaded] = useState(initial !== null);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const [draft, setDraft] = useState("");
  const [draftCadence, setDraftCadence] = useState<Cadence>("daily");
  const [editingId, setEditingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/tasks");
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Couldn't load tasks.");
      return;
    }
    const data = (await res.json()) as {
      tasks: Task[];
      completions: Completion[];
      subtasks?: Subtask[];
      subtaskCompletions?: SubtaskCompletion[];
    };
    setTasks(data.tasks);
    setCompletions(data.completions);
    setSubtasks(data.subtasks ?? []);
    setSubtaskCompletions(data.subtaskCompletions ?? []);
  }, []);

  useEffect(() => {
    if (initial) return;
    (async () => {
      await refresh();
      setLoaded(true);
    })();
  }, [initial, refresh]);

  // A 31-column grid cannot work on a phone, so narrow screens open on the
  // Today checklist instead. Desktop is untouched.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsNarrow(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const now = todayInAppZone();
      setToday((prev) => (now.getTime() === prev.getTime() ? prev : now));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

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

  /**
   * Tick or un-tick one cell. The grid lets you fill in a day you forgot, so
   * the period is whichever cell was clicked rather than always "now".
   */
  const toggleCell = (task: Task, periodKey: string) => {
    const done = completions.some((c) => c.taskId === task.id && c.periodStart === periodKey);

    if (done) {
      setCompletions((prev) => prev.filter((c) => !(c.taskId === task.id && c.periodStart === periodKey)));
      void write(() =>
        fetch("/api/tasks/completions", {
          method: "DELETE",
          headers: JSON_HEADERS,
          body: JSON.stringify({ taskId: task.id, periodStart: periodKey }),
        }),
      );
    } else {
      setCompletions((prev) => [
        ...prev,
        { taskId: task.id, periodStart: periodKey, completedAt: new Date().toISOString() },
      ]);
      void write(() =>
        fetch("/api/tasks/completions", {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ taskId: task.id, periodStart: periodKey }),
        }),
      );
    }
  };

  const addTask = async () => {
    const title = draft.trim();
    if (!title) return;
    const id = crypto.randomUUID();
    const sortOrder = Math.max(0, ...tasks.map((t) => t.sortOrder)) + 10;
    setTasks((prev) => [
      ...prev,
      {
        id,
        title,
        cadence: draftCadence,
        link: null,
        sortOrder,
        archived: false,
        createdAt: toIsoDate(today),
        dueDate: null,
      },
    ]);
    setDraft("");
    const ok = await write(() =>
      fetch("/api/tasks", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id, title, cadence: draftCadence, sortOrder }),
      }),
    );
    if (ok) await refresh();
  };

  /** Renaming keeps the task id, so its history and streak survive. */
  const renameTask = (task: Task, next: string) => {
    setEditingId(null);
    const title = next.trim();
    if (!title || title === task.title) return;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, title } : t)));
    void write(() =>
      fetch("/api/tasks", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: task.id, patch: { title } }),
      }),
    );
  };

  /** The server re-keys existing completions to the new cadence. */
  const changeCadence = async (task: Task, cadence: Cadence) => {
    if (cadence === task.cadence) return;
    setEditingId(null);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, cadence } : t)));
    const ok = await write(() =>
      fetch("/api/tasks", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: task.id, patch: { cadence } }),
      }),
    );
    if (ok) await refresh();
  };

  /** Set or clear a one-off deadline. null clears it. */
  const setDueDate = (task: Task, dueDate: string | null) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, dueDate } : t)));
    void write(() =>
      fetch("/api/tasks", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: task.id, patch: { dueDate } }),
      }),
    );
  };

  // ── Subtasks ──────────────────────────────────────────────────────────────

  const subtaskDone = useMemo(
    () => new Set(subtaskCompletions.map((c) => `${c.subtaskId}|${c.periodStart}`)),
    [subtaskCompletions],
  );

  const subtasksByTask = useMemo(() => {
    const map = new Map<string, Subtask[]>();
    for (const sub of subtasks) {
      const list = map.get(sub.taskId) ?? [];
      list.push(sub);
      map.set(sub.taskId, list);
    }
    return map;
  }, [subtasks]);

  /**
   * What the grid and every stat read. A parent with subtasks has its own
   * completion DERIVED from them rather than stored, so the two can never
   * disagree — see mergeCompletions.
   */
  const effectiveCompletions = useMemo(
    () => mergeCompletions(completions, subtasks, subtaskCompletions),
    [completions, subtasks, subtaskCompletions],
  );

  const toggleSubtask = (subtask: Subtask, periodKey: string) => {
    const done = subtaskDone.has(`${subtask.id}|${periodKey}`);
    if (done) {
      setSubtaskCompletions((prev) =>
        prev.filter((c) => !(c.subtaskId === subtask.id && c.periodStart === periodKey)),
      );
    } else {
      setSubtaskCompletions((prev) => [...prev, { subtaskId: subtask.id, periodStart: periodKey }]);
    }
    void write(() =>
      fetch("/api/tasks/subtasks/completions", {
        method: done ? "DELETE" : "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ subtaskId: subtask.id, periodStart: periodKey }),
      }),
    );
  };

  const addSubtask = async (taskId: string, title: string, groupKey: string) => {
    const id = crypto.randomUUID();
    const siblings = subtasksByTask.get(taskId) ?? [];
    const sortOrder = Math.max(0, ...siblings.map((s) => s.sortOrder)) + 10;
    setSubtasks((prev) => [...prev, { id, taskId, title, groupKey, sortOrder, archived: false }]);
    const ok = await write(() =>
      fetch("/api/tasks/subtasks", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id, taskId, title, groupKey, sortOrder }),
      }),
    );
    if (ok) await refresh();
  };

  const renameSubtask = (subtask: Subtask, next: string) => {
    const title = next.trim();
    if (!title || title === subtask.title) return;
    setSubtasks((prev) => prev.map((s) => (s.id === subtask.id ? { ...s, title } : s)));
    void write(() =>
      fetch("/api/tasks/subtasks", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: subtask.id, patch: { title } }),
      }),
    );
  };

  const deleteSubtask = (subtask: Subtask) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== subtask.id));
    setSubtaskCompletions((prev) => prev.filter((c) => c.subtaskId !== subtask.id));
    void write(() =>
      fetch("/api/tasks/subtasks", {
        method: "DELETE",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: subtask.id }),
      }),
    );
  };

  /** Archive, never delete — deleting would cascade the history away. */
  const setArchived = (task: Task, archived: boolean) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, archived } : t)));
    void write(() =>
      fetch("/api/tasks", {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: task.id, patch: { archived } }),
      }),
    );
  };

  const active = useMemo(() => tasks.filter((t) => !t.archived), [tasks]);
  const archived = useMemo(() => tasks.filter((t) => t.archived), [tasks]);
  const byCadence = (c: Cadence) => active.filter((t) => t.cadence === c);

  const todayKey = toIsoDate(today);
  const currentWeekKey = periodStartFor("weekly", today);
  const currentMonthKey = periodStartFor("monthly", today);

  // ── Daily columns: every day of the month, grouped into Mon–Sun weeks ──────
  const { dailyColumns, dailyGroups } = useMemo(() => {
    const weeks = weeksInMonth(monthAnchor);
    const cols: GridColumn[] = [];
    const groups: GridGroup[] = [];
    weeks.forEach((week, i) => {
      groups.push({ label: `Week ${i + 1}`, span: week.length });
      for (const day of week) {
        const key = toIsoDate(day);
        cols.push({
          key,
          label: WEEKDAY_LETTERS[day.getDay()],
          sub: String(day.getDate()),
          isToday: key === todayKey,
          isWeekend: day.getDay() === 0 || day.getDay() === 6,
        });
      }
    });
    return { dailyColumns: cols, dailyGroups: groups };
  }, [monthAnchor, todayKey]);

  // ── Weekly columns: one per week group of the month ───────────────────────
  const weeklyColumns = useMemo<GridColumn[]>(
    () =>
      weeksInMonth(monthAnchor).map((week, i) => {
        const key = periodStartFor("weekly", week[0]);
        return { key, label: `W${i + 1}`, sub: weekRangeLabel(week), isToday: key === currentWeekKey };
      }),
    [monthAnchor, currentWeekKey],
  );

  // ── Monthly columns: this month plus the five before it, for context ──────
  const monthlyColumns = useMemo<GridColumn[]>(() => {
    const cols: GridColumn[] = [];
    for (let back = 5; back >= 0; back--) {
      const d = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() - back, 1);
      const key = toIsoDate(d);
      cols.push({
        key,
        label: d.toLocaleDateString("en-US", { month: "short" }),
        sub: String(d.getFullYear()).slice(2),
        isToday: key === currentMonthKey,
      });
    }
    return cols;
  }, [monthAnchor, currentMonthKey]);

  const onceTasks = byCadence("once");
  const view = viewChoice ?? (isNarrow === null ? null : isNarrow ? "today" : "month");
  const periodKeyFor = (cadence: Cadence) => periodStartFor(cadence, today);
  const viewingCurrentMonth = isSameMonth(monthAnchor, today);
  const monthDayCount = daysInMonth(monthAnchor).length;

  const shiftMonth = (delta: number) =>
    setMonthAnchor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-[1180px] flex-col px-4 py-7 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/"
            className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft size={15} />
            Home
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Daily Tasks</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            {today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} — tick any
            day you missed; each cell is its own record.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-white/85 px-1.5 py-1.5 backdrop-blur">
          <button
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-page)]"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[124px] text-center text-sm font-semibold text-[var(--text-primary)]">
            {monthLabel(monthAnchor)}
          </span>
          <button
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-page)]"
          >
            <ChevronRight size={16} />
          </button>
          {!viewingCurrentMonth && (
            <button
              onClick={() => setMonthAnchor(startOfMonth(today))}
              className="ml-0.5 rounded-lg bg-[var(--series-1)] px-2.5 py-1 text-xs font-semibold text-white"
            >
              Today
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--status-critical)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-critical)_8%,white)] px-4 py-2.5 text-sm text-[var(--status-critical)]">
          <span>{error}</span>
          {needsAuth && (
            <Link href="/login?next=/tasks" className="font-semibold underline underline-offset-2">
              Sign in
            </Link>
          )}
        </div>
      )}

      {loaded && isNarrow && active.length > 0 && (
        <div className="mt-4 flex rounded-xl border border-[var(--border-hairline)] bg-white/85 p-1 backdrop-blur">
          {(["today", "month"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setViewChoice(v)}
              className={cn(
                "min-h-[40px] flex-1 rounded-lg text-sm font-semibold capitalize transition-colors",
                view === v ? "bg-[var(--series-1)] text-white" : "text-[var(--text-secondary)]",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      )}

      {loaded && active.length > 0 && (
        <div className="mt-4">
          <TaskOverview
            dailyTasks={byCadence("daily")}
            completions={effectiveCompletions}
            monthAnchor={monthAnchor}
            today={today}
            currentDayKey={todayKey}
          />
        </div>
      )}

      {/* Add */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          aria-label="New task"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
          placeholder="Add a task… (press Enter)"
          className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-white/85 px-4 text-sm text-[var(--text-primary)] shadow-sm outline-none backdrop-blur placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
        />
        <select
          aria-label="How often"
          value={draftCadence}
          onChange={(e) => setDraftCadence(e.target.value as Cadence)}
          className="h-11 rounded-xl border border-[var(--border-hairline)] bg-white/85 px-3 text-sm text-[var(--text-secondary)] shadow-sm outline-none backdrop-blur focus:border-[var(--series-1)]"
        >
          {CADENCES.map((c) => (
            <option key={c} value={c}>
              {CADENCE_META[c].label}
            </option>
          ))}
        </select>
        <button
          onClick={addTask}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white shadow-md transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-md"
        >
          <Plus size={16} />
          Add
        </button>
      </div>

      {view === null ? null : view === "today" ? (
        <div className="mt-4">
          <TaskTodayList
            tasks={active}
            completions={effectiveCompletions}
            today={today}
            periodKeyFor={periodKeyFor}
            subtasksByTask={subtasksByTask}
            subtaskDone={subtaskDone}
            onToggle={toggleCell}
            onToggleSubtask={toggleSubtask}
          />
        </div>
      ) : (
      <div className="mt-4 flex flex-col gap-4">
        <TaskGrid
          cadence="daily"
          tasks={byCadence("daily")}
          completions={effectiveCompletions}
          columns={dailyColumns}
          groups={dailyGroups}
          currentPeriodKey={todayKey}
          editingId={editingId}
          onStartEdit={setEditingId}
          onRename={renameTask}
          onCadence={changeCadence}
          onArchive={(t) => setArchived(t, true)}
          onToggle={toggleCell}
          subtasksByTask={subtasksByTask}
          subtaskDone={subtaskDone}
          onToggleSubtask={toggleSubtask}
          onRenameSubtask={renameSubtask}
          onDeleteSubtask={deleteSubtask}
          onAddSubtask={addSubtask}
          emptyHint="No daily tasks yet — add one above."
        />

        <TaskGrid
          cadence="weekly"
          tasks={byCadence("weekly")}
          completions={effectiveCompletions}
          columns={weeklyColumns}
          currentPeriodKey={currentWeekKey}
          editingId={editingId}
          onStartEdit={setEditingId}
          onRename={renameTask}
          onCadence={changeCadence}
          onArchive={(t) => setArchived(t, true)}
          onToggle={toggleCell}
          emptyHint="No weekly tasks yet — add one above and choose Weekly."
        />

        <TaskGrid
          cadence="monthly"
          tasks={byCadence("monthly")}
          completions={effectiveCompletions}
          columns={monthlyColumns}
          currentPeriodKey={currentMonthKey}
          editingId={editingId}
          onStartEdit={setEditingId}
          onRename={renameTask}
          onCadence={changeCadence}
          onArchive={(t) => setArchived(t, true)}
          onToggle={toggleCell}
          emptyHint="No monthly tasks yet — add one above and choose Monthly."
        />

        {/* One-offs are not a recurring grid: no period to repeat, so they get
            deadlines instead and drop off the list once ticked. */}
        <TaskOnceList
          tasks={onceTasks}
          completions={effectiveCompletions}
          today={today}
          editingId={editingId}
          onStartEdit={setEditingId}
          onRename={renameTask}
          onCadence={changeCadence}
          onArchive={(t) => setArchived(t, true)}
          onDueDate={setDueDate}
          onToggle={(task) => {
            // A one-off may have been ticked on any past day, so clear by task
            // rather than by a particular date.
            const existing = completions.find((c) => c.taskId === task.id);
            if (existing) {
              setCompletions((prev) => prev.filter((c) => c.taskId !== task.id));
              void write(() =>
                fetch("/api/tasks/completions", {
                  method: "DELETE",
                  headers: JSON_HEADERS,
                  body: JSON.stringify({ taskId: task.id }),
                }),
              );
            } else {
              toggleCell(task, todayKey);
            }
          }}
        />
        </div>
      )}

      <div className="mt-4 flex flex-col gap-4">
        {loaded && active.length === 0 && (
          <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-12 text-center text-sm text-[var(--text-muted)]">
            No tasks yet — add your first one above.
          </p>
        )}

        {archived.length > 0 && (
          <section className="rounded-2xl border border-[var(--border-hairline)] bg-white/60 p-4 backdrop-blur">
            <button onClick={() => setShowArchived((v) => !v)} className="flex w-full items-center gap-2 text-left">
              <Archive size={14} className="text-[var(--text-muted)]" />
              <h2 className="text-sm font-semibold text-[var(--text-secondary)]">Archived</h2>
              <span className="ml-auto rounded-full bg-[var(--surface-page)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--text-muted)]">
                {archived.length}
              </span>
            </button>

            {showArchived && (
              <>
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  No longer part of the routine, but their history still counts toward past stats.
                </p>
                <ul className="mt-2.5 flex animate-reveal flex-col gap-1.5">
                  {archived.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white/70 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 break-words text-sm text-[var(--text-secondary)]">
                        {task.title}
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                        {CADENCE_META[task.cadence].label}
                      </span>
                      <button
                        onClick={() => setArchived(task, false)}
                        title="Restore to the routine"
                        aria-label={`Restore ${task.title}`}
                        className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--series-1)]"
                      >
                        <RotateCcw size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
      </div>

      <p className={cn("mt-4 text-center text-[11px] text-[var(--text-muted)]", !loaded && "invisible")}>
        {monthLabel(monthAnchor)} · {monthDayCount} days · day boundary follows Philippine time
      </p>
    </div>
  );
}
