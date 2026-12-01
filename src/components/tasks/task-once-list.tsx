"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Archive, ArrowUpRight, CalendarPlus, Check, ChevronDown, ChevronRight } from "lucide-react";
import {
  CADENCES,
  CADENCE_META,
  byDueDate,
  dueLabel,
  dueStatusFor,
  isDone,
  type Cadence,
  type Completion,
  type DueStatus,
  type Task,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

/**
 * One-off tasks. These do not belong in the recurring grid: there is no period
 * to repeat, so a row of cells would be one lonely column. They get deadlines
 * instead, and disappear from the list once ticked.
 */

const DUE_STYLES: Record<DueStatus, string> = {
  // Overdue and today are both red — a deadline you have already blown is not
  // less urgent than one you are about to.
  overdue: "bg-[color-mix(in_srgb,var(--status-critical)_14%,white)] text-[var(--status-critical)] font-semibold",
  today: "bg-[color-mix(in_srgb,var(--status-critical)_10%,white)] text-[var(--status-critical)] font-semibold",
  tomorrow: "bg-[color-mix(in_srgb,var(--status-warning)_16%,white)] text-[var(--status-warning)] font-semibold",
  upcoming: "bg-[var(--surface-page)] text-[var(--text-muted)]",
};

export function TaskOnceList({
  tasks,
  completions,
  today,
  editingId,
  onStartEdit,
  onRename,
  onCadence,
  onArchive,
  onToggle,
  onDueDate,
}: {
  tasks: Task[];
  completions: Completion[];
  today: Date;
  editingId: string | null;
  onStartEdit: (id: string | null) => void;
  onRename: (task: Task, title: string) => void;
  onCadence: (task: Task, cadence: Cadence) => void;
  onArchive: (task: Task) => void;
  onToggle: (task: Task) => void;
  onDueDate: (task: Task, dueDate: string | null) => void;
}) {
  const [showDone, setShowDone] = useState(false);

  // Completed one-offs leave the list entirely — that is the point of a to-do.
  // They stay reachable below so a mis-tick can be undone.
  const { open, done } = useMemo(() => {
    const open: Task[] = [];
    const done: Task[] = [];
    for (const task of tasks) (isDone(task, completions, today) ? done : open).push(task);
    return { open: open.sort(byDueDate), done: done.sort(byDueDate) };
  }, [tasks, completions, today]);

  const meta = CADENCE_META.once;
  if (tasks.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur">
      <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.accent }} />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-primary)]">{meta.label}</h2>
        <span className="ml-auto text-xs text-[var(--text-muted)]">
          {open.length} to do{done.length > 0 && ` · ${done.length} done`}
        </span>
      </div>

      {open.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-[var(--text-muted)]">
          {done.length > 0 ? "All done — nothing outstanding." : "No one-off tasks."}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5 px-3 pb-3">
          {open.map((task) => {
            const status = task.dueDate ? dueStatusFor(task.dueDate, today) : null;
            const editing = editingId === task.id;

            return (
              <li
                key={task.id}
                className={cn(
                  "group flex flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2.5 transition-shadow hover:shadow-sm",
                  status === "overdue" || status === "today"
                    ? "border-[color-mix(in_srgb,var(--status-critical)_35%,transparent)]"
                    : status === "tomorrow"
                      ? "border-[color-mix(in_srgb,var(--status-warning)_40%,transparent)]"
                      : "border-[var(--border-hairline)]",
                )}
              >
                <button
                  onClick={() => onToggle(task)}
                  aria-label={`Mark ${task.title} done`}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline-strong)] bg-white transition-colors hover:border-emerald-500"
                >
                  <Check size={13} strokeWidth={3} className="opacity-0" />
                </button>

                {editing ? (
                  <>
                    <input
                      autoFocus
                      defaultValue={task.title}
                      onFocus={(e) => e.target.select()}
                      onBlur={(e) => onRename(task, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") onStartEdit(null);
                      }}
                      aria-label={`Rename ${task.title}`}
                      className="min-w-0 flex-1 rounded-md border border-[var(--series-1)] bg-[var(--surface-page)] px-2 py-1 text-sm outline-none"
                    />
                    <select
                      value={task.cadence}
                      // preventDefault keeps focus in the title input, whose blur
                      // would otherwise close the editor and unmount this select.
                      onMouseDown={(e) => e.preventDefault()}
                      onChange={(e) => onCadence(task, e.target.value as Cadence)}
                      aria-label={`Change how often ${task.title} repeats`}
                      className="h-7 shrink-0 rounded-md border border-[var(--border-hairline-strong)] bg-white px-1 text-[11px] outline-none"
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
                    onClick={() => onStartEdit(task.id)}
                    title="Click to rename"
                    className="min-w-0 flex-1 break-words rounded px-1 py-0.5 text-left text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-page)]"
                  >
                    {task.title}
                  </button>
                )}

                {task.dueDate && status && (
                  <span
                    className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px]", DUE_STYLES[status])}
                    title={task.dueDate}
                  >
                    {dueLabel(task.dueDate, today)}
                  </span>
                )}

                {/* Native date input: setting, changing and clearing a deadline
                    are all the same control, so there is no extra edit mode. */}
                <label className="relative shrink-0">
                  <span className="sr-only">Deadline for {task.title}</span>
                  <CalendarPlus
                    size={14}
                    className={cn(
                      "pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2",
                      task.dueDate ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]",
                    )}
                  />
                  <input
                    type="date"
                    value={task.dueDate ?? ""}
                    onChange={(e) => onDueDate(task, e.target.value || null)}
                    aria-label={`Deadline for ${task.title}`}
                    className="h-7 w-[132px] rounded-md border border-[var(--border-hairline)] bg-white pl-6 pr-1 text-[11px] text-[var(--text-secondary)] outline-none focus:border-[var(--series-1)]"
                  />
                </label>

                {task.link && (
                  <Link
                    href={`${task.link}${task.link.includes("?") ? "&" : "?"}from=${encodeURIComponent("/tasks")}`}
                    title={`Open ${task.link}`}
                    className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--series-1)]"
                  >
                    <ArrowUpRight size={15} />
                  </Link>
                )}

                <button
                  onClick={() => onArchive(task)}
                  title="Archive — keeps its history"
                  aria-label={`Archive ${task.title}`}
                  className="shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--series-1)] focus:opacity-100 group-hover:opacity-100"
                >
                  <Archive size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {done.length > 0 && (
        <div className="border-t border-[var(--border-hairline)] px-3 py-2.5">
          <button
            onClick={() => setShowDone((v) => !v)}
            className="flex w-full items-center gap-1.5 text-left text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
          >
            {showDone ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            Completed ({done.length})
          </button>

          {showDone && (
            <ul className="mt-2 flex animate-reveal flex-col gap-1">
              {done.map((task) => (
                <li key={task.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5">
                  <button
                    onClick={() => onToggle(task)}
                    aria-label={`Mark ${task.title} not done`}
                    title="Un-tick to put it back on the list"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-emerald-600 bg-emerald-600 text-white"
                  >
                    <Check size={13} strokeWidth={3} />
                  </button>
                  <span className="min-w-0 flex-1 break-words text-sm text-[var(--text-muted)] line-through">
                    {task.title}
                  </span>
                  <button
                    onClick={() => onArchive(task)}
                    title="Archive"
                    aria-label={`Archive ${task.title}`}
                    className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--series-1)]"
                  >
                    <Archive size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
