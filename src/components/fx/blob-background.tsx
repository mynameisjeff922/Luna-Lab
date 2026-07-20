interface BlobBackgroundProps {
  /** Three blob colors, top-left / right / bottom. Defaults to the pastel hub palette. */
  colors?: [string, string, string];
  opacity?: number;
}

const DEFAULT_COLORS: [string, string, string] = ["#8ab7f2", "#c4b5f0", "#f3b8c8"];

/** Soft, slowly-drifting colored blobs. Pure CSS — respects prefers-reduced-motion. */
export function BlobBackground({ colors = DEFAULT_COLORS, opacity }: BlobBackgroundProps) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="blob h-[45vmax] w-[45vmax] -left-[10vmax] -top-[12vmax]"
        style={{ background: colors[0], opacity, animation: "blob-drift-1 26s ease-in-out infinite" }}
      />
      <div
        className="blob h-[40vmax] w-[40vmax] -right-[8vmax] top-[8vmax]"
        style={{ background: colors[1], opacity, animation: "blob-drift-2 32s ease-in-out infinite" }}
      />
      <div
        className="blob h-[38vmax] w-[38vmax] left-[22vmax] -bottom-[14vmax]"
        style={{ background: colors[2], opacity, animation: "blob-drift-3 28s ease-in-out infinite" }}
      />
    </div>
  );
}
