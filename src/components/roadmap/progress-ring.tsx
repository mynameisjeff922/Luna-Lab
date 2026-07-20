/**
 * A small circular progress indicator (SVG). Complements the linear bars used
 * elsewhere. Presentational only — pass a 0–100 value and a color.
 */
export function ProgressRing({
  value,
  size = 44,
  stroke = 4,
  color = "var(--series-1)",
  trackColor = "var(--gridline)",
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  /** Optional text drawn in the middle (defaults to the rounded percentage). */
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <span className="absolute text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
