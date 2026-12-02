/**
 * Reading a job post's pay text ("$8-$10/hr", "25000PHP", "$1500 - $2000",
 * "USD $1,000 a month") into numbers, so the applications table can show an
 * hourly and a monthly rate side by side.
 *
 * Pure, no imports. Pay text is free-form and often vague, so everything here
 * may come back null, and a period the text doesn't state is guessed from the
 * size of the number (`guessed`) — the table marks those.
 */

export type PayPeriod = "hour" | "day" | "week" | "month" | "year";

export interface Pay {
  currency: string;
  min: number;
  max: number;
  period: PayPeriod;
  /** True when the text didn't say per hour/month/… and the size of the number decided. */
  guessed: boolean;
}

/** Weeks in a month, for turning hours a week into hours a month. */
const WEEKS_PER_MONTH = 52 / 12;
/** What a full-time post means when it doesn't give hours. */
export const DEFAULT_HOURS_PER_WEEK = 40;

/** The currency the text names, or null when it names none. */
function currencyOf(text: string): string | null {
  if (/₱|php|peso|(?:^|\s)p\s?\d/i.test(text)) return "₱";
  if (/\baud\b|a\$/i.test(text)) return "A$";
  if (/£|\bgbp\b/i.test(text)) return "£";
  if (/€|\beur\b/i.test(text)) return "€";
  if (/\$|\busd\b|dollar/i.test(text)) return "$";
  return null;
}

function periodOf(text: string): PayPeriod | null {
  const t = text.toLowerCase();
  if (/\b(per\s+)?(hr|hrs|hour|hourly)\b|\/\s*h\b|\bph\b/.test(t)) return "hour";
  if (/\b(day|daily)\b/.test(t)) return "day";
  if (/\b(week|weekly|wk)\b/.test(t)) return "week";
  if (/\b(year|yearly|annum|annual|annually|yr)\b|p\.a\./.test(t)) return "year";
  if (/\b(month|monthly|mo)\b|\/\s*m\b/.test(t)) return "month";
  return null;
}

export function parsePay(text: string | null | undefined): Pay | null {
  if (!text) return null;
  const numbers = [...text.matchAll(/(\d+,\d{1,2}(?![\d,])|\d[\d,]*(?:\.\d+)?)(?:\s*(k)(?![a-z]))?/gi)]
    .map((m) => {
      // "3,5" is a decimal comma; "1,500" is thousands.
      const raw = /^\d+,\d{1,2}$/.test(m[1]) ? m[1].replace(",", ".") : m[1].replace(/,/g, "");
      return Number(raw) * (m[2] ? 1000 : 1);
    })
    .filter((n) => Number.isFinite(n) && n > 0);
  if (!numbers.length) return null;

  const [a, b = a] = numbers;
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  // No currency named: a figure in the tens of thousands from a Philippine
  // job board is pesos; anything smaller is dollars.
  const currency = currencyOf(text) ?? (max >= 10_000 ? "₱" : "$");
  const stated = periodOf(text);
  if (stated) return { currency, min, max, period: stated, guessed: false };

  // No period in the text: OnlineJobs.ph's habit is a bare hourly figure
  // under 100 and a bare monthly one above it; a peso or dollar figure that
  // big is a year.
  const yearly = currency === "₱" ? max >= 600_000 : max >= 15_000;
  const period: PayPeriod = max < 100 ? "hour" : yearly ? "year" : "month";
  return { currency, min, max, period, guessed: true };
}

/** Hours a month at a given hours a week. */
const hoursPerMonth = (hoursPerWeek: number) => hoursPerWeek * WEEKS_PER_MONTH;

function toMonthly(n: number, period: PayPeriod, hoursPerWeek: number): number {
  switch (period) {
    case "hour":
      return n * hoursPerMonth(hoursPerWeek);
    case "day":
      return n * (hoursPerWeek / 8) * WEEKS_PER_MONTH;
    case "week":
      return n * WEEKS_PER_MONTH;
    case "month":
      return n;
    case "year":
      return n / 12;
  }
}

export interface Rates {
  currency: string;
  hourly: [number, number];
  monthly: [number, number];
  guessed: boolean;
}

/** Hourly and monthly rates for a pay at a given hours a week. */
export function ratesFor(pay: Pay, hoursPerWeek: number): Rates {
  const monthly: [number, number] = [toMonthly(pay.min, pay.period, hoursPerWeek), toMonthly(pay.max, pay.period, hoursPerWeek)];
  const hourly: [number, number] = [monthly[0] / hoursPerMonth(hoursPerWeek), monthly[1] / hoursPerMonth(hoursPerWeek)];
  return { currency: pay.currency, hourly, monthly, guessed: pay.guessed };
}

/** "$8–$10" or "$8", rounded to cents under 100 and to whole units above. */
export function formatRange(currency: string, [lo, hi]: [number, number]): string {
  // Cents only for small amounts that have them, and then on both ends alike.
  const cents = hi < 100 && (lo % 1 > 0.004 || hi % 1 > 0.004) ? 2 : 0;
  const one = (n: number) =>
    `${currency}${n.toLocaleString("en-US", { minimumFractionDigits: cents, maximumFractionDigits: cents })}`;
  return Math.abs(hi - lo) < 0.005 ? one(lo) : `${one(lo)}–${one(hi)}`;
}
