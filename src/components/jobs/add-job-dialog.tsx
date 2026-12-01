"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { jobsApi, type ApiResult } from "@/components/jobs/jobs-client";

/**
 * Add a post by its link. OnlineJobs.ph and LinkedIn links fill themselves in;
 * JobStreet (which can't be read automatically) and anything else need the
 * title and, for a useful fit score, the description pasted in.
 */
export function AddJobDialog({
  onClose,
  onAdded,
  onError,
}: {
  onClose: () => void;
  onAdded: (id: string) => void;
  onError: (res: ApiResult<unknown>) => void;
}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [salary, setSalary] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const readable = /onlinejobs\.ph|linkedin\.com/i.test(url);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setProblem(null);
    const res = await jobsApi<{ id: string; existed: boolean }>("/api/jobs", {
      method: "POST",
      body: JSON.stringify({ url, title, company, salary, description }),
    });
    setSaving(false);
    if (res.ok && res.data) return onAdded(res.data.id);
    if (res.status === 400) setProblem(res.error);
    else onError(res);
  };

  const field = "mt-1 block w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-2.5 py-1.5 text-sm text-[var(--text-primary)]";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 animate-fade-in bg-[#0b1a4a]/30" onClick={onClose} aria-hidden />
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-job-title"
        className="relative w-full max-w-lg animate-dialog-in rounded-2xl bg-white p-5 shadow-[var(--shadow-card-hover)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="add-job-title" className="text-lg font-bold text-[var(--text-primary)]">
              Add a job
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Paste a link. OnlineJobs.ph and LinkedIn fill themselves in; for JobStreet, paste the title and description too.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Link to the post
            <input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://ph.jobstreet.com/job/…" className={field} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Job title{readable ? " (optional)" : ""}
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Company
              <input value={company} onChange={(e) => setCompany(e.target.value)} className={field} />
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Pay
            <input value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="₱40,000 – ₱55,000 a month" className={field} />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Description{readable ? " (optional)" : ""}
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={6} className={`${field} resize-y`} />
          </label>
        </div>

        {problem && <p className="mt-3 text-sm text-[var(--status-critical)]">{problem}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-[var(--sidebar-bg)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-70">
            {saving ? "Adding…" : "Add job"}
          </button>
        </div>
      </form>
    </div>
  );
}
