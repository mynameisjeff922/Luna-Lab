import type { ReactNode } from "react";

/**
 * Moving between apps (hub → Tasks, Tasks → Dashboard) fades the new screen
 * in. A template, unlike a layout, mounts afresh on each navigation, which is
 * what re-runs the animation. Opacity only here: this wraps the dashboard's
 * fixed sidebar, and a translate would make it the sidebar's containing block
 * for the length of the animation. The dashboard's own template adds the rise.
 *
 * It re-mounts only when the top-level segment changes, so a search-param
 * change (?month=, filters) never replays it.
 */
export default function RootTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-fade-in">{children}</div>;
}
