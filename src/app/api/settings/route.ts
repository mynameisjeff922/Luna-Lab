import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { isSettingKey } from "@/lib/settings-keys";

/**
 * Key/value settings. GET is public; PUT is gated by src/middleware.ts.
 * Keys are whitelisted so this can't become an arbitrary write endpoint.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await getSupabase().from("app_settings").select("key, value");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const settings: Record<string, unknown> = {};
  for (const row of data as { key: string; value: unknown }[]) settings[row.key] = row.value;
  return NextResponse.json({ settings });
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null);
  const key = typeof body?.key === "string" ? body.key : null;

  if (!key || !isSettingKey(key)) {
    return NextResponse.json({ error: "Unknown setting key." }, { status: 400 });
  }
  if (body?.value === undefined) {
    return NextResponse.json({ error: "Expected { key, value }." }, { status: 400 });
  }

  const { error } = await getSupabase()
    .from("app_settings")
    .upsert({ key, value: body.value, updated_at: new Date().toISOString() });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
