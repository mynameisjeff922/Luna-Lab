import type { ReactNode } from "react";

/**
 * Moving between dashboard pages keeps the sidebar and top bar still and lets
 * only the page content fade up a few pixels (`animate-page-in`, 260ms). The
 * animation fills backwards only, so no translate is left on this wrapper
 * afterwards to capture the pages' fixed dialogs.
 */
export default function DashboardTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
