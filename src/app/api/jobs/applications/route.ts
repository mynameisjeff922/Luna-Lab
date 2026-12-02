import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase";
import { serverError } from "@/lib/api-errors";
import { isoDateInAppZone } from "@/lib/tasks";
import { APPLICATION_COLUMNS, isJobStatus, rowToApplication, type ApplicationRow, type JobStatus, type StatusChange } from "@/lib/jobs";
import { badRequest, idBody, idField, isoDate, lenient, readBody } from "@/lib/validate";

/**
 * Applications: one per post, keyed by the post's id.
 *
 * PUT creates or updates it. A status change is appended to `history` with
 * the time it happened — the dashboard's response rate and days-to-reply are
 * read from there, so history is only ever added to. Moving to Applied stamps
 * today's Manila date unless a date was given or one is already set.
 *
 * DELETE only removes an application still at Saved: anything further along
 * carries history the dashboard counts.
 */

export const dynamic = "force-dynamic";


const applicationPut = z.object({
  jobId: idField,
  status: lenient(z.custom<JobStatus>(isJobStatus)),
  // null clears the date, so it is a real value here.
  appliedOn: lenient(isoDate.nullable()),
  notes: lenient(z.string().max(5000)),
  // The three below override what the post says; null (or blank) clears them.
  contact: lenient(z.string().max(200).nullable()),
  hoursPerWeek: lenient(z.number().positive().max(100).nullable()),
  pay: lenient(z.string().max(200).nullable()),
});

/** Trimmed text for a clearable field: undefined keeps the current value, blank clears it. */
const nextText = (value: string | null | undefined, current: string | null | undefined) =>
  value === undefined ? (current ?? null) : value?.trim() || null;

export async function PUT(req: Request) {
  const body = await readBody(req, applicationPut, "Expected { jobId, status }.");
  if (!body.ok) return body.response;
  const { jobId, status, appliedOn, notes, contact, hoursPerWeek, pay } = body.data;
  const supabase = getSupabase();

  const { data: current, error: readError } = await supabase
    .from("job_applications")
    .select(APPLICATION_COLUMNS)
    .eq("job_id", jobId)
    .maybeSingle<ApplicationRow>();
  if (readError) return serverError("PUT /api/jobs/applications", readError);
  if (!current && !status) return badRequest("A new application needs a status.");

  const now = new Date().toISOString();
  const history: StatusChange[] = Array.isArray(current?.history) ? [...current.history] : [];
  const nextStatus = status ?? current!.status;
  if (!current || nextStatus !== current.status) history.push({ status: nextStatus, at: now });

  let nextAppliedOn = appliedOn !== undefined ? appliedOn : (current?.applied_on ?? null);
  if (appliedOn === undefined && nextStatus === "applied" && !nextAppliedOn) nextAppliedOn = isoDateInAppZone(now);

  const row = {
    job_id: jobId,
    status: nextStatus,
    applied_on: nextAppliedOn,
    notes: nextText(notes, current?.notes),
    contact: nextText(contact, current?.contact),
    hours_per_week: hoursPerWeek !== undefined ? hoursPerWeek : (current?.hours_per_week ?? null),
    pay: nextText(pay, current?.pay),
    history,
    updated_at: now,
    ...(current ? {} : { created_at: now }),
  };
  const { data, error } = await supabase.from("job_applications").upsert(row).select(APPLICATION_COLUMNS).single<ApplicationRow>();
  if (error) return serverError("PUT /api/jobs/applications", error);
  return NextResponse.json(rowToApplication(data));
}

export async function DELETE(req: Request) {
  const body = await readBody(req, idBody, "Expected { id }.");
  if (!body.ok) return body.response;
  const { error, count } = await getSupabase()
    .from("job_applications")
    .delete({ count: "exact" })
    .eq("job_id", body.data.id)
    .eq("status", "saved");
  if (error) return serverError("DELETE /api/jobs/applications", error);
  if (!count) return badRequest("Only a saved job can be removed; change its status instead.");
  return NextResponse.json({ ok: true });
}
