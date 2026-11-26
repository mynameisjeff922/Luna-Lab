/**
 * Payments received, grouped for the Payroll page's chart — by each date paid,
 * or by month. Plain data, no React, shared by both tabs (PITC in USD from
 * the payroll entries, Twin Home Buyer in PHP from the transactions).
 */
import type { Transaction } from "@/lib/types";
import { parseIsoDate, toIsoDate } from "@/lib/payroll";

/** One payment received. */
export interface Payment {
  /** yyyy-mm-dd, the day the money arrived. */
  date: string;
  amount: number;
  description?: string;
  /** Set only where pay splits into salary and commission (Twin Home Buyer). */
  kind?: PayKind;
}

export type PayKind = "salary" | "commission";

export type PayInterval = "date" | "month";

export interface PayPoint {
  key: string;
  label: string;
  amount: number;
  /** The two parts of `amount`; a payment with no kind counts as salary. */
  salary: number;
  commission: number;
  /** How many payments make up this point. */
  count: number;
}

/**
 * Twin Home Buyer pay lives in the transactions as Income rows described
 * "Twinhomebuyer", "THB", "THB Salary" or "THB Commission".
 */
const TWIN_HOME_BUYER = /twin\s*home\s*buyer|\bthb\b/i;

/**
 * Below this, an unlabelled Twin Home Buyer payment is taken as commission.
 * Rows before Apr 2025 just say "Twinhomebuyer"; the commission arrived as a
 * separate ~₱2,700 payment beside the salary. The user chose this rule
 * (2026-11), knowing it also counts the ₱4,783 first payment (Nov 2023).
 */
export const COMMISSION_BELOW = 5000;

/** "THB Commission" / "THB Salary" say so; anything unlabelled goes by size. */
export function payKind(description: string, amount: number): PayKind {
  if (/commission/i.test(description)) return "commission";
  if (/salary/i.test(description)) return "salary";
  return amount < COMMISSION_BELOW ? "commission" : "salary";
}

export function twinHomeBuyerPayments(transactions: Transaction[]): Payment[] {
  return transactions
    .filter((t) => t.type === "Income" && TWIN_HOME_BUYER.test(t.description))
    .flatMap((t) => {
      const day = t.paidDate ?? t.date;
      return day
        ? [{ date: toIsoDate(day), amount: t.amount, description: t.description, kind: payKind(t.description, t.amount) }]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Payments summed per date paid (several on one day become one bar), or per
 * month with the months between filled with zero so a gap reads as a gap.
 */
export function groupPayments(payments: Payment[], interval: PayInterval): PayPoint[] {
  const sums = new Map<string, PayPoint>();
  for (const p of payments) {
    const key = interval === "date" ? p.date : p.date.slice(0, 7);
    const point = sums.get(key) ?? { key, label: "", amount: 0, salary: 0, commission: 0, count: 0 };
    point.amount += p.amount;
    if (p.kind === "commission") point.commission += p.amount;
    else point.salary += p.amount;
    point.count += 1;
    sums.set(key, point);
  }
  const keys = [...sums.keys()].sort();
  if (keys.length === 0) return [];

  if (interval === "date") {
    return keys.map((key) => {
      const point = sums.get(key) as PayPoint;
      return {
        ...point,
        label: parseIsoDate(key).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" }),
      };
    });
  }

  const out: PayPoint[] = [];
  const [y0, m0] = keys[0].split("-").map(Number);
  const [y1, m1] = keys[keys.length - 1].split("-").map(Number);
  for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? ((m = 1), y++) : m++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const label = new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    out.push({ ...(sums.get(key) ?? { key, amount: 0, salary: 0, commission: 0, count: 0 }), label });
  }
  return out;
}
