"use client";

import { type ReactNode } from "react";
import { Sidebar, COLLAPSED_WIDTH, EXPANDED_WIDTH } from "@/components/layout/sidebar";
import { isBoolean, useSyncedSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";

export function DashboardShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed, mounted] = useSyncedSetting<boolean>("sidebar-collapsed", false, isBoolean);

  const toggle = () => setCollapsed(!collapsed);

  return (
    <div className="min-h-screen">
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <main
        style={{
          marginLeft: collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
          // Soft blue diagonal gradient
          background: "linear-gradient(140deg, #F4F8FF 0%, #E7F1FF 55%, #CFE3FF 100%)",
          backgroundAttachment: "fixed",
        }}
        className={cn("min-h-screen", mounted && "transition-[margin-left] duration-[250ms] ease-out")}
      >
        {children}
      </main>
    </div>
  );
}
