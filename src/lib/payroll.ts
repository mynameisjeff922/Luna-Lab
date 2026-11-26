/** Domain logic for the Payroll tracker's PITC tab (invoice submission + payment tracking). */

export interface PayrollEntry {
  id: string;
  /** Invoice number, e.g. "01". */
  number: string;
  /** yyyy-mm-dd */
  invoiceDate: string;
  /** e.g. "Jun30-Jul14" */
  week: string;
  /** File link to the invoice PDF. */
  link: string;
  /** USD */
  amount: number;
  /** USD per hour billed for this invoice. Not shown directly — feeds `daysWorked`. */
  rate: number;
  /** Hours billed per working day for this invoice. Not shown directly — feeds `daysWorked`. */
  hoursPerDay: number;
  paid: boolean;
  /** yyyy-mm-dd, set when paid. */
  datePaid: string | null;
}

/** localStorage key used before Supabase — kept only for the one-time import. */
export const LEGACY_PAYROLL_KEY = "pitc-payroll";

/** Where invoice PDFs are archived; used to build the link for new entries. */
export const INVOICE_LINK_BASE = "file:///C:/Users/Charlie%20Jeff/Desktop/ROMTech%20Files/Invoice/";

/** Parse yyyy-mm-dd as a local date (avoids UTC off-by-one). */
export function parseIsoDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Days worked for an invoice, derived (never stored) from amount ÷ rate ÷
 * hours-per-day. Null when rate/hoursPerDay are unknown (e.g. an entry saved
 * before this field existed) rather than dividing by zero.
 */
export function daysWorked(entry: PayrollEntry): number | null {
  if (!entry.rate || !entry.hoursPerDay) return null;
  return entry.amount / entry.rate / entry.hoursPerDay;
}

/** "9.6" — days worked, trimmed to at most 2 decimal places. */
export function formatDays(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

/** Whole days between invoice date and payment date. */
export function daysToPay(entry: PayrollEntry): number | null {
  if (!entry.datePaid) return null;
  const ms = parseIsoDate(entry.datePaid).getTime() - parseIsoDate(entry.invoiceDate).getTime();
  return Math.round(ms / 86_400_000);
}

/**
 * Whole days an invoice has been waiting, as of `today` — the running count
 * shown for unpaid invoices in place of Days to pay. Never negative, so an
 * invoice dated ahead of today reads 0.
 */
export function daysSinceInvoice(entry: PayrollEntry, today: Date): number {
  const ms = today.getTime() - parseIsoDate(entry.invoiceDate).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

/**
 * Expected days until payment: rolling average of the 4 most recently paid
 * invoices, always excluding the first two ever paid (their turnaround was
 * from a different payment rhythm). Null until at least one eligible payment.
 */
export function averageDaysToPay(entries: PayrollEntry[]): number | null {
  const paidDays = entries
    .filter((e) => e.paid && e.datePaid)
    .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate))
    .map((e) => daysToPay(e) as number)
    .slice(2) // drop the two oldest paid invoices
    .slice(-4); // rolling window: 4 most recent
  if (paidDays.length === 0) return null;
  return paidDays.reduce((sum, d) => sum + d, 0) / paidDays.length;
}

/** Projected payment date for an unpaid entry, or null when no average exists yet. */
export function estimatedPayDate(entry: PayrollEntry, avgDays: number | null): Date | null {
  if (entry.paid || avgDays === null) return null;
  const date = parseIsoDate(entry.invoiceDate);
  date.setDate(date.getDate() + Math.round(avgDays));
  return date;
}

/** An invoice counts as past due once this many days have passed since its invoice date. */
export const PAST_DUE_DAYS = 30;

export interface UnpaidInvoice {
  id: string;
  number: string;
  /** yyyy-mm-dd */
  invoiceDate: string;
  /** USD */
  amount: number;
  /** Whole days since the invoice date, as of the day asked about. */
  daysOut: number;
  pastDue: boolean;
}

/**
 * Invoices still unpaid at the end of `asOf`'s day: issued on or before it,
 * and either unpaid or paid after it — so a past month in the time-lapse
 * shows the invoices that were outstanding then. Past due = more than
 * PAST_DUE_DAYS since the invoice date. Oldest first.
 */
export function unpaidInvoicesAsOf(entries: PayrollEntry[], asOf: Date): UnpaidInvoice[] {
  const day = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  return entries
    .filter((e) => {
      const issued = parseIsoDate(e.invoiceDate);
      if (issued > day) return false;
      if (!e.paid) return true;
      // Paid with no date recorded: treat it as paid all along.
      return e.datePaid !== null && parseIsoDate(e.datePaid) > day;
    })
    .map((e) => {
      const daysOut = Math.floor((day.getTime() - parseIsoDate(e.invoiceDate).getTime()) / 86_400_000);
      return { id: e.id, number: e.number, invoiceDate: e.invoiceDate, amount: e.amount, daysOut, pastDue: daysOut > PAST_DUE_DAYS };
    })
    .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
}

/** "Jun30-Jul14" — payroll week label from a billing period. */
export function weekLabel(start: Date, end: Date): string {
  const part = (d: Date) => `${d.toLocaleDateString("en-US", { month: "short" })}${d.getDate()}`;
  return `${part(start)}-${part(end)}`;
}

/** Checks the fields that predate `rate`/`hoursPerDay` — those two stay optional here. */
export function isValidEntry(value: unknown): value is Omit<PayrollEntry, "rate" | "hoursPerDay"> {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.number === "string" &&
    typeof v.invoiceDate === "string" &&
    typeof v.week === "string" &&
    typeof v.link === "string" &&
    typeof v.amount === "number" &&
    typeof v.paid === "boolean" &&
    (v.datePaid === null || typeof v.datePaid === "string")
  );
}

/**
 * Older saved entries (from before `rate`/`hoursPerDay` existed) default both to
 * 0 rather than getting dropped — `daysWorked` treats 0 as "unknown" and renders
 * "—" instead of a bogus number.
 */
export function withRateDefaults(
  entry: Omit<PayrollEntry, "rate" | "hoursPerDay"> & Partial<PayrollEntry>,
): PayrollEntry {
  return {
    ...entry,
    rate: typeof entry.rate === "number" ? entry.rate : 0,
    hoursPerDay: typeof entry.hoursPerDay === "number" ? entry.hoursPerDay : 0,
  };
}

/** Shape as it comes back from Postgres. */
export interface PayrollRow {
  id: string;
  number: string;
  invoice_date: string;
  week: string;
  link: string;
  amount: string | number;
  rate: string | number;
  hours_per_day: string | number;
  paid: boolean;
  date_paid: string | null;
}

export function rowToEntry(row: PayrollRow): PayrollEntry {
  return {
    id: row.id,
    number: row.number,
    // Postgres `date` returns "yyyy-mm-dd" — kept as a string so the UI parses
    // it as a LOCAL date rather than going through UTC.
    invoiceDate: row.invoice_date,
    week: row.week,
    link: row.link ?? "",
    // numeric arrives as a string from PostgREST; coerce so the maths works.
    amount: Number(row.amount),
    rate: Number(row.rate),
    hoursPerDay: Number(row.hours_per_day),
    paid: row.paid,
    datePaid: row.date_paid,
  };
}

export function entryToRow(entry: PayrollEntry): PayrollRow {
  return {
    id: entry.id,
    number: entry.number,
    invoice_date: entry.invoiceDate,
    week: entry.week,
    link: entry.link,
    amount: entry.amount,
    rate: entry.rate,
    hours_per_day: entry.hoursPerDay,
    paid: entry.paid,
    date_paid: entry.datePaid,
  };
}

/**
 * Payroll rows still in this browser's localStorage from before the Supabase
 * move. Read only for the one-time import — the tracker itself no longer
 * writes here, and there is deliberately NO seed fallback: an empty database
 * must render an empty table, never fabricated invoices.
 */
export function readLegacyEntries(): PayrollEntry[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_PAYROLL_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry).map(withRateDefaults);
  } catch {
    return [];
  }
}
