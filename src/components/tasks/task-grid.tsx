"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, ArrowUpRight, Check, ChevronDown, ChevronRight, Minus, Plus, X } from "lucide-react";
import {
  CADENCES,
  CADENCE_META,
  groupSubtasks,
  isFuturePeriod,
  statsForPeriods,
  type Cadence,
  type Completion,
  type Subtask,
  type Task,
} from "@/lib/tasks";
import { cn } from "@/lib/utils";

/** A single tickable column: one day for the daily grid, one week for weekly. */
export interface GridColumn {
  /** The period_start key this cell writes to. */
  key: string;
  /** Short header, e.g. "M" or "W1". */
  label: string;
  /** Secondary header line, e.g. the day number or a date range. */
  sub?: string;
  isToday?: boolean;
  isWeekend?: boolean;
}

/** Spanning header above the columns — the "WEEK 1 / WEEK 2" row. */
export interface GridGroup {
  label: string;
  span: number;
}

/**
 * Deterministic accent per task, so a row keeps the same colour across renders
 * and months the way rows in a paper habit tracker do.
 */
function taskColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return `var(--series-${(Math.abs(hash) % 8) + 1})`;
}

/** "circuit" -> "Circuit". Group keys double as their own labels. */
function groupLabel(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function TaskGrid({
  cadence,
  tasks,
  completions,
  columns,
  groups,
  currentPeriodKey,
  editingId,
  onStartEdit,
  onRename,
  onCadence,
  onArchive,
  onToggle,
  emptyHint,
  subtasksByTask,
  subtaskDone,
  onToggleSubtask,
  onRenameSubtask,
  onDeleteSubtask,
  onAddSubtask,
}: {
  cadence: Cadence;
  tasks: Task[];
  completions: Completion[];
  columns: GridColumn[];
  groups?: GridGroup[];
  currentPeriodKey: string;
  editingId: string | null;
  onStartEdit: (id: string | null) => void;
  onRename: (task: Task, title: string) => void;
  onCadence: (task: Task, cadence: Cadence) => void;
  onArchive: (task: Task) => void;
  onToggle: (task: Task, periodKey: string) => void;
  emptyHint: string;
  subtasksByTask?: Map<string, Subtask[]>;
  subtaskDone?: Set<string>;
  onToggleSubtask?: (subtask: Subtask, periodKey: string) => void;
  onRenameSubtask?: (subtask: Subtask, title: string) => void;
  onDeleteSubtask?: (subtask: Subtask) => void;
  onAddSubtask?: (taskId: string, title: string, groupKey: string) => void;
}) {
  const meta = CADENCE_META[cadence];
  const doneKeys = new Set(completions.map((c) => `${c.taskId}|${c.periodStart}`));
  const columnKeys = columns.map((c) => c.key);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ taskId: string; title: string; groupKey: string } | null>(null);

  const toggleExpanded = (taskId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });

  const totalCols = columns.length + 3;

  return (
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-white/85 backdrop-blur">
      <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.accent }} />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-primary)]">{meta.label}</h2>
        <span className="ml-auto text-xs text-[var(--text-muted)]">
          {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
        </span>
      </div>

      {tasks.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-[var(--text-muted)]">{emptyHint}</p>
      ) : (
        // Only the grid scrolls sideways — a full month of days will not fit on a phone.
        <div className="overflow-x-auto pb-1">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              {groups && (
                <tr>
                  <th className="sticky left-0 z-10 bg-white px-4 pb-1 text-left" />
                  {groups.map((group, i) => (
                    <th
                      key={`${group.label}-${i}`}
                      colSpan={group.span}
                      className="border-l border-[var(--border-hairline)] px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                    >
                      {group.label}
                    </th>
                  ))}
                  <th className="px-2 pb-1" colSpan={2} />
                </tr>
              )}
              <tr>
                <th className="sticky left-0 z-10 min-w-[190px] bg-white px-4 pb-2 text-left text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Task
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      "px-0.5 pb-2 text-center text-[10px] font-medium",
                      col.isToday ? "text-[var(--series-1)]" : "text-[var(--text-muted)]",
                    )}
                  >
                    <span className={cn("block", col.isToday && "font-bold")}>{col.label}</span>
                    {col.sub && <span className="block text-[9px] opacity-70">{col.sub}</span>}
                  </th>
                ))}
                <th className="px-2 pb-2 text-center text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Done
                </th>
                <th className="pb-2 pr-4 text-right text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  %
                </th>
              </tr>
            </thead>

            <tbody>
              {tasks.map((task) => {
                const color = taskColor(task.id);
                const stats = statsForPeriods(task, completions, columnKeys, currentPeriodKey);
                const editing = editingId === task.id;
                const subs = subtasksByTask?.get(task.id)?.filter((s) => !s.archived) ?? [];
                const hasSubs = subs.length > 0;
                const isOpen = expanded.has(task.id);
                const subGroups = hasSubs ? Array.from(groupSubtasks(subs)) : [];

                return (
                  <FragmentRows key={task.id}>
                    <tr className="group">
                      <td className="sticky left-0 z-10 border-t border-[var(--border-hairline)] bg-white py-1.5 pl-2 pr-3">
                        {editing ? (
                          <div className="flex items-center gap-1.5 pl-2">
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
                              // preventDefault, not stopPropagation: preventing the
                              // default mousedown is what stops focus leaving the
                              // title input, whose blur would otherwise close the
                              // editor and unmount this select before it registers.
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
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            {onAddSubtask ? (
                              <button
                                onClick={() => toggleExpanded(task.id)}
                                aria-label={isOpen ? `Hide steps of ${task.title}` : `Show steps of ${task.title}`}
                                title={hasSubs ? `${subs.length} steps` : "Add steps"}
                                className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                              </button>
                            ) : (
                              <span className="w-[18px] shrink-0" />
                            )}
                            <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: color }} />
                            <button
                              onClick={() => onStartEdit(task.id)}
                              title="Click to rename — keeps its streak"
                              className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-page)]"
                            >
                              {task.title}
                            </button>
                            {hasSubs && (
                              <span
                                title="Completed by finishing any one group of steps"
                                className="shrink-0 rounded-full bg-[var(--surface-page)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-muted)]"
                              >
                                {subs.length}
                              </span>
                            )}
                            {task.link && (
                              <Link
                                href={`${task.link}${task.link.includes("?") ? "&" : "?"}from=${encodeURIComponent("/tasks")}`}
                                title={`Open ${task.link}`}
                                className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--series-1)]"
                              >
                                <ArrowUpRight size={14} />
                              </Link>
                            )}
                            <button
                              onClick={() => onArchive(task)}
                              title="Archive — keeps its history"
                              aria-label={`Archive ${task.title}`}
                              className="shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--series-1)] focus:opacity-100 group-hover:opacity-100"
                            >
                              <Archive size={13} />
                            </button>
                          </div>
                        )}
                      </td>

                      {columns.map((col) => {
                        const done = doneKeys.has(`${task.id}|${col.key}`);
                        const eligible = !isFuturePeriod(col.key, currentPeriodKey);
                        // With subtasks the parent is derived, so it is shown but
                        // not clickable — ticking the steps is what completes it.
                        const partial =
                          hasSubs && !done && subs.some((s) => subtaskDone?.has(`${s.id}|${col.key}`));
                        return (
                          <td
                            key={col.key}
                            className={cn(
                              "border-t border-[var(--border-hairline)] px-0.5 py-1.5 text-center",
                              col.isWeekend && "bg-[color-mix(in_srgb,var(--surface-page)_60%,transparent)]",
                              col.isToday && "bg-[color-mix(in_srgb,var(--series-1)_7%,transparent)]",
                            )}
                          >
                            <button
                              onClick={() => eligible && !hasSubs && onToggle(task, col.key)}
                              disabled={!eligible || hasSubs}
                              aria-label={`${task.title} ${col.key}${done ? " done" : ""}`}
                              title={
                                hasSubs
                                  ? "Derived from its steps — tick those instead"
                                  : eligible
                                    ? col.key
                                    : "Still to come"
                              }
                              className={cn(
                                "mx-auto flex h-5 w-5 items-center justify-center rounded border transition-colors",
                                !eligible && "cursor-default border-transparent bg-transparent",
                                eligible && hasSubs && "cursor-default",
                                eligible &&
                                  !done &&
                                  !partial &&
                                  "border-[var(--border-hairline-strong)] bg-white",
                                eligible && !hasSubs && !done && "hover:border-[var(--series-1)]",
                              )}
                              style={
                                done
                                  ? { background: color, borderColor: color, color: "white" }
                                  : partial
                                    ? { borderColor: color, color }
                                    : undefined
                              }
                            >
                              {done && <Check size={12} strokeWidth={3} />}
                              {partial && <Minus size={11} strokeWidth={3} />}
                            </button>
                          </td>
                        );
                      })}

                      <td className="whitespace-nowrap border-t border-[var(--border-hairline)] px-2 py-1.5 text-center text-xs tabular-nums text-[var(--text-secondary)]">
                        {stats.done} / {stats.missed}
                      </td>
                      <td className="border-t border-[var(--border-hairline)] py-1.5 pr-4 text-right">
                        <span
                          className={cn(
                            "text-xs font-semibold tabular-nums",
                            stats.pct === null
                              ? "text-[var(--text-muted)]"
                              : stats.pct >= 70
                                ? "text-[var(--status-good-text)]"
                                : "text-[var(--text-secondary)]",
                          )}
                        >
                          {stats.pct === null ? "—" : `${stats.pct}%`}
                        </span>
                      </td>
                    </tr>

                    {isOpen &&
                      subGroups.map(([key, members], groupIndex) => (
                        <FragmentRows key={`${task.id}-${key}`}>
                          <tr className="animate-fade-in">
                            <td
                              colSpan={totalCols}
                              className="sticky left-0 bg-[var(--surface-page)] px-4 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                            >
                              {groupIndex > 0 && <span className="mr-1 text-[var(--series-1)]">or</span>}
                              {groupLabel(key)} — all {members.length}
                            </td>
                          </tr>

                          {members.map((sub) => (
                            <tr key={sub.id} className="group/sub">
                              <td className="sticky left-0 z-10 border-t border-[var(--border-hairline)] bg-white py-1 pl-8 pr-3">
                                <div className="flex items-center gap-1.5">
                                  {editingSubId === sub.id ? (
                                    <input
                                      autoFocus
                                      defaultValue={sub.title}
                                      onFocus={(e) => e.target.select()}
                                      onBlur={(e) => {
                                        setEditingSubId(null);
                                        onRenameSubtask?.(sub, e.target.value);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") e.currentTarget.blur();
                                        if (e.key === "Escape") setEditingSubId(null);
                                      }}
                                      aria-label={`Rename ${sub.title}`}
                                      className="min-w-0 flex-1 rounded border border-[var(--series-1)] bg-[var(--surface-page)] px-1.5 py-0.5 text-xs outline-none"
                                    />
                                  ) : (
                                    <button
                                      onClick={() => setEditingSubId(sub.id)}
                                      title="Click to rename"
                                      className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-page)]"
                                    >
                                      {sub.title}
                                    </button>
                                  )}
                                  <button
                                    onClick={() => onDeleteSubtask?.(sub)}
                                    aria-label={`Remove ${sub.title}`}
                                    title="Remove this step"
                                    className="shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--status-critical)] focus:opacity-100 group-hover/sub:opacity-100"
                                  >
                                    <X size={12} />
                                  </button>
                                </div>
                              </td>

                              {columns.map((col) => {
                                const done = subtaskDone?.has(`${sub.id}|${col.key}`) ?? false;
                                const eligible = !isFuturePeriod(col.key, currentPeriodKey);
                                return (
                                  <td
                                    key={col.key}
                                    className={cn(
                                      "border-t border-[var(--border-hairline)] px-0.5 py-1 text-center",
                                      col.isWeekend &&
                                        "bg-[color-mix(in_srgb,var(--surface-page)_60%,transparent)]",
                                      col.isToday && "bg-[color-mix(in_srgb,var(--series-1)_7%,transparent)]",
                                    )}
                                  >
                                    <button
                                      onClick={() => eligible && onToggleSubtask?.(sub, col.key)}
                                      disabled={!eligible}
                                      aria-label={`${sub.title} ${col.key}${done ? " done" : ""}`}
                                      title={eligible ? col.key : "Still to come"}
                                      className={cn(
                                        "mx-auto flex h-4 w-4 items-center justify-center rounded-sm border transition-colors",
                                        !eligible && "cursor-default border-transparent bg-transparent",
                                        eligible &&
                                          !done &&
                                          "border-[var(--border-hairline-strong)] bg-white hover:border-[var(--series-1)]",
                                      )}
                                      style={
                                        done
                                          ? { background: color, borderColor: color, color: "white" }
                                          : undefined
                                      }
                                    >
                                      {done && <Check size={10} strokeWidth={3} />}
                                    </button>
                                  </td>
                                );
                              })}
                              <td className="border-t border-[var(--border-hairline)]" colSpan={2} />
                            </tr>
                          ))}
                        </FragmentRows>
                      ))}

                    {isOpen && onAddSubtask && (
                      <tr>
                        <td colSpan={totalCols} className="sticky left-0 bg-white px-4 py-2">
                          <div className="flex flex-wrap items-center gap-1.5 pl-4">
                            <input
                              aria-label="New step"
                              value={draft?.taskId === task.id ? draft.title : ""}
                              onChange={(e) =>
                                setDraft({
                                  taskId: task.id,
                                  title: e.target.value,
                                  groupKey: draft?.taskId === task.id ? draft.groupKey : subGroups[0]?.[0] ?? "main",
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && draft?.title.trim()) {
                                  onAddSubtask(task.id, draft.title.trim(), draft.groupKey);
                                  setDraft(null);
                                }
                              }}
                              placeholder="Add a step…"
                              className="h-7 w-44 rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs outline-none focus:border-[var(--series-1)]"
                            />
                            <input
                              aria-label="Step group"
                              value={draft?.taskId === task.id ? draft.groupKey : ""}
                              onChange={(e) =>
                                setDraft({
                                  taskId: task.id,
                                  title: draft?.taskId === task.id ? draft.title : "",
                                  groupKey: e.target.value,
                                })
                              }
                              placeholder="group"
                              title="Steps sharing a group must all be done together. A new group name creates an alternative route."
                              className="h-7 w-24 rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs outline-none focus:border-[var(--series-1)]"
                            />
                            <button
                              onClick={() => {
                                if (!draft?.title.trim()) return;
                                onAddSubtask(task.id, draft.title.trim(), draft.groupKey.trim() || "main");
                                setDraft(null);
                              }}
                              className="flex h-7 items-center gap-1 rounded-md bg-[var(--series-1)] px-2 text-xs font-semibold text-white"
                            >
                              <Plus size={12} />
                              Add step
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </FragmentRows>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Groups sibling <tr>s without introducing an invalid wrapper element. */
function FragmentRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
