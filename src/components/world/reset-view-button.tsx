"use client";

import type { RefObject } from "react";
import { Maximize } from "lucide-react";
import type { ViewControls } from "./free-camera";

/**
 * A button over a 3D scene that goes back to the opening view. Takes
 * `free-camera` as a type only, so three.js stays out of the page's own bundle.
 */
export function ResetViewButton({ view, className }: { view: RefObject<ViewControls | null>; className?: string }) {
  return (
    <button
      type="button"
      aria-label="Reset the view"
      title="Reset the view"
      onClick={() => view.current?.reset()}
      className={`flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-white/90 text-[var(--text-secondary)] shadow-[var(--shadow-card)] backdrop-blur transition-colors hover:text-[var(--text-primary)] ${className ?? ""}`}
    >
      <Maximize size={16} />
    </button>
  );
}
