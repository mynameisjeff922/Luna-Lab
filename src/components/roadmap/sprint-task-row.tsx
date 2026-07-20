import { Check } from "lucide-react";
import type { SprintTask } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";

/**
 * A single checkable sprint task. Split out of the sprint card so the map() body
 * stays declarative and the checkbox styling lives in one place.
 */
export function SprintTaskRow({
  task,
  onToggle,
}: {
  task: SprintTask;
  onToggle: (id: string) => void;
}) {
  return (
    <li>
      <button
        onClick={() => onToggle(task.id)}
        className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/70"
      >
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all",
            task.done
              ? "border-[var(--series-2)] bg-[var(--series-2)]"
              : "border-[var(--border-hairline-strong)] bg-white group-hover:border-[var(--series-1)]",
          )}
        >
          {task.done && <Check size={13} className="text-white" strokeWidth={3} />}
        </span>
        <span
          className={cn(
            "text-sm transition-colors",
            task.done
              ? "text-[var(--text-muted)] line-through"
              : "font-medium text-[var(--text-primary)]",
          )}
        >
          {task.label}
        </span>
      </button>
    </li>
  );
}
