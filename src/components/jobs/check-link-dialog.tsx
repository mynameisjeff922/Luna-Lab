"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

/**
 * Paste a link and open it on the check page in a new tab: the fit, the KISS
 * note and the resume, without adding the post to the list.
 */
export function CheckLinkDialog({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    window.open(`/jobs/check?url=${encodeURIComponent(url.trim())}`, "_blank", "noopener");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 animate-fade-in bg-[#0b1a4a]/30" onClick={onClose} aria-hidden />
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="check-link-title"
        className="relative w-full max-w-lg animate-dialog-in rounded-2xl bg-white p-5 shadow-[var(--shadow-card-hover)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="check-link-title" className="text-lg font-bold text-[var(--text-primary)]">
              Check a link
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Opens in a new tab with the fit, a short note and a resume. It isn&apos;t added to your list unless you track it there.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X size={18} />
          </button>
        </div>
        <label className="mt-4 block text-xs font-medium text-[var(--text-secondary)]">
          Link to the post
          <input
            required
            autoFocus
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="OnlineJobs.ph, LinkedIn or JobStreet"
            className="mt-1 block w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Cancel
          </button>
          <button type="submit" className="rounded-lg bg-[var(--sidebar-bg)] px-3 py-1.5 text-sm font-medium text-white">
            Open check
          </button>
        </div>
      </form>
    </div>
  );
}
