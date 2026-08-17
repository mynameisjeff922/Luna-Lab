"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, ArrowLeft, ArrowUpRight, Check, Flame, Plus, RotateCcw } from "lucide-react";
import {
  CADENCES,
  CADENCE_META,
  getStreak,
  isDone,
  periodStartFor,
  progressFor,
  todayInAppZone,
  type Cadence,
  type Completion,
  type Task,
} from "@/lib/tasks";
import { TaskAnalytics } from "@/components/tasks/task-analytics";
import { cn } from "@/lib/utils";

const JSON_HEADERS = { "Content-Type": "application/json" };

export function TaskBoard() {
  // Philippine calendar day, not the device's. Held in state and re-checked
  // below so a tab left open overnight rolls over instead of showing yesterday.
  const [today, setToday] = useState(() => todayInAppZone());
  const [showArchived, setShowArchived] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [loaded, setLoaded] = useState(false);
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
    const data = (await res.json()) as { tasks: Task[]; completions: Completion[] };
    setTasks(data.tasks);
    setCompletions(data.completions);
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoaded(true);
    })();
  }, [refresh]);

  // Roll the checklist over at Manila midnight without needing a reload.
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

  const toggle = (task: Task) => {
    const done = isDone(task, completions, today);
    const periodStart = periodStartFor(task.cadence, today);

    if (done) {
      // A one-off's row may carry any past date, so clear every row for it.
      const clearAll = task.cadence === "once";
      setCompletions((prev) =>
        prev.filter((c) => c.taskId !== task.id || (!clearAll && c.periodStart !== periodStart)),
      );
      void write(() =>
        fetch("/api/tasks/completions", {
          method: "DELETE",
          headers: JSON_HEADERS,
          body: JSON.stringify(clearAll ? { taskId: task.id } : { taskId: task.id, periodStart }),
        }),
      );
    } else {
      setCompletions((prev) => [
        ...prev,
        { taskId: task.id, periodStart, completedAt: new Date().toISOString() },
      ]);
      void write(() =>
        fetch("/api/tasks/completions", {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ taskId: task.id, periodStart }),
        }),
      );
    }
  };

  const addTask = async () => {
    const title = draft.trim();
    if (!title) return;
    const id = crypto.randomUUID();
    const sortOrder = Math.max(0, ...tasks.map((t) => t.sortOrder)) + 10;
    setTasks((prev) => [...prev, { id, title, cadence: draftCadence, link: null, sortOrder, archived: false }]);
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

  /**
   * Rename in place. The task id is unchanged, so its completion history — and
   * therefore its streak — survives the rename. (Archiving one task and adding
   * a replacement would start the streak over, which is why this exists.)
   */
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

  /**
   * Change how often a task recurs. The server re-keys existing completions to
   * the new cadence, so history keeps counting rather than silently detaching;
   * refresh afterwards to pick up the re-keyed rows.
   */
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

  /**
   * Archive rather than delete. Retiring a task from the routine must not
   * touch its completion history — deleting the row would cascade the
   * completions away and silently rewrite past consistency figures.
   */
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

  const overall = useMemo(() => {
    const due = active.filter((t) => t.cadence !== "once");
    const done = due.filter((t) => isDone(t, completions, today)).length;
    return { done, total: due.length };
  }, [active, completions, today]);

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-5xl flex-col px-5 py-8 sm:px-8">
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
            {today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} — recurring
            tasks reset themselves each period.
          </p>
        </div>
        {loaded && overall.total > 0 && (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-white/80 px-4 py-2.5 text-right backdrop-blur">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Due now</p>
            <p className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {overall.done}
              <span className="text-sm font-medium text-[var(--text-muted)]"> / {overall.total}</span>
            </p>
          </div>
        )}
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

      {/* Add */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
          placeholder="Add a task… (press Enter)"
          className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-4 text-sm text-[var(--text-primary)] shadow-sm outline-none backdrop-blur placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
        />
        <select
          value={draftCadence}
          onChange={(e) => setDraftCadence(e.target.value as Cadence)}
          className="h-11 rounded-xl border border-[var(--border-hairline)] bg-white/80 px-3 text-sm text-[var(--text-secondary)] shadow-sm outline-none backdrop-blur focus:border-[var(--series-1)]"
        >
          {CADENCES.map((c) => (
            <option key={c} value={c}>
              {CADENCE_META[c].label}
            </option>
          ))}
        </select>
        <button
          onClick={addTask}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-[var(--series-1)] px-4 text-sm font-semibold text-white shadow-md transition-transform hover:scale-105 active:scale-95"
        >
          <Plus size={16} />
          Add
        </button>
      </div>

      {/* Lists */}
      <div className="mt-5 flex flex-col gap-4">
        {CADENCES.map((cadence) => {
          const set = active.filter((t) => t.cadence === cadence);
          if (set.length === 0) return null;
          const meta = CADENCE_META[cadence];
          const progress = progressFor(active, completions, cadence, today);

          return (
            <section
              key={cadence}
              className="rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-4 backdrop-blur"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.accent }} />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">{meta.label}</h2>
                <span className="ml-auto rounded-full bg-[var(--surface-page)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--text-muted)]">
                  {progress.done}/{progress.total}
                </span>
              </div>

              <ul className="flex flex-col gap-1.5">
                {set.map((task) => {
                  const done = isDone(task, completions, today);
                  const streak = getStreak(task, completions, today);
                  return (
                    <li
                      key={task.id}
                      className="group flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white px-3 py-2.5 transition-shadow hover:shadow-sm"
                    >
                      <button
                        onClick={() => toggle(task)}
                        aria-label={done ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                          done
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-[var(--border-hairline-strong)] bg-white hover:border-emerald-500",
                        )}
                      >
                        {done && <Check size={13} strokeWidth={3} />}
                      </button>

                      {editingId === task.id ? (
                        <>
                          <input
                            autoFocus
                            defaultValue={task.title}
                            // Select the existing title so typing replaces it —
                            // renaming usually means a new name, not an edit
                            // appended to the end of the old one.
                            onFocus={(e) => e.target.select()}
                            onBlur={(e) => renameTask(task, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            aria-label={`Rename ${task.title}`}
                            className="min-w-0 flex-1 rounded-md border border-[var(--series-1)] bg-[var(--surface-page)] px-2 py-1 text-sm font-medium text-[var(--text-primary)] outline-none"
                          />
                          <select
                            value={task.cadence}
                            // onMouseDown stops the title input's blur from
                            // closing the editor before the select registers.
                            onMouseDown={(e) => e.stopPropagation()}
                            onChange={(e) => changeCadence(task, e.target.value as Cadence)}
                            aria-label={`Change how often ${task.title} repeats`}
                            className="h-7 shrink-0 rounded-md border border-[var(--border-hairline-strong)] bg-white px-1.5 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--series-1)]"
                          >
                            {CADENCES.map((c) => (
                              <option key={c} value={c}>
                                {CADENCE_META[c].label}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <button
                          onClick={() => setEditingId(task.id)}
                          title="Click to rename — keeps its streak"
                          className={cn(
                            "min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-sm font-medium transition-colors hover:bg-[var(--surface-page)]",
                            done ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]",
                          )}
                        >
                          {task.title}
                        </button>
                      )}

                      {streak > 1 && (
                        <span
                          title={`${streak} ${meta.plural} in a row`}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-amber-700"
                        >
                          <Flame size={11} />
                          {streak}
                        </span>
                      )}

                      {task.link && (
                        <Link
                          // `from` tells the destination where to send the user
                          // back to, so a standalone page like the wheel
                          // returns here instead of dead-ending at the hub.
                          href={`${task.link}${task.link.includes("?") ? "&" : "?"}from=${encodeURIComponent("/tasks")}`}
                          title={`Open ${task.link}`}
                          className="shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-page)] hover:text-[var(--series-1)]"
                        >
                          <ArrowUpRight size={15} />
                        </Link>
                      )}

                      <button
                        onClick={() => setArchived(task, true)}
                        title="Archive — keeps its history"
                        aria-label={`Archive ${task.title}`}
                        className="shrink-0 rounded-md p-1 text-[var(--text-muted)] opacity-0 transition-all hover:text-[var(--series-1)] focus:opacity-100 group-hover:opacity-100"
                      >
                        <Archive size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {loaded && active.length === 0 && (
          <p className="rounded-2xl border border-dashed border-[var(--border-hairline-strong)] py-12 text-center text-sm text-[var(--text-muted)]">
            No tasks yet — add your first one above.
          </p>
        )}

        {archived.length > 0 && (
          <section className="rounded-2xl border border-[var(--border-hairline)] bg-white/60 p-4 backdrop-blur">
            <button
              onClick={() => setShowArchived((v) => !v)}
              className="flex w-full items-center gap-2 text-left"
            >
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
                <ul className="mt-2.5 flex flex-col gap-1.5">
                  {archived.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white/70 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm text-[var(--text-secondary)]">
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

      {loaded && active.length > 0 && (
        <TaskAnalytics tasks={active} completions={completions} today={today} />
      )}
    </div>
  );
}
