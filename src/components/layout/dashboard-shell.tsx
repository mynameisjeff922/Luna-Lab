"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Sidebar, COLLAPSED_WIDTH, EXPANDED_WIDTH } from "@/components/layout/sidebar";
import { BusyFrame } from "@/components/layout/busy-frame";
import { PendingProvider } from "@/components/layout/pending";
import { NAV_ITEMS } from "@/lib/nav";
import { isBoolean, useSyncedSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { usePressRipple } from "@/components/ui/press-ripple";

export function DashboardShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed, mounted] = useSyncedSetting<boolean>("sidebar-collapsed", false, isBoolean);
  const [isNarrow, setIsNarrow] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const menuPress = usePressRipple<HTMLButtonElement>();

  /**
   * Below md the sidebar overlays instead of reserving space. A fixed 240px
   * rail left only ~135px of a phone screen for the actual content, which made
   * every dashboard page unusable.
   */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsNarrow(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // Navigating from the drawer should close it, or the new page opens covered.
  useEffect(() => setDrawerOpen(false), [pathname]);

  const current = NAV_ITEMS.find((item) => item.href === pathname);

  return (
    <PendingProvider>
    <div className="min-h-screen">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        isNarrow={isNarrow}
        mobileOpen={drawerOpen}
        onCloseMobile={() => setDrawerOpen(false)}
      />
      <main
        style={{
          marginLeft: isNarrow ? 0 : collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
          background: "linear-gradient(140deg, #F4F8FF 0%, #E7F1FF 55%, #CFE3FF 100%)",
          backgroundAttachment: "fixed",
        }}
        className={cn("min-h-screen", mounted && "transition-[margin-left] duration-[250ms] ease-out")}
      >
        {isNarrow && (
          <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-[var(--border-hairline)] bg-white/90 px-3 py-2 backdrop-blur">
            <button
              {...menuPress}
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="motion-spring relative isolate flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl text-[var(--text-secondary)] active:bg-[var(--surface-page)]"
            >
              <Menu size={20} />
            </button>
            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {current?.label ?? "Dashboard"}
            </span>
          </div>
        )}
        <BusyFrame>{children}</BusyFrame>
      </main>
    </div>
    </PendingProvider>
  );
}
