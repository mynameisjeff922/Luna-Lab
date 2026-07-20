"use client";

import { useEffect, useState } from "react";
import { Quote } from "lucide-react";
import { MOTIVATIONAL_QUOTES } from "@/lib/roadmap/data";

/**
 * Rotating motivational quote. Isolated in its own component so that later it can
 * be swapped for a fetched "quote of the day" without touching the hero.
 *
 * The first render is deterministic (index 0) to avoid a hydration mismatch; the
 * random pick happens only after mount.
 */
export function MotivationalQuote() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length));
  }, []);

  const quote = MOTIVATIONAL_QUOTES[index];

  return (
    <figure className="flex items-start gap-2.5">
      <Quote size={16} className="mt-0.5 shrink-0 text-white/40" />
      <div>
        <blockquote className="text-sm italic leading-snug text-white/85">“{quote.text}”</blockquote>
        <figcaption className="mt-1 text-[11px] font-medium text-white/50">— {quote.author}</figcaption>
      </div>
    </figure>
  );
}
