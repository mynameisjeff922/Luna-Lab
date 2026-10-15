/** Domain logic for the Land Payment tracker. */

export interface ScheduledPayment {
  id: string;
  date: Date;
  description: string;
  amount: number;
}

export interface OtherExpense {
  id: string;
  /** yyyy-mm-dd */
  date: string;
  description: string;
  amount: number;
}

/** Fixed schedule: ₱300k downpayment + 16 monthly installments of ₱50k (₱1.1M total). */
export const SCHEDULE: ScheduledPayment[] = [
  { id: "down", date: new Date(2025, 3, 28), description: "Downpayment", amount: 300_000 },
  ...Array.from({ length: 16 }, (_, i) => {
    const date = new Date(2025, 4 + i, 25);
    return {
      id: `inst-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      date,
      description: "Installment",
      amount: 50_000,
    };
  }),
];

export const PAYABLE_TOTAL = SCHEDULE.reduce((sum, p) => sum + p.amount, 0);

/**
 * Display default before anything is saved: everything paid except the last
 * two installments. Not written to the DB on load — the first toggle persists
 * the whole map, so an untouched board never fabricates rows.
 */
export const DEFAULT_PAID: Record<string, boolean> = Object.fromEntries(
  SCHEDULE.slice(0, -2).map((p) => [p.id, true]),
);

export interface LandProgress {
  /** Scheduled payments marked paid (and, with `asOf`, due on or before it). */
  paidCount: number;
  paidAmount: number;
  total: number;
  payable: number;
  /** The first unpaid payment's date, or null once everything is paid. */
  nextDue: Date | null;
}

/**
 * Progress through the schedule. With `asOf`, only payments dated on or
 * before it count — the time-lapse's view of a past month — while nextDue
 * still means the earliest payment not yet counted.
 */
export function getLandProgress(paid: Record<string, boolean>, asOf?: Date): LandProgress {
  const counted = SCHEDULE.filter((p) => paid[p.id] && (!asOf || p.date <= asOf));
  const countedIds = new Set(counted.map((p) => p.id));
  return {
    paidCount: counted.length,
    paidAmount: counted.reduce((sum, p) => sum + p.amount, 0),
    total: SCHEDULE.length,
    payable: PAYABLE_TOTAL,
    nextDue: SCHEDULE.find((p) => !countedIds.has(p.id))?.date ?? null,
  };
}

export const SEED_EXPENSES: OtherExpense[] = [
  { id: "seed-notary", date: "2025-06-25", description: "Notary Fee", amount: 2050 },
];

/** localStorage keys used before Supabase — kept only for the one-time import. */
export const LEGACY_PAID_KEY = "land-paid";
export const LEGACY_EXPENSES_KEY = "land-expenses";

export function isValidExpense(value: unknown): value is OtherExpense {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.date === "string" &&
    typeof v.description === "string" &&
    typeof v.amount === "number"
  );
}

export function isValidPaidMap(value: unknown): value is Record<string, boolean> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.values(value as Record<string, unknown>).every((v) => typeof v === "boolean");
}
