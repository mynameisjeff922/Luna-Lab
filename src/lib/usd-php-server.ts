import "server-only";
import { isPlausibleUsdPhp, type UsdPhpRates } from "@/lib/usd-php";
import { logError } from "@/lib/log";

const SIX_HOURS = 60 * 60 * 6;
const TIMEOUT_MS = 8000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Daily USD -> PHP reference rates (ECB, via Frankfurter) from `fromIso` to
 * today. Held in Next's data cache for six hours like /api/fx — the ECB
 * publishes once a day. Starts a week early so a first payment on a weekend
 * still has a business day before it. Null when the source is down or answers
 * with nothing plausible; the page then offers no peso view rather than a
 * made-up rate.
 */
export async function readUsdPhpRates(fromIso: string): Promise<UsdPhpRates | null> {
  if (!ISO_DATE.test(fromIso)) return null;
  const start = new Date(`${fromIso}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 7);
  const url = `https://api.frankfurter.dev/v1/${start.toISOString().slice(0, 10)}..?from=USD&to=PHP`;
  try {
    const res = await fetch(url, { next: { revalidate: SIX_HOURS }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`frankfurter -> ${res.status}`);
    const json = (await res.json()) as { rates?: Record<string, { PHP?: unknown }> };
    const byDate: Record<string, number> = {};
    for (const [date, value] of Object.entries(json.rates ?? {})) {
      if (ISO_DATE.test(date) && isPlausibleUsdPhp(value?.PHP)) byDate[date] = value.PHP;
    }
    const dates = Object.keys(byDate).sort();
    if (dates.length === 0) return null;
    const last = dates[dates.length - 1];
    return { byDate, latest: { date: last, rate: byDate[last] } };
  } catch (error) {
    logError("readUsdPhpRates", error);
    return null;
  }
}
