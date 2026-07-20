import type { Difficulty } from "@/lib/roadmap/types";
import { XP_BY_DIFFICULTY } from "@/lib/roadmap/xp";
import { cn } from "@/lib/utils";

/** Single source of truth for difficulty → label + color. */
export const DIFFICULTY_META: Record<Difficulty, { label: string; color: string }> = {
  easy: { label: "Easy", color: "var(--series-2)" },
  medium: { label: "Medium", color: "var(--series-3)" },
  hard: { label: "Hard", color: "var(--series-8)" },
  expert: { label: "Expert", color: "var(--series-6)" },
};

export function DifficultyBadge({
  difficulty,
  showXp = false,
  className,
}: {
  difficulty: Difficulty;
  /** Append the XP value this difficulty is worth (e.g. "Hard · 250 XP"). */
  showXp?: boolean;
  className?: string;
}) {
  const meta = DIFFICULTY_META[difficulty];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold",
        className,
      )}
      style={{
        color: meta.color,
        background: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
      }}
    >
      {meta.label}
      {showXp && <span className="opacity-70">· {XP_BY_DIFFICULTY[difficulty]} XP</span>}
    </span>
  );
}
