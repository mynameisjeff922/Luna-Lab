"use client";

const RADIUS = 84;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface CountdownRingProps {
  /** Seconds remaining (can be fractional for smooth ring motion). */
  remaining: number;
  total: number;
  color: string;
  label: string;
}

export function CountdownRing({ remaining, total, color, label }: CountdownRingProps) {
  const progress = total > 0 ? Math.max(remaining / total, 0) : 0;
  const seconds = Math.max(Math.ceil(remaining), 0);

  return (
    <div className="relative h-56 w-56">
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
        <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="rgba(16,24,40,0.08)" strokeWidth="12" />
        <circle
          cx="100"
          cy="100"
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
          style={{ transition: "stroke-dashoffset 0.25s linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-6xl font-bold tabular-nums text-[var(--text-primary)]">{seconds}</span>
        <span className="mt-1 text-sm font-medium uppercase tracking-widest text-[var(--text-muted)]">{label}</span>
      </div>
    </div>
  );
}
