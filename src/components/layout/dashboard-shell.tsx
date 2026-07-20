"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Sidebar, COLLAPSED_WIDTH, EXPANDED_WIDTH } from "@/components/layout/sidebar";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "sidebar-collapsed";

export function DashboardShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "true") setCollapsed(true);
    setMounted(true);
  }, []);

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  };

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
