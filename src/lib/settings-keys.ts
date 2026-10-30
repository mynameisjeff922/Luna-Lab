/**
 * Setting keys, shared by the client hook (src/lib/settings.ts) and the server
 * route (/api/settings).
 *
 * Deliberately its own module with NO "use client" directive: settings.ts is
 * client-only, and importing this whitelist from there into a route handler
 * fails at runtime ("attempted to call a client function from the server") —
 * a boundary TypeScript doesn't check.
 */

export const SETTING_KEYS = [
  "invoice-settings",
  "invoice-draft",
  "income-goal",
  "wheel-used-topics",
  "hide-amounts",
  "sidebar-collapsed",
  "snorlax-spot",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export function isSettingKey(key: string): key is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(key);
}
