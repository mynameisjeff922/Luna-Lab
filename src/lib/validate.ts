import { NextResponse } from "next/server";
import { z } from "zod";

/**
 * Request-body validation for the API routes, with zod.
 *
 * Each route states the shape it accepts once, as a schema, instead of a run
 * of hand-written `typeof` checks that could quietly disagree with what the
 * handler then reads. Server-side only in practice (routes import it); the
 * client keeps its own small type guards for the one-time localStorage
 * imports, so zod never lands in a page bundle.
 *
 * Two conventions carried over from the hand-written checks:
 *  - Required fields fail the request with a 400 and the route's own message.
 *  - Optional PATCH fields go through `lenient()`: an invalid value is dropped
 *    rather than failing the whole edit, so one stale field from an old tab
 *    can't block the rest of the change. The routes always worked this way.
 */

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "yyyy-mm-dd". */
export const isoDate = z.string().regex(ISO_DATE);
/** "HH:MM". */
export const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
/** A non-empty id. */
export const idField = z.string().min(1);
/** Non-blank text, trimmed. */
export const text = z.string().trim().min(1);

/** An optional field whose invalid values are ignored (undefined) rather than rejected. */
export const lenient = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

/** Trimmed text, or null for anything blank — so "" never becomes a real value. */
export const trimmedOrNull = (value: string | null | undefined): string | null =>
  value && value.trim() ? value.trim() : null;

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

type Parsed<S extends z.ZodType> = { ok: true; data: z.output<S> } | { ok: false; response: NextResponse };

/**
 * Check `value` against `schema`. On failure, 400 with `message` — the
 * route's own wording, which the client may show — or, without one, the
 * first issue's message (set per field with `{ error: "…" }`).
 */
export function parse<S extends z.ZodType>(schema: S, value: unknown, message?: string): Parsed<S> {
  const result = schema.safeParse(value);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, response: badRequest(message ?? result.error.issues[0]?.message ?? "Invalid request.") };
}

/** Read the JSON body and check it. Malformed JSON is treated as an empty body. */
export async function readBody<S extends z.ZodType>(req: Request, schema: S, message?: string): Promise<Parsed<S>> {
  const body = await req.json().catch(() => null);
  return parse(schema, body, message);
}

/** `{ id }` — the body every DELETE takes. */
export const idBody = z.object({ id: idField });

/** `{ id, patch }` — the envelope every PATCH takes; `patch` is checked by the route. */
export const patchBody = <P extends z.ZodType>(patch: P) => z.object({ id: idField, patch });
