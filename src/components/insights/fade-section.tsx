"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Crossfades its children whenever `viewKey` changes (e.g. "income" -> "expense").
 * The content itself can be server-rendered — it's passed in as `children`,
 * not fetched here — this component only owns the opacity transition.
 */
export function FadeSection({ viewKey, children }: { viewKey: string; children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(false);
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, [viewKey]);

  return <div className={cn("transition-opacity duration-300 ease-out", visible ? "opacity-100" : "opacity-0")}>{children}</div>;
}
