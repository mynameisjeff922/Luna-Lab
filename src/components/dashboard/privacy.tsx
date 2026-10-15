"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { isBoolean, useSyncedSetting } from "@/lib/settings";

const PrivacyContext = createContext<{ hidden: boolean; toggle: () => void }>({
  hidden: false,
  toggle: () => {},
});

/**
 * Wraps the dashboard; when hidden, adds the `privacy-on` class so every
 * element tagged `.amount` (and chart value axes) is blurred via CSS.
 */
export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useSyncedSetting<boolean>("hide-amounts", false, isBoolean);

  const toggle = () => setHidden(!hidden);

  return (
    <PrivacyContext.Provider value={{ hidden, toggle }}>
      <div className={hidden ? "privacy-on" : undefined}>{children}</div>
    </PrivacyContext.Provider>
  );
}

/**
 * Whether privacy mode is on — for amounts drawn somewhere the `.amount` CSS
 * can't reach, such as text painted into Money Town's 3D scene.
 */
export function usePrivacyHidden(): boolean {
  return useContext(PrivacyContext).hidden;
}

/** Eye button that toggles privacy mode. "dark" sits on the navy hero card, "light" on the page. */
export function PrivacyToggle({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const { hidden, toggle } = useContext(PrivacyContext);

  return (
    <button
      onClick={toggle}
      aria-label={hidden ? "Show amounts" : "Hide amounts"}
      title={hidden ? "Show amounts" : "Hide amounts"}
      className={
        variant === "dark"
          ? "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/80 transition-all duration-200 hover:scale-110 hover:bg-white/25 hover:text-white active:scale-95"
          : "flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-card)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
      }
    >
      {hidden ? <EyeOff size={17} strokeWidth={2} /> : <Eye size={17} strokeWidth={2} />}
    </button>
  );
}
