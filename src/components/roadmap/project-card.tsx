import { CalendarCheck, CircleDashed, CircleDot, ExternalLink, FolderGit2 } from "lucide-react";
import type { Project, Skill } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";

/** Status → label + color, kept local since only projects use these three. */
const PROJECT_STATUS_META: Record<Project["status"], { label: string; color: string; icon: typeof CircleDot }> = {
  completed: { label: "Completed", color: "var(--series-2)", icon: CircleDot },
  "in-progress": { label: "In Progress", color: "var(--series-3)", icon: CircleDot },
  planned: { label: "Planned", color: "var(--text-muted)", icon: CircleDashed },
};

/** Format a "yyyy-mm-dd" string as a local date (never new Date(str)). */
function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function ProjectCard({ project, skills }: { project: Project; skills: Skill[] }) {
  const meta = PROJECT_STATUS_META[project.status];
  const StatusIcon = meta.icon;
  const date = formatDate(project.completedDate);

  // Resolve skill ids to titles; unknown ids are dropped rather than shown raw.
  const skillTitles = project.skillsUsed
    .map((id) => skills.find((s) => s.id === id)?.title)
    .filter((t): t is string => Boolean(t));

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-4",
        "shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--series-1)_12%,transparent)] text-[var(--series-1)]">
            <FolderGit2 size={16} />
          </span>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{project.title}</h3>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ color: meta.color, background: `color-mix(in srgb, ${meta.color} 12%, transparent)` }}
        >
          <StatusIcon size={10} />
          {meta.label}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{project.description}</p>

      {skillTitles.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skillTitles.map((t) => (
            <span
              key={t}
              className="rounded-md bg-[var(--surface-page)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)]"
            >
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center gap-3 pt-1">
        {date && (
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <CalendarCheck size={12} />
            {date}
          </span>
        )}
        {project.url && (
          <a
            href={project.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--series-1)] hover:underline"
          >
            Visit
            <ExternalLink size={11} />
          </a>
        )}
      </div>
    </article>
  );
}
