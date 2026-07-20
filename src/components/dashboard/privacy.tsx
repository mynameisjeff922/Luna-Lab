"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

const STORAGE_KEY = "hide-amounts";

const PrivacyContext = createContext<{ hidden: boolean; toggle: () => void }>({
  hidden: false,
  toggle: () => {},
});

/**
 * Wraps the dashboard; when hidden, adds the `privacy-on` class so every
 * element tagged `.amount` (and chart value axes) is blurred via CSS.
 */
export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(window.localStorage.getItem(STORAGE_KEY) === "true");
  }, []);

  const toggle = () => {
    setHidden((prev) => {
      const next = !prev;
      window.localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  };

  return (
    <PrivacyContext.Provider value={{ hidden, toggle }}>
      <div className={hidden ? "privacy-on" : undefined}>{children}</div>
    </PrivacyContext.Provider>
  );
}

/** Eye button that toggles privacy mode. Styled for the navy hero card. */
export function PrivacyToggle() {
  const { hidden, toggle } = useContext(PrivacyContext);

  return (
    <button
      onClick={toggle}
      aria-label={hidden ? "Show amounts" : "Hide amounts"}
      title={hidden ? "Show amounts" : "Hide amounts"}
      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/80 transition-all duration-200 hover:scale-110 hover:bg-white/25 hover:text-white active:scale-95"
    >
      {hidden ? <EyeOff size={17} strokeWidth={2} /> : <Eye size={17} strokeWidth={2} />}
    </button>
  );
}
