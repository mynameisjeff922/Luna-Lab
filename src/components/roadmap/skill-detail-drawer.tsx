"use client";

import { useEffect } from "react";
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  ExternalLink,
  FileText,
  FolderGit2,
  GraduationCap,
  Newspaper,
  StickyNote,
  Video,
  X,
} from "lucide-react";
import type { Project, Resource, ResourceType, Skill, SkillStatus } from "@/lib/roadmap/types";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./difficulty-badge";
import { STATUS_META } from "./status-badge";

const STATUS_ORDER: SkillStatus[] = ["not-started", "learning", "practicing", "project-complete", "mastered"];

const RESOURCE_ICON: Record<ResourceType, typeof Video> = {
  youtube: Video,
  docs: BookOpen,
  course: GraduationCap,
  article: Newspaper,
  note: StickyNote,
};

/** Format a "yyyy-mm-dd" string as a local, readable date (never new Date(str)). */
function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "—";
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Slide-over panel with the full skill detail and the editable controls
 * (status, progress, notes). Mounted only when a skill is selected, so the heavy
 * editing UI stays out of the card grid. All edits bubble up via `onUpdate`.
 */
export function SkillDetailDrawer({
  skill,
  allSkills,
  projects,
  onClose,
  onUpdate,
}: {
  skill: Skill | null;
  allSkills: Skill[];
  projects: Project[];
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Skill>) => void;
}) {
  // Close on Escape.
  useEffect(() => {
    if (!skill) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skill, onClose]);

  if (!skill) return null;

  const meta = STATUS_META[skill.status];
  const prereqTitles = skill.prerequisites
    .map((id) => allSkills.find((s) => s.id === id)?.title)
    .filter(Boolean) as string[];
  const relatedProjects = projects.filter((p) => skill.exampleProjects.includes(p.id));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop. */}
      <div className="absolute inset-0 bg-[rgba(16,24,40,0.4)] backdrop-blur-sm" onClick={onClose} />

      {/* Panel. */}
      <div className="relative flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-[var(--border-hairline)] bg-[var(--surface-page)] shadow-2xl animate-[slideIn_260ms_cubic-bezier(0.22,1,0.36,1)]">
        <style>{`@keyframes slideIn{from{transform:translateX(24px);opacity:.4}to{transform:translateX(0);opacity:1}}`}</style>

        {/* Header. */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-page)]/90 px-5 py-4 backdrop-blur">
          <div>
            <div className="mb-1.5 flex items-center gap-2">
              <DifficultyBadge difficulty={skill.difficulty} showXp />
              <span className="text-[11px] tabular-nums text-[var(--text-muted)]">~{skill.estimatedHours}h</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">{skill.title}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-white hover:text-[var(--text-primary)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-5 px-5 py-5">
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{skill.description}</p>

          {/* Status picker. */}
          <Field label="Status">
            <div className="flex flex-wrap gap-1.5">
              {STATUS_ORDER.map((s) => {
                const sm = STATUS_META[s];
                const active = skill.status === s;
                return (
                  <button
                    key={s}
                    onClick={() => onUpdate(skill.id, { status: s })}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                      !active && "bg-white text-[var(--text-secondary)] hover:bg-[var(--gridline)]",
                    )}
                    style={active ? { background: sm.color, color: "#fff" } : undefined}
                  >
                    {sm.label}
                  </button>
                );
              })}
            </div>
          </Field>

          {/* Progress slider. */}
          <Field label={`Progress — ${skill.progress}%`}>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={skill.progress}
              onChange={(e) => onUpdate(skill.id, { progress: Number(e.target.value) })}
              className="w-full accent-[var(--series-1)]"
              style={{ accentColor: meta.color }}
            />
          </Field>

          {/* Dates. */}
          <div className="grid grid-cols-2 gap-3">
            <Meta icon={Calendar} label="Started" value={formatDate(skill.startedDate)} />
            <Meta icon={CalendarCheck} label="Completed" value={formatDate(skill.completedDate)} />
          </div>

          {/* Prerequisites. */}
          {prereqTitles.length > 0 && (
            <Field label="Prerequisites">
              <div className="flex flex-wrap gap-1.5">
                {prereqTitles.map((t) => (
                  <span key={t} className="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)]">
                    {t}
                  </span>
                ))}
              </div>
            </Field>
          )}

          {/* Resources. */}
          {skill.resources.length > 0 && (
            <Field label="Resources">
              <ul className="flex flex-col gap-1.5">
                {skill.resources.map((r: Resource) => {
                  const Icon = RESOURCE_ICON[r.type];
                  return (
                    <li key={r.id}>
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--border-hairline)] transition-colors hover:ring-[var(--series-1)]"
                      >
                        <Icon size={14} className="text-[var(--series-1)]" />
                        <span className="flex-1 truncate">{r.label}</span>
                        <ExternalLink size={12} className="text-[var(--text-muted)]" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </Field>
          )}

          {/* Example projects. */}
          {relatedProjects.length > 0 && (
            <Field label="Example Projects">
              <div className="flex flex-wrap gap-1.5">
                {relatedProjects.map((p) => (
                  <span key={p.id} className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)]">
                    <FolderGit2 size={12} className="text-[var(--series-2)]" />
                    {p.title}
                  </span>
                ))}
              </div>
            </Field>
          )}

          {/* Notes (editable). */}
          <Field label="Notes">
            <div className="relative">
              <FileText size={13} className="absolute left-3 top-3 text-[var(--text-muted)]" />
              <textarea
                value={skill.notes}
                onChange={(e) => onUpdate(skill.id, { notes: e.target.value })}
                placeholder="Personal discoveries, gotchas, links…"
                rows={4}
                className="w-full resize-y rounded-xl border border-[var(--border-hairline)] bg-white py-2.5 pl-9 pr-3 text-xs leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
              />
            </div>
          </Field>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
      {children}
    </div>
  );
}

function Meta({ icon: Icon, label, value }: { icon: typeof Calendar; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-[var(--border-hairline)]">
      <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
        <Icon size={12} />
        {label}
      </p>
      <p className="text-xs font-semibold text-[var(--text-primary)]">{value}</p>
    </div>
  );
}
