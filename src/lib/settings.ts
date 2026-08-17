"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SettingKey } from "@/lib/settings-keys";

export type { SettingKey };

/**
 * Small scalar settings, synced across devices via the app_settings table.
 *
 * These keep a localStorage copy as a *cache*, not as the source of truth.
 * Reading the server alone would mean a visible flash of the wrong state on
 * every page load — for `hide-amounts` that flash is a privacy leak (real
 * balances rendered before the mask applies), and for `sidebar-collapsed` it's
 * a layout jump. So: paint from the local cache immediately, then reconcile
 * with the server once it answers.
 */

function readCache<T>(key: SettingKey): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function writeCache(key: SettingKey, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or unavailable — the server copy is still authoritative.
  }
}

/**
 * A setting that lives in Supabase but paints instantly from a local cache.
 *
 * `validate` rejects malformed stored/served values so a corrupt row can't
 * break the UI. The returned `loaded` flag is true once the local cache has
 * been consulted — not once the network answers — because that's the point at
 * which it's safe to render.
 */
export function useSyncedSetting<T>(
  key: SettingKey,
  fallback: T,
  validate: (value: unknown) => value is T,
): [T, (value: T) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  // Guards against a slow server response clobbering a change made meanwhile.
  const dirty = useRef(false);

  useEffect(() => {
    const cached = readCache<unknown>(key);
    const hasCached = validate(cached);
    if (hasCached) setValue(cached);
    setLoaded(true);

    (async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) return;
        const data = (await res.json()) as { settings: Record<string, unknown> };
        const remote = data.settings[key];

        if (validate(remote)) {
          // Server wins — this is how a change made on another device arrives.
          if (!dirty.current) {
            setValue(remote);
            writeCache(key, remote);
          }
          return;
        }

        // Nothing stored server-side yet but this browser has a value from
        // before the migration: push it up once so it reaches other devices.
        // Safe to do silently — these are single scalars, so there's no
        // merge ambiguity of the kind the list features needed a prompt for.
        if (hasCached) {
          void fetch("/api/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key, value: cached }),
          }).catch(() => {});
        }
      } catch {
        // Offline or server error — the cached value stands.
      }
    })();
    // `validate` is a stable module-level predicate at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T) => {
      dirty.current = true;
      setValue(next);
      writeCache(key, next);
      // Fire-and-forget: a 401 (signed out) must not disrupt a UI toggle.
      // The change still applies locally; it just won't reach other devices.
      void fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: next }),
      }).catch(() => {});
    },
    [key],
  );

  return [value, update, loaded];
}

export const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
export const isPositiveNumber = (v: unknown): v is number => typeof v === "number" && !Number.isNaN(v) && v > 0;
export const isNumberArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => typeof n === "number");
