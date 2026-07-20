import type { LevelInfo } from "@/lib/roadmap/xp";

/**
 * XP progress toward the next developer rank. Rendered on the dark hero card,
 * so its colors are light-on-navy rather than the usual light-theme tokens.
 */
export function LevelProgressBar({ level, xp }: { level: LevelInfo; xp: number }) {
  const atMax = level.nextRankXp === null;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-white/70">
        <span className="tabular-nums text-white">{xp.toLocaleString()} XP</span>
        <span className="tabular-nums">
          {atMax ? "Max rank reached" : `${level.xpToNext.toLocaleString()} XP to next rank`}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#7cc0ff] to-white shadow-[0_0_12px_rgba(124,192,255,0.6)]"
          style={{
            width: `${level.progressToNext}%`,
            transition: "width 700ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </div>
      {!atMax && (
        <p className="mt-1.5 text-[11px] text-white/55">
          {level.progressToNext}% toward the next rank
        </p>
      )}
    </div>
  );
}
