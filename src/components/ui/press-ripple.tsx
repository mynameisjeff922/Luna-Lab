"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import type { ComponentProps, KeyboardEvent, MouseEvent, PointerEvent } from "react";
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
 * events and removes itself. It also feeds the cursor position to the
 * `hover-glow` spotlight. `PressLink` holds its navigation until the drop
 * has finished (`rippleDone`), so the page doesn't change under it.
 */
export function usePressRipple<T extends HTMLElement>() {
  return {
    /** Moves the `hover-glow` spotlight to the cursor (mouse and pen only). */
    onPointerMove(e: PointerEvent<T>) {
      if (e.pointerType === "touch") return;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--glow-x", `${e.clientX - r.left}px`);
      el.style.setProperty("--glow-y", `${e.clientY - r.top}px`);
    },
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

/** The element's latest drop, settling when it has finished spreading. */
const lastDrop = new WeakMap<HTMLElement, Promise<void>>();

/** Resolves once the element's latest ripple has finished (at once if none). */
export function rippleDone(el: HTMLElement): Promise<void> {
  return lastDrop.get(el) ?? Promise.resolve();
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
  // A splash where the drop lands, then two rings travelling outward.
  for (const part of ["ripple-splash", "ripple-ring", "ripple-ring"]) {
    const child = document.createElement("span");
    child.className = part;
    span.appendChild(child);
  }
  el.appendChild(span);
  const done = new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      span.remove();
      resolve();
    };
    // Done when every part has finished, whichever ends last.
    void Promise.all(span.getAnimations({ subtree: true }).map((a) => a.finished)).then(finish, finish);
    // In case the animations never run (hidden tab, animations off).
    window.setTimeout(finish, 900);
  });
  lastDrop.set(el, done);
}

/** A plain left click that the Link itself would turn into a navigation. */
function isPlainClick(e: MouseEvent<HTMLAnchorElement>) {
  const target = e.currentTarget.getAttribute("target");
  return (
    !e.defaultPrevented &&
    e.button === 0 &&
    !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey &&
    (!target || target === "_self")
  );
}

/**
 * A Next `Link` with the spring press and ripple. A plain click waits for the
 * ripple to finish before navigating, so the page moves after it rather than
 * mid-spread. Modified clicks (new tab, etc.) and object hrefs behave as usual;
 * under reduced motion there's nothing to wait for, so it goes at once.
 */
export function PressLink({ className, ...props }: ComponentProps<typeof Link>) {
  const handlers = usePressRipple<HTMLAnchorElement>();
  const router = useRouter();
  const going = useRef(false);
  return (
    <Link
      {...props}
      {...handlers}
      onClick={(e) => {
        props.onClick?.(e);
        const href = props.href;
        if (typeof href !== "string" || !isPlainClick(e)) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        e.preventDefault();
        if (going.current) return;
        going.current = true;
        void rippleDone(e.currentTarget).then(() => {
          going.current = false;
          if (props.replace) router.replace(href, { scroll: props.scroll });
          else router.push(href, { scroll: props.scroll });
        });
      }}
      onPointerMove={(e) => {
        handlers.onPointerMove(e);
        props.onPointerMove?.(e);
      }}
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
      className={cn("motion-spring hover-glow relative isolate overflow-hidden", className)}
    />
  );
}
