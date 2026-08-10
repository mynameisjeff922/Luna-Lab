/** Domain logic for the PITC Payroll tracker (invoice submission + payment tracking). */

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

export const PAYROLL_KEY = "pitc-payroll";

/** Where invoice PDFs are archived; used to build the link for new entries. */
export const INVOICE_LINK_BASE = "file:///C:/Users/Charlie%20Jeff/Desktop/ROMTech%20Files/Invoice/";

const LINK = INVOICE_LINK_BASE;

/**
 * Historical rate/hoursPerDay, per Charlie Jeff:
 * - Rate was $7.50/hr for every invoice except the last 2 (09, 10), which were $10/hr.
 * - Hours were 10/day for the first 5 invoices, then 8/day from invoice 06 on.
 *
 * NOTE: these fields are also editable directly in the PITC Payroll table (the
 * pencil icon in the Days Worked column) — this seed only matters for a fresh
 * install or after a reset. Your real, already-tracked invoices live in
 * localStorage and won't pick up a correction made here; fix those in the UI.
 */
export const SEED_ENTRIES: PayrollEntry[] = [
  { id: "seed-01", number: "01", invoiceDate: "2026-03-14", week: "Mar5-Mar14", link: `${LINK}Invoice_March05-14_CharlieJeffPlacido(paid).pdf`, amount: 750, rate: 7.5, hoursPerDay: 10, paid: true, datePaid: "2026-04-10" },
  { id: "seed-02", number: "02", invoiceDate: "2026-03-30", week: "Mar15-Mar30", link: `${LINK}Invoice_March16-30_CharlieJeffPlacido(paid).pdf`, amount: 825, rate: 7.5, hoursPerDay: 10, paid: true, datePaid: "2026-04-19" },
  { id: "seed-03", number: "03", invoiceDate: "2026-04-14", week: "Mar31-Apr14", link: `${LINK}Invoice_March31-April14_CharlieJeffPlacido(paid).pdf`, amount: 825, rate: 7.5, hoursPerDay: 10, paid: true, datePaid: "2026-05-20" },
  { id: "seed-04", number: "04", invoiceDate: "2026-04-29", week: "Apr15-Apr29", link: `${LINK}Invoice_April15-April29_CharlieJeffPlacido(paid).pdf`, amount: 720, rate: 7.5, hoursPerDay: 10, paid: true, datePaid: "2026-06-05" },
  { id: "seed-05", number: "05", invoiceDate: "2026-05-14", week: "Apr30-May14", link: `${LINK}Invoice_April30-May14_CharlieJeffPlacido(paid).pdf`, amount: 690, rate: 7.5, hoursPerDay: 10, paid: true, datePaid: "2026-06-26" },
  { id: "seed-06", number: "06", invoiceDate: "2026-05-30", week: "May15-May30", link: `${LINK}Invoice_May15-May30_CharlieJeffPlacido.pdf`, amount: 660, rate: 7.5, hoursPerDay: 8, paid: true, datePaid: "2026-07-08" },
  { id: "seed-07", number: "07", invoiceDate: "2026-06-14", week: "May31-Jun14", link: `${LINK}Invoice_May31-Jun14_CharlieJeffPlacido.pdf`, amount: 600, rate: 7.5, hoursPerDay: 8, paid: false, datePaid: null },
  { id: "seed-08", number: "08", invoiceDate: "2026-06-29", week: "Jun15-Jun29", link: `${LINK}Invoice_Jun15-Jun29_CharlieJeffPlacido.pdf`, amount: 660, rate: 7.5, hoursPerDay: 8, paid: false, datePaid: null },
  { id: "seed-09", number: "09", invoiceDate: "2026-07-14", week: "Jun30-Jul14", link: `${LINK}Invoice_Jun30-Jul14_CharlieJeffPlacido.pdf`, amount: 880, rate: 10, hoursPerDay: 8, paid: false, datePaid: null },
];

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

/** "Jun30-Jul14" — payroll week label from a billing period. */
export function weekLabel(start: Date, end: Date): string {
  const part = (d: Date) => `${d.toLocaleDateString("en-US", { month: "short" })}${d.getDate()}`;
  return `${part(start)}-${part(end)}`;
}

/** Checks the fields that predate `rate`/`hoursPerDay` — those two stay optional here. */
function isValidEntry(value: unknown): value is Omit<PayrollEntry, "rate" | "hoursPerDay"> {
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
function withRateDefaults(entry: Omit<PayrollEntry, "rate" | "hoursPerDay"> & Partial<PayrollEntry>): PayrollEntry {
  return {
    ...entry,
    rate: typeof entry.rate === "number" ? entry.rate : 0,
    hoursPerDay: typeof entry.hoursPerDay === "number" ? entry.hoursPerDay : 0,
  };
}

export function loadPayrollEntries(): PayrollEntry[] {
  try {
    const raw = window.localStorage.getItem(PAYROLL_KEY);
    if (!raw) return SEED_ENTRIES;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(isValidEntry).map(withRateDefaults);
    return SEED_ENTRIES;
  } catch {
    return SEED_ENTRIES;
  }
}

export function savePayrollEntries(entries: PayrollEntry[]): void {
  try {
    window.localStorage.setItem(PAYROLL_KEY, JSON.stringify(entries));
  } catch {
    // Storage full or unavailable — the tracker just won't persist.
  }
}

/**
 * Add an entry from the invoice generator. If an entry for the same payroll
 * week already exists (a regenerated invoice), it is updated instead of
 * duplicated. Returns the saved list.
 */
export function upsertPayrollEntry(entry: Omit<PayrollEntry, "id" | "paid" | "datePaid">): PayrollEntry[] {
  const entries = loadPayrollEntries();
  const existing = entries.find((e) => e.week === entry.week);
  let next: PayrollEntry[];
  if (existing) {
    next = entries.map((e) => (e.week === entry.week ? { ...e, ...entry } : e));
  } else {
    next = [...entries, { ...entry, id: crypto.randomUUID(), paid: false, datePaid: null }];
  }
  next.sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate));
  savePayrollEntries(next);
  return next;
}
