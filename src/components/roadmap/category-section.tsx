"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { CategoryId, Skill } from "@/lib/roadmap/types";
import { CATEGORY_META } from "@/lib/roadmap/types";
import { getCompletedCount } from "@/lib/roadmap/stats";
import { cn } from "@/lib/utils";
import { SkillCard } from "./skill-card";

/**
 * One collapsible category (Frontend, Backend, …) wrapping a responsive grid of
 * skill cards. Owns only its open/closed state locally; all skill data flows down
 * from the container. Defaults open so nothing is hidden on first visit.
 */
export function CategorySection({
  category,
  skills,
  defaultOpen = true,
  onSelectSkill,
}: {
  category: CategoryId;
  skills: Skill[];
  defaultOpen?: boolean;
  onSelectSkill: (id: string) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const meta = CATEGORY_META[category];
  const completed = getCompletedCount(skills);
  const pct = skills.length ? Math.round((completed / skills.length) * 100) : 0;

  if (skills.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-white/55 backdrop-blur">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: meta.accent }} />
        <h3 className="text-sm font-bold text-[var(--text-primary)]">{meta.label}</h3>
        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
          {completed}/{skills.length}
        </span>

        {/* Mini progress bar for the category. */}
        <div className="ml-auto hidden h-1.5 w-28 overflow-hidden rounded-full bg-[var(--gridline)] sm:block">
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, background: meta.accent, transition: "width 500ms ease" }}
          />
        </div>
        <ChevronDown
          size={18}
          className={cn("shrink-0 text-[var(--text-muted)] transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3">
          {skills.map((skill) => (
            <SkillCard key={skill.id} skill={skill} onSelect={onSelectSkill} />
          ))}
        </div>
      )}
    </section>
  );
}
