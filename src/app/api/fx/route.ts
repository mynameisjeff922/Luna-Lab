import { NextResponse } from "next/server";
import { FALLBACK_RATE, isPlausibleRate, type FxRate } from "@/lib/fx";

/**
 * Today's yen -> peso rate, for the itinerary's converter. GET only, so it is
 * open like every other read (src/middleware.ts).
 *
 * Fetched here rather than from the phone, so the browser only ever talks to
 * this app. Each upstream response is held in Next's data cache for six hours:
 * both sources publish once a day, so asking more often only spends their free
 * quota. A source that errors, times out or returns an implausible number is
 * skipped rather than trusted; if neither answers, the built-in rate goes back
 * with `fallback: true` so the converter can say so instead of passing a stale
 * number off as today's.
 */

const SIX_HOURS = 60 * 60 * 6;
const TIMEOUT_MS = 5000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    next: { revalidate: SIX_HOURS },
    // A hung upstream must not hang the converter: give up and try the next.
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

/** exchangerate-api.com's keyless endpoint. Updates once a day. */
async function fromExchangeRateApi(): Promise<FxRate | null> {
  const j = (await getJson("https://open.er-api.com/v6/latest/JPY")) as {
    result?: unknown;
    rates?: { PHP?: unknown };
    time_last_update_unix?: unknown;
  };
  const rate = j.rates?.PHP;
  if (j.result !== "success" || !isPlausibleRate(rate)) return null;
  if (typeof j.time_last_update_unix !== "number") return null;

  // The source reports a UTC instant, so its UTC calendar day is the honest
  // "as of" — the one place toISOString is the right tool rather than a trap.
  const asOf = new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10);
  return { phpPerJpy: rate, asOf, source: "exchangerate-api.com", fallback: false };
}

/** The European Central Bank's reference rate, via Frankfurter. Business days only. */
async function fromFrankfurter(): Promise<FxRate | null> {
  const j = (await getJson("https://api.frankfurter.dev/v1/latest?base=JPY&symbols=PHP")) as {
    date?: unknown;
    rates?: { PHP?: unknown };
  };
  const rate = j.rates?.PHP;
  if (!isPlausibleRate(rate) || typeof j.date !== "string" || !ISO_DATE.test(j.date)) return null;
  return { phpPerJpy: rate, asOf: j.date, source: "ECB via frankfurter.dev", fallback: false };
}

export async function GET() {
  for (const source of [fromExchangeRateApi, fromFrankfurter]) {
    try {
      const rate = await source();
      if (rate) return NextResponse.json(rate);
    } catch {
      // Down, slow or malformed — fall through to the next source.
    }
  }
  return NextResponse.json(FALLBACK_RATE);
}
