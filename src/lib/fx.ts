/**
 * Yen <-> peso conversion for the itinerary's converter.
 *
 * Deliberately has no "use client" and no server-only imports: both the
 * /api/fx route and the converter component use it, and a "use client" module
 * cannot be imported by a route handler — a boundary TypeScript does not check.
 */

export interface FxRate {
  /** Pesos per one yen. */
  phpPerJpy: number;
  /** yyyy-mm-dd the source says the rate is for. */
  asOf: string;
  /** Where it came from, shown in the converter's footnote. */
  source: string;
  /** True only for FALLBACK_RATE: no live source answered. */
  fallback: boolean;
}

/**
 * Used only when no live source answers and this device has never saved one.
 * Two independent sources agreed on 2026-09-10 — exchangerate-api 0.4071, ECB
 * via Frankfurter 0.4059. Stale by definition, so the UI labels it as such.
 */
export const FALLBACK_RATE: FxRate = {
  phpPerJpy: 0.407,
  asOf: "2026-09-10",
  source: "built-in",
  fallback: true,
};

/**
 * Whether a number could plausibly be pesos-per-yen. JPY/PHP has sat between
 * roughly 0.3 and 0.6 for decades; this band is far wider than any real move,
 * so it only rejects a broken payload — including the classic mistake of
 * reading the rate the wrong way round, which comes out near 2.5.
 */
export function isPlausibleRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0.1 && value < 2;
}

/**
 * An amount as typed: "12,500", "12500.5", "¥ 3,000". Commas are thousands
 * separators. Blank or junk is null, never 0 — an empty field should leave the
 * other side empty rather than showing "0".
 */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[,\s¥₱]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Japan's standard consumption tax. Food and non-alcoholic drinks are 8%. */
export const JAPAN_CONSUMPTION_TAX = 0.1;

/**
 * What a tax-inclusive (税込) price comes to once a tax-free shop removes the
 * consumption tax. The tax was ADDED to the base price, so it is taken back
 * off by dividing: ¥11,000 is ¥10,000 + 10% tax, and tax-free is ¥10,000 —
 * not ¥9,900, which is what knocking a flat 10% off the tag would give.
 */
export function taxFreePrice(taxIncluded: number, rate: number = JAPAN_CONSUMPTION_TAX): number {
  return taxIncluded / (1 + rate);
}

const yenPlain = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const pesoPlain = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12500 -> "12,500". Yen has no minor unit, so it rounds to whole yen. */
export const formatYenPlain = (n: number) => yenPlain.format(n);

/** 5087.5 -> "5,087.50". */
export const formatPesoPlain = (n: number) => pesoPlain.format(n);
