import { NextResponse } from "next/server";
import { syncTransactionsFromSheet } from "@/lib/transactions-sync";

/**
 * Manual "Sync from Sheet": re-reads the Google Sheet and replaces the
 * transactions table with what it finds. The logic, and why it is a full
 * replace, lives in src/lib/transactions-sync.ts.
 *
 * Gated by src/middleware.ts (shared-password session).
 */

export const dynamic = "force-dynamic";

export async function POST() {
  const result = await syncTransactionsFromSheet("POST /api/transactions/sync");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const { before, after, added } = result;
  return NextResponse.json({ ok: true, before, after, added });
}
