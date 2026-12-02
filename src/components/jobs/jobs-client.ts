"use client";

import { STATUS_META, type Application, type JobStatus } from "@/lib/jobs";

/** Client-side helpers shared by the Job Hunt components. */

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export async function jobsApi<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, status: res.status, data: null, error: body?.error ?? `Request failed (${res.status}).` };
    return { ok: true, status: res.status, data: body as T, error: null };
  } catch {
    return { ok: false, status: 0, data: null, error: "Couldn't reach the server." };
  }
}

export interface ApplicationHandlers {
  onApplication: (jobId: string, application: Application | null) => void;
  onReload: () => Promise<void>;
  onError: (res: ApiResult<unknown>) => void;
}

/** Manila's calendar date, yyyy-mm-dd — the day an application is stamped with. */
export function manilaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

/**
 * Change an application's status (or start one), optimistically. A failed
 * write re-reads the board so the screen can't drift from the database.
 */
export async function saveApplication(
  jobId: string,
  current: Application | null,
  patch: { status?: JobStatus; appliedOn?: string | null; notes?: string; contact?: string | null; hoursPerWeek?: number | null; pay?: string | null },
  { onApplication, onReload, onError }: ApplicationHandlers,
) {
  const now = new Date().toISOString();
  const status = patch.status ?? current?.status ?? "saved";
  const optimistic: Application = {
    jobId,
    status,
    appliedOn:
      patch.appliedOn !== undefined
        ? patch.appliedOn
        : (current?.appliedOn ?? (status === "applied" ? manilaToday() : null)),
    notes: patch.notes !== undefined ? patch.notes || null : (current?.notes ?? null),
    contact: patch.contact !== undefined ? patch.contact?.trim() || null : (current?.contact ?? null),
    hoursPerWeek: patch.hoursPerWeek !== undefined ? patch.hoursPerWeek : (current?.hoursPerWeek ?? null),
    pay: patch.pay !== undefined ? patch.pay?.trim() || null : (current?.pay ?? null),
    history:
      !current || status !== current.status ? [...(current?.history ?? []), { status, at: now }] : current.history,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  };
  onApplication(jobId, optimistic);

  // One write at a time per application. The route reads the row and writes
  // it back whole, so two at once (contact and hours typed within the same
  // pause) would each put back the field the other just changed.
  const run = async () => {
    const res = await jobsApi<Application>("/api/jobs/applications", {
      method: "PUT",
      body: JSON.stringify({ jobId, ...patch }),
    });
    if (res.ok && res.data) onApplication(jobId, res.data);
    else {
      onError(res);
      await onReload();
    }
  };
  const next = (writes.get(jobId) ?? Promise.resolve()).then(run, run);
  writes.set(jobId, next);
  await next;
  if (writes.get(jobId) === next) writes.delete(jobId);
}

/** The last queued write per application; see saveApplication. */
const writes = new Map<string, Promise<void>>();

/** Remove an application still at Saved. */
export async function unsaveApplication(jobId: string, handlers: ApplicationHandlers) {
  handlers.onApplication(jobId, null);
  const res = await jobsApi("/api/jobs/applications", { method: "DELETE", body: JSON.stringify({ id: jobId }) });
  if (!res.ok) {
    handlers.onError(res);
    await handlers.onReload();
  }
}

export const statusLabel = (s: JobStatus) => STATUS_META[s].label;
