import { FolderGit2 } from "lucide-react";
import type { Project, Skill } from "@/lib/roadmap/types";
import { ProjectCard } from "./project-card";
import { SectionHeading } from "./section-heading";

/** Sort order: in-progress first (most relevant), then completed, then planned. */
const STATUS_RANK: Record<Project["status"], number> = {
  "in-progress": 0,
  completed: 1,
  planned: 2,
};

/**
 * "What have I actually built?" — the proof-of-work section. Projects are the
 * evidence behind the skills above, which is why skill chips are resolved to real
 * skill titles rather than free text.
 */
export function ProjectsSection({ projects, skills }: { projects: Project[]; skills: Skill[] }) {
  const sorted = [...projects].sort(
    (a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      (b.completedDate ?? "").localeCompare(a.completedDate ?? ""),
  );
  const completed = projects.filter((p) => p.status === "completed").length;

  return (
    <section>
      <SectionHeading
        id="projects"
        icon={FolderGit2}
        title="Projects"
        subtitle="What you've shipped — the evidence behind the skills."
        right={
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold tabular-nums text-[var(--text-secondary)] shadow-sm ring-1 ring-[var(--border-hairline)]">
            {completed} completed
          </span>
        }
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((p) => (
          <ProjectCard key={p.id} project={p} skills={skills} />
        ))}
      </div>
    </section>
  );
}
