/**
 * Dollar -> peso for the Payroll page's PITC tab. Plain data, no "use client"
 * and no server-only imports: the server reads the rates, the tracker converts.
 *
 * Pay is converted at the ECB rate on the day it was paid LESS ₱2 a dollar,
 * which is roughly what actually reaches the account after the transfer
 * spread: $1,000 paid on a ₱62 day counts as ₱60,000.
 */

export type Currency = "usd" | "php";

/** Pesos per dollar knocked off the market rate. */
export const PESO_MARGIN = 2;

export interface UsdPhpRates {
  /** yyyy-mm-dd -> pesos per dollar, business days only (ECB). */
  byDate: Record<string, number>;
  /** The newest rate, used for invoices not paid yet. */
  latest: { date: string; rate: number };
}

/**
 * The market rate on `iso`, or on the nearest business day before it (the ECB
 * publishes nothing on weekends and holidays). Before the first rate held,
 * the first one. Null only when there are no rates at all.
 */
export function marketRateOn(rates: UsdPhpRates, iso: string): { date: string; rate: number } | null {
  const dates = Object.keys(rates.byDate).sort();
  if (dates.length === 0) return null;
  let found = dates[0];
  for (const d of dates) {
    if (d > iso) break;
    found = d;
  }
  return { date: found, rate: rates.byDate[found] };
}

/** The rate actually used: market rate on that day minus PESO_MARGIN. */
export function payRateOn(rates: UsdPhpRates, iso: string): number | null {
  const market = marketRateOn(rates, iso);
  return market ? market.rate - PESO_MARGIN : null;
}

/** USD/PHP has sat between ~40 and ~70 for decades; this only rejects a broken payload. */
export function isPlausibleUsdPhp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 30 && value < 100;
}
