"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A text input with a suggestion list — what a `<datalist>` was here, minus
 * its one real problem: a datalist filters by what's already in the box, so a
 * filled cell only ever offered its own value. This opens on the WHOLE list
 * (in the order given — most used first) with the current value marked, and
 * only filters once you start typing. Free text is still allowed.
 *
 * The list is `position: fixed`, measured from the input, so the grid's
 * scrolling container can't clip it. While it's open, ↑/↓/Enter/Esc drive the
 * list; while it's closed, keys go to `onKeyDown` (the grid's row navigation).
 */

interface ComboInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "list"> {
  value: string;
  onValueChange: (value: string) => void;
  options: string[];
}

export function ComboInput({ value, onValueChange, options, onKeyDown, onFocus, onBlur, className, ...rest }: ComboInputProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  // Only filter once the user has typed since opening; until then, show everything.
  const [filtering, setFiltering] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; flipUp: boolean } | null>(null);

  const query = value.trim().toLowerCase();
  const shown = filtering && query ? options.filter((o) => o.toLowerCase().includes(query)) : options;

  const place = () => {
    const r = inputRef.current?.getBoundingClientRect();
    if (!r) return;
    const flipUp = window.innerHeight - r.bottom < 260 && r.top > 260;
    setRect({ left: r.left, top: flipUp ? r.top - 4 : r.bottom + 4, width: Math.max(r.width, 200), flipUp });
  };

  const openList = () => {
    place();
    setFiltering(false);
    // The current value, or for an empty cell the most-used suggestion, so Enter picks it.
    setHighlight(Math.max(0, options.indexOf(value)));
    setOpen(true);
  };

  const pick = (option: string) => {
    onValueChange(option);
    setOpen(false);
  };

  // Follow the input while the grid or page scrolls underneath it, and close
  // as soon as focus is anywhere else — blur alone can be missed (a hot reload,
  // a focus change the browser never reports to this input).
  useEffect(() => {
    if (!open) return;
    const onFocusIn = (e: FocusEvent) => e.target !== inputRef.current && setOpen(false);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open]);

  // Keep the highlighted option (the current value, on open) in view.
  useLayoutEffect(() => {
    if (!open || highlight < 0) return;
    listRef.current?.children[highlight]?.scrollIntoView({ block: "nearest" });
  }, [open, highlight]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (open && shown.length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setHighlight((h) => (h + step + shown.length) % shown.length);
        return;
      }
      if (e.key === "Enter" && highlight >= 0 && highlight < shown.length) {
        e.preventDefault();
        pick(shown[highlight]);
        return;
      }
    }
    if (open && e.key === "Escape") {
      // Close the list without closing the whole popup.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }
    onKeyDown?.(e);
  };

  return (
    <>
      <input
        {...rest}
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onValueChange(e.target.value);
          if (!open) place();
          setOpen(true);
          setFiltering(true);
          setHighlight(0);
        }}
        onFocus={(e) => {
          openList();
          onFocus?.(e);
        }}
        onClick={() => !open && openList()}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
        onKeyDown={handleKeyDown}
        className={className}
      />
      {open && rect && shown.length > 0 && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            transform: rect.flipUp ? "translateY(-100%)" : undefined,
          }}
          className="fixed z-[60] max-h-60 animate-pop-in overflow-auto rounded-lg border border-[var(--border-hairline-strong)] bg-white py-1 text-sm shadow-[var(--shadow-card-hover)]"
        >
          {shown.map((option, i) => (
            <li
              key={option}
              role="option"
              aria-selected={option === value}
              // mousedown, not click: the input's blur would close the list first.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(option);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-[var(--text-primary)]",
                i === highlight && "bg-blue-50",
                option === value && "font-semibold",
              )}
            >
              {option}
              {option === value && <Check size={13} className="shrink-0 text-[var(--series-1)]" />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
