"use client";

import type { RefObject } from "react";
import { Maximize, RotateCcw, RotateCw } from "lucide-react";
import type { ViewControls } from "./free-camera";

const QUARTER = Math.PI / 4;

/**
 * Turn and reset buttons over a 3D scene, for a trackpad or a phone where a
 * right-drag or a two-finger twist is awkward. Takes `free-camera` as a type
 * only, so three.js stays out of the page's own bundle.
 */
export function ViewButtons({ view, className }: { view: RefObject<ViewControls | null>; className?: string }) {
  const button =
    "flex h-9 w-9 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)]";
  return (
    <div
      className={`flex overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-white/90 shadow-[var(--shadow-card)] backdrop-blur ${className ?? ""}`}
    >
      <button type="button" className={button} aria-label="Turn the view left" title="Turn left" onClick={() => view.current?.turn(-QUARTER)}>
        <RotateCcw size={16} />
      </button>
      <button type="button" className={button} aria-label="Turn the view right" title="Turn right" onClick={() => view.current?.turn(QUARTER)}>
        <RotateCw size={16} />
      </button>
      <button type="button" className={button} aria-label="Reset the view" title="Reset the view" onClick={() => view.current?.reset()}>
        <Maximize size={16} />
      </button>
    </div>
  );
}
