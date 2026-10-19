import { NextResponse } from "next/server";
import { getSupabase, selectAll } from "@/lib/supabase";
import { isSettingKey } from "@/lib/settings-keys";
import { serverError } from "@/lib/api-errors";
import { readBody } from "@/lib/validate";
import { z } from "zod";

/**
 * Key/value settings. GET is public; PUT is gated by src/middleware.ts.
 * Keys are whitelisted so this can't become an arbitrary write endpoint.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getSupabase();

  // Bounded by the key whitelist, so this will never page more than once. It
  // goes through selectAll regardless, so every read in the app looks the same
  // and nobody has to work out which tables are "safe" to select plainly.
  const { data, error } = await selectAll<{ key: string; value: unknown }>((from, to) =>
    supabase.from("app_settings").select("key, value").order("key").range(from, to),
  );
  if (error) return serverError("GET /api/settings", error);

  const settings: Record<string, unknown> = {};
  for (const row of data) settings[row.key] = row.value;
  return NextResponse.json({ settings });
}

const settingPut = z.object(
  {
    key: z.string().refine(isSettingKey, { error: "Unknown setting key." }),
    // Any JSON value, but it has to be there: an absent value would store null.
    value: z.unknown().refine((v) => v !== undefined, { error: "Expected { key, value }." }),
  },
  { error: "Expected { key, value }." },
);

export async function PUT(req: Request) {
  const body = await readBody(req, settingPut);
  if (!body.ok) return body.response;
  const { key, value } = body.data;

  const { error } = await getSupabase()
    .from("app_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() });

  if (error) return serverError("PUT /api/settings", error);
  return NextResponse.json({ ok: true });
}
