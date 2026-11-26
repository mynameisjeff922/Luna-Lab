"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronsLeft, TrendingUp } from "lucide-react";
import { NAV_ITEMS } from "@/lib/nav";
import { PressLink } from "@/components/ui/press-ripple";
import { cn } from "@/lib/utils";

const EXPANDED_WIDTH = 240;
const COLLAPSED_WIDTH = 76;

export { EXPANDED_WIDTH, COLLAPSED_WIDTH };

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  /** Below the md breakpoint the sidebar becomes an overlay drawer. */
  isNarrow?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function CollapsibleLabel({ collapsed, className, children }: { collapsed: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-out",
        collapsed ? "max-w-0 opacity-0" : "max-w-[150px] opacity-100",
        className,
      )}
    >
      {children}
    </span>
  );
}

function WaveDecoration() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 240 180"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-44 w-full"
    >
      <path
        d="M0,120 C50,80 90,150 140,110 C185,75 215,110 240,90 L240,180 L0,180 Z"
        fill="rgba(42,120,214,0.14)"
      />
      <path
        d="M0,150 C60,115 110,170 165,135 C205,110 225,135 240,125 L240,180 L0,180 Z"
        fill="rgba(42,120,214,0.10)"
      />
    </svg>
  );
}

export function Sidebar({ collapsed, onToggle, isNarrow = false, mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();

  return (
    <>
      {/* Backdrop: on a phone the drawer sits over the content rather than
          stealing 240px of a 375px screen, so it needs a way to dismiss. */}
      {isNarrow && mobileOpen && (
        <button
          aria-label="Close menu"
          onClick={onCloseMobile}
          className="no-press fixed inset-0 z-30 animate-fade-in bg-black/40 backdrop-blur-[2px]"
        />
      )}
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden",
        "bg-[linear-gradient(180deg,var(--sidebar-bg)_0%,var(--sidebar-bg-deep)_100%)]",
        "transition-[width,transform] duration-[250ms] ease-out",
        // Narrow screens always show the full-width drawer — a 76px collapsed
        // rail is pointless when it is overlaying anyway.
        isNarrow ? "w-[260px]" : collapsed ? "w-[76px]" : "w-[240px]",
        isNarrow && !mobileOpen && "-translate-x-full",
      )}
    >
      <PressLink
        href="/"
        title="Back to home"
        className="mx-3 mt-3 flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 text-[var(--sidebar-ink-dim)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-ink)]"
      >
        <ArrowLeft size={18} strokeWidth={2} className="shrink-0" />
        <CollapsibleLabel collapsed={collapsed} className="text-sm font-medium">
          Back to home
        </CollapsibleLabel>
      </PressLink>

      <Link href="/" className="flex h-[72px] shrink-0 items-center gap-3 px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#3987e5,#1e56c8)] text-white shadow-[0_4px_12px_rgba(42,120,214,0.4)]">
          <TrendingUp size={18} strokeWidth={2.5} />
        </div>
        <CollapsibleLabel collapsed={collapsed}>
          <span className="block text-[13px] font-bold uppercase leading-tight tracking-[0.14em] text-[var(--sidebar-ink)]">
            Finance
            <br />
            Tracker
          </span>
          <span className="mt-0.5 block text-[10px] leading-tight text-[var(--sidebar-ink-dim)]">Personal Finance</span>
        </CollapsibleLabel>
      </Link>

      <nav className="relative z-10 flex flex-1 flex-col gap-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.href !== undefined && pathname === item.href;

          if (item.disabled || !item.href) {
            return (
              <div
                key={item.label}
                title={`${item.label} — coming soon`}
                aria-disabled
                className="flex h-10 cursor-default items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--sidebar-ink-dim)] opacity-55"
              >
                <Icon size={18} strokeWidth={2} className="shrink-0" />
                <CollapsibleLabel collapsed={collapsed}>{item.label}</CollapsibleLabel>
              </div>
            );
          }

          return (
            <PressLink
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium",
                active
                  ? "bg-[var(--sidebar-active)] text-white shadow-[0_4px_12px_rgba(42,120,214,0.35)]"
                  : "text-[var(--sidebar-ink-dim)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-ink)]",
              )}
            >
              <Icon size={18} strokeWidth={2} className="shrink-0" />
              <CollapsibleLabel collapsed={collapsed}>{item.label}</CollapsibleLabel>
            </PressLink>
          );
        })}
      </nav>

      <WaveDecoration />

      <div className="relative z-10 p-3">
        <button
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[var(--sidebar-ink-dim)] transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-ink)]"
        >
          <span className={cn("flex shrink-0 transition-transform duration-[250ms] ease-out", collapsed ? "rotate-180" : "rotate-0")}>
            <ChevronsLeft size={18} strokeWidth={2} />
          </span>
          <CollapsibleLabel collapsed={collapsed} className="text-sm font-medium">
            Collapse
          </CollapsibleLabel>
        </button>
      </div>
    </aside>
    </>
  );
}
