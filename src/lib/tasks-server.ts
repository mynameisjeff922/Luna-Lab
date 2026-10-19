import "server-only";
import { getSupabase, selectAll, type ReadResult } from "@/lib/supabase";
import {
  rowToCompletion,
  rowToSubtask,
  rowToSubtaskCompletion,
  rowToTask,
  type Completion,
  type CompletionRow,
  type Subtask,
  type SubtaskCompletion,
  type SubtaskCompletionRow,
  type SubtaskRow,
  type Task,
  type TaskRow,
} from "@/lib/tasks";

/**
 * The Daily Tasks board's data, shared by GET /api/tasks and the /tasks page,
 * which renders it on the server so the board arrives filled in. Server-only:
 * it goes through the service-role client.
 */

export interface TaskBoardData {
  tasks: Task[];
  completions: Completion[];
  subtasks: Subtask[];
  subtaskCompletions: SubtaskCompletion[];
}

/**
 * Covers the widest stat window: 30 monthly periods is ~30 months, so 400 days
 * silently capped monthly consistency at roughly 13 of 30 periods.
 */
const HISTORY_DAYS = 1000;

export async function readTaskBoard(): Promise<ReadResult<TaskBoardData>> {
  const supabase = getSupabase();
  const since = new Date();
  since.setDate(since.getDate() - HISTORY_DAYS);
  const sinceIso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`;

  // Every one of these pages. The two completion tables always did; `tasks`
  // and `task_subtasks` did not, and would have started silently truncating
  // the moment either passed 1000 rows.
  //
  // Each orders by `id` last. `sort_order` and `period_start` both tie freely
  // — a whole month of ticks shares very few distinct period_starts — and
  // paging over a non-deterministic order can hand back one row twice and
  // skip another, which would corrupt every streak and percentage on the
  // board without erroring anywhere.
  const [tasks, completions, subtasks, subtaskCompletions] = await Promise.all([
    selectAll<TaskRow>((from, to) =>
      supabase
        .from("tasks")
        .select("id, title, cadence, link, sort_order, archived, created_at, due_date")
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    selectAll<CompletionRow>((from, to) =>
      supabase
        .from("task_completions")
        .select("task_id, period_start, completed_at")
        .gte("period_start", sinceIso)
        .order("period_start")
        .order("id")
        .range(from, to),
    ),
    selectAll<SubtaskRow>((from, to) =>
      supabase
        .from("task_subtasks")
        .select("id, task_id, title, group_key, sort_order, archived")
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    selectAll<SubtaskCompletionRow>((from, to) =>
      supabase
        .from("subtask_completions")
        .select("subtask_id, period_start")
        .gte("period_start", sinceIso)
        .order("period_start")
        .order("id")
        .range(from, to),
    ),
  ]);

  if (tasks.error) return { data: null, error: tasks.error };
  if (completions.error) return { data: null, error: completions.error };
  if (subtasks.error) return { data: null, error: subtasks.error };
  if (subtaskCompletions.error) return { data: null, error: subtaskCompletions.error };

  return {
    data: {
      tasks: tasks.data.map(rowToTask),
      completions: completions.data.map(rowToCompletion),
      subtasks: subtasks.data.map(rowToSubtask),
      subtaskCompletions: subtaskCompletions.data.map(rowToSubtaskCompletion),
    },
    error: null,
  };
}
