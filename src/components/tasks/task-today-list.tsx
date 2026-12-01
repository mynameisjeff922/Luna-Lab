"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, ChevronDown, ChevronRight, Flame } from "lucide-react";
import {
  CADENCE_META,
  byDueDate,
  dueLabel,
  dueStatusFor,
  getStreak,
  groupSubtasks,
  isDone,
  type Cadence,
  type Completion,
  type DueStatus,
  type Subtask,
  type Task,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

/**
 * The phone view: what is due right now, with targets you can actually hit.
 *
 * The month grid is a review surface — 31 columns cannot work at 375px, where
 * it renders zero visible day columns and 20px checkboxes. This shows only the
 * current period, so every row is a full-width tap.
 */

const DUE_STYLES: Record<DueStatus, string> = {
  overdue: "bg-[color-mix(in_srgb,var(--status-critical)_14%,white)] text-[var(--status-critical)]",
  today: "bg-[color-mix(in_srgb,var(--status-critical)_10%,white)] text-[var(--status-critical)]",
  tomorrow: "bg-[color-mix(in_srgb,var(--status-warning)_16%,white)] text-[var(--status-warning)]",
  upcoming: "bg-[var(--surface-page)] text-[var(--text-muted)]",
};

const SECTIONS: { cadence: Cadence; heading: string }[] = [
  { cadence: "daily", heading: "Today" },
  { cadence: "weekly", heading: "This week" },
  { cadence: "monthly", heading: "This month" },
];

export function TaskTodayList({
  tasks,
  completions,
  today,
  periodKeyFor,
  subtasksByTask,
  subtaskDone,
  onToggle,
  onToggleSubtask,
}: {
  tasks: Task[];
  completions: Completion[];
  today: Date;
  periodKeyFor: (cadence: Cadence) => string;
  subtasksByTask: Map<string, Subtask[]>;
  subtaskDone: Set<string>;
  onToggle: (task: Task, periodKey: string) => void;
  onToggleSubtask: (subtask: Subtask, periodKey: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onceOpen = tasks
    .filter((t) => t.cadence === "once" && !isDone(t, completions, today))
    .sort(byDueDate);

  return (
    <div className="flex flex-col gap-3">
      {SECTIONS.map(({ cadence, heading }) => {
        const set = tasks.filter((t) => t.cadence === cadence);
        if (set.length === 0) return null;
        const periodKey = periodKeyFor(cadence);
        const doneCount = set.filter((t) => isDone(t, completions, today)).length;

        return (
          <section
            key={cadence}
            className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur"
          >
            <div className="flex items-center gap-2 px-4 pb-1.5 pt-3">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: CADENCE_META[cadence].accent }} />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{heading}</h2>
              <span className="ml-auto text-xs font-medium tabular-nums text-[var(--text-muted)]">
                {doneCount}/{set.length}
              </span>
            </div>

            <ul>
              {set.map((task) => {
                const done = isDone(task, completions, today);
                const streak = getStreak(task, completions, today);
                const subs = subtasksByTask.get(task.id)?.filter((s) => !s.archived) ?? [];
                const hasSubs = subs.length > 0;
                const isOpen = expanded.has(task.id);
                const stepsDone = subs.filter((s) => subtaskDone.has(`${s.id}|${periodKey}`)).length;

                return (
                  <li key={task.id} className="border-t border-[var(--border-hairline)]">
                    <div className="flex items-stretch">
                      {/* Whole row is the tap target — 56px tall, not a 20px box. */}
                      <button
                        onClick={() => !hasSubs && onToggle(task, periodKey)}
                        disabled={hasSubs}
                        aria-label={
                          hasSubs
                            ? `${task.title}, ${stepsDone} of ${subs.length} steps done`
                            : done
                              ? `Mark ${task.title} not done`
                              : `Mark ${task.title} done`
                        }
                        className={cn(
                          "flex min-h-[56px] flex-1 items-center gap-3 px-4 py-3 text-left",
                          !hasSubs && "active:bg-[var(--surface-page)]",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors",
                            done
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-[var(--border-hairline-strong)] bg-white",
                          )}
                        >
                          {done && <Check size={15} strokeWidth={3} />}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block break-words text-[15px] font-medium",
                              done ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]",
                            )}
                          >
                            {task.title}
                          </span>
                          {hasSubs && (
                            <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                              {stepsDone} of {subs.length} steps
                            </span>
                          )}
                        </span>

                        {streak > 1 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold tabular-nums text-amber-700">
                            <Flame size={12} />
                            {streak}
                          </span>
                        )}
                      </button>

                      {task.link && (
                        <Link
                          href={`${task.link}${task.link.includes("?") ? "&" : "?"}from=${encodeURIComponent("/tasks")}`}
                          aria-label={`Open ${task.title}`}
                          className="flex w-12 shrink-0 items-center justify-center text-[var(--text-muted)] active:bg-[var(--surface-page)]"
                        >
                          <ArrowUpRight size={18} />
                        </Link>
                      )}

                      {hasSubs && (
                        <button
                          onClick={() => toggleExpanded(task.id)}
                          aria-label={isOpen ? `Hide steps of ${task.title}` : `Show steps of ${task.title}`}
                          className="flex w-12 shrink-0 items-center justify-center text-[var(--text-muted)] active:bg-[var(--surface-page)]"
                        >
                          {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                        </button>
                      )}
                    </div>

                    {hasSubs && isOpen && (
                      <div className="bg-[var(--surface-page)] pb-1.5">
                        {Array.from(groupSubtasks(subs)).map(([key, members], i) => (
                          <div key={key}>
                            <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                              {i > 0 && <span className="mr-1 text-[var(--series-1)]">or</span>}
                              {key.charAt(0).toUpperCase() + key.slice(1)} — all {members.length}
                            </p>
                            {members.map((sub) => {
                              const subDone = subtaskDone.has(`${sub.id}|${periodKey}`);
                              return (
                                <button
                                  key={sub.id}
                                  onClick={() => onToggleSubtask(sub, periodKey)}
                                  aria-label={`${subDone ? "Uncheck" : "Check"} ${sub.title}`}
                                  className="flex min-h-[48px] w-full items-center gap-3 px-4 py-2 pl-8 text-left active:bg-white"
                                >
                                  <span
                                    className={cn(
                                      "flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors",
                                      subDone
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : "border-[var(--border-hairline-strong)] bg-white",
                                    )}
                                  >
                                    {subDone && <Check size={13} strokeWidth={3} />}
                                  </span>
                                  <span
                                    className={cn(
                                      "min-w-0 flex-1 break-words text-sm",
                                      subDone
                                        ? "text-[var(--text-muted)] line-through"
                                        : "text-[var(--text-secondary)]",
                                    )}
                                  >
                                    {sub.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {onceOpen.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur">
          <div className="flex items-center gap-2 px-4 pb-1.5 pt-3">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: CADENCE_META.once.accent }} />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">One-off</h2>
            <span className="ml-auto text-xs font-medium tabular-nums text-[var(--text-muted)]">
              {onceOpen.length} to do
            </span>
          </div>

          <ul>
            {onceOpen.map((task) => {
              const status = task.dueDate ? dueStatusFor(task.dueDate, today) : null;
              return (
                <li key={task.id} className="border-t border-[var(--border-hairline)]">
                  <button
                    onClick={() => onToggle(task, periodKeyFor("once"))}
                    aria-label={`Mark ${task.title} done`}
                    className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left active:bg-[var(--surface-page)]"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline-strong)] bg-white" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-medium text-[var(--text-primary)]">
                        {task.title}
                      </span>
                      {task.dueDate && status && (
                        <span
                          className={cn(
                            "mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            DUE_STYLES[status],
                          )}
                        >
                          {dueLabel(task.dueDate, today)}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
