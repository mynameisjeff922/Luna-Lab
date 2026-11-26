"use client";

import Link from "next/link";
import type { ComponentProps, KeyboardEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * Spring press plus a water-drop ripple, for the hub cards and the finance
 * sidebar nav (not every button). Spread the handlers onto an element that has
 * the `motion-spring` class and `relative overflow-hidden` with a radius, so
 * the drop is clipped to its corners. CSS lives in globals.css.
 *
 * It marks the element `data-pressed` while held (pointer or Enter/Space —
 * a link gets no :active from the keyboard) and drops a `.ripple-drop` span at
 * the press point, or the centre for a key. The span never takes pointer
 * events and removes itself, so clicks and navigation are untouched.
 */
export function usePressRipple<T extends HTMLElement>() {
  return {
    onPointerDown(e: PointerEvent<T>) {
      if (e.button !== 0) return;
      const el = e.currentTarget;
      press(el);
      drop(el, e.clientX, e.clientY);
      const release = () => {
        unpress(el);
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
      };
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
    },
    onKeyDown(e: KeyboardEvent<T>) {
      const el = e.currentTarget;
      // Space activates a button but only scrolls past a link.
      const activates = e.key === "Enter" || (e.key === " " && el.tagName !== "A");
      if (e.repeat || !activates) return;
      const r = el.getBoundingClientRect();
      press(el);
      drop(el, r.left + r.width / 2, r.top + r.height / 2);
    },
    onKeyUp(e: KeyboardEvent<T>) {
      unpress(e.currentTarget);
    },
    onBlur(e: { currentTarget: T }) {
      unpress(e.currentTarget);
    },
  };
}

function press(el: HTMLElement) {
  el.setAttribute("data-pressed", "");
}

function unpress(el: HTMLElement) {
  el.removeAttribute("data-pressed");
}

function drop(el: HTMLElement, clientX: number, clientY: number) {
  const r = el.getBoundingClientRect();
  // Measured against the unscaled box: the squash hasn't started yet.
  const x = clientX - r.left;
  const y = clientY - r.top;
  // Big enough to reach the farthest corner.
  const radius = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
  const span = document.createElement("span");
  span.className = "ripple-drop";
  span.setAttribute("aria-hidden", "true");
  span.style.left = `${x}px`;
  span.style.top = `${y}px`;
  span.style.width = span.style.height = `${radius * 2}px`;
  const remove = () => span.remove();
  span.addEventListener("animationend", remove, { once: true });
  // In case the animation never runs (hidden tab, animations off).
  window.setTimeout(remove, 1200);
  el.appendChild(span);
}

/** A Next `Link` with the spring press and ripple. */
export function PressLink({ className, ...props }: ComponentProps<typeof Link>) {
  const handlers = usePressRipple<HTMLAnchorElement>();
  return (
    <Link
      {...props}
      {...handlers}
      onPointerDown={(e) => {
        handlers.onPointerDown(e);
        props.onPointerDown?.(e);
      }}
      onKeyDown={(e) => {
        handlers.onKeyDown(e);
        props.onKeyDown?.(e);
      }}
      onKeyUp={(e) => {
        handlers.onKeyUp(e);
        props.onKeyUp?.(e);
      }}
      onBlur={(e) => {
        handlers.onBlur(e);
        props.onBlur?.(e);
      }}
      className={cn("motion-spring relative isolate overflow-hidden", className)}
    />
  );
}
