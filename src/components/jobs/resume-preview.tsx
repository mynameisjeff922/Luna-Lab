"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TailoredResume } from "@/lib/job-tailor";
import { resumePdf } from "@/components/jobs/resume-pdf";

/** Wait this long after the last tick before redrawing, so a run of ticks draws once. */
const REDRAW_MS = 220;

/**
 * The resume exactly as the PDF comes out: the same jsPDF document the
 * Download button saves (`resumePdf`, type fitted, no line dropped), drawn
 * page by page with pdf.js. Both libraries load only when this is shown.
 *
 * The pages are drawn off screen and swapped in whole, so the old pages stay
 * up while the new ones draw instead of flashing blank on every tick.
 */
export function ResumePreview({ resume, onPages }: { resume: TailoredResume; onPages?: (pages: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reportPages = useRef(onPages);
  reportPages.current = onPages;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width / 20) * 20));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const doc = await resumePdf(resume, { trim: false });
        const data = new Uint8Array(doc.output("arraybuffer"));
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ data }).promise;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvases: HTMLCanvasElement[] = [];
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.className = "block rounded-sm bg-white shadow-[var(--shadow-card)] ring-1 ring-[var(--border-hairline)]";
          canvas.setAttribute("aria-label", `Page ${n} of ${pdf.numPages}`);
          canvas.setAttribute("role", "img");
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
          if (cancelled) break;
          canvases.push(canvas);
        }
        const pages = pdf.numPages;
        void pdf.destroy();
        if (cancelled) return;
        host.current?.replaceChildren(...canvases);
        setError(null);
        reportPages.current?.(pages);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "The preview couldn't be drawn.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, REDRAW_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [resume, width]);

  return (
    <div className="relative">
      {error && <p className="mb-2 text-sm text-[var(--status-critical)]">{error}</p>}
      <div ref={host} className="flex min-h-[24rem] flex-col gap-4" />
      <span
        aria-live="polite"
        className={cn(
          "pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] shadow-sm transition-opacity",
          busy ? "opacity-100" : "opacity-0",
        )}
      >
        <LoaderCircle size={12} className="animate-spin" />
        Updating
      </span>
    </div>
  );
}
