import {
  Braces,
  Flame,
  GitCommitHorizontal,
  GitPullRequest,
  Globe,
  Lock,
  Palette,
  Rocket,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { EvaluatedAchievement } from "@/lib/roadmap/achievements";
import { cn } from "@/lib/utils";

/**
 * Maps the `icon` string stored on an achievement to a real component.
 * Data files stay serializable (plain strings), while the UI still gets icons —
 * the same trick used for nav/app icons elsewhere in the codebase.
 */
const ICONS: Record<string, LucideIcon> = {
  Rocket,
  Palette,
  Braces,
  Trophy,
  GitCommitHorizontal,
  GitPullRequest,
  Globe,
  Flame,
};

/** Format a "yyyy-mm-dd" string as a local date (never new Date(str)). */
function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function AchievementBadge({ achievement }: { achievement: EvaluatedAchievement }) {
  const Icon = ICONS[achievement.icon] ?? Trophy;
  const unlocked = achievement.unlocked;
  const date = formatDate(achievement.unlockedDate);

  return (
    <div
      className={cn(
        "group relative flex flex-col items-center gap-2 rounded-2xl border p-4 text-center transition-all",
        unlocked
          ? "border-[var(--border-hairline)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
          : "border-dashed border-[var(--border-hairline-strong)] bg-white/40",
      )}
    >
      <span
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full transition-transform",
          unlocked ? "text-white group-hover:scale-105" : "text-[var(--text-muted)]",
        )}
        style={
          unlocked
            ? { background: "linear-gradient(135deg, #f5b301 0%, #e08b00 60%, #b56a00 100%)" }
            : { background: "var(--gridline)" }
        }
      >
        {unlocked ? <Icon size={22} /> : <Lock size={18} />}
      </span>

      <div>
        <p
          className={cn(
            "text-xs font-bold",
            unlocked ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
          )}
        >
          {achievement.title}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">{achievement.description}</p>
        {unlocked && date && (
          <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{date}</p>
        )}
      </div>
    </div>
  );
}
