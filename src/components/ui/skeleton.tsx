import { cn } from "@/lib/utils";

/** A grey placeholder block for loading screens. Pulses unless reduced motion is on. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-lg bg-[var(--gridline)] motion-safe:animate-pulse", className)} />;
}

/** A white card holding placeholder blocks, matching Card's look. */
export function SkeletonCard({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div
      aria-hidden
      className={cn(
        "rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
