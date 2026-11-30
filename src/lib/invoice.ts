/** Domain logic and fixed content for the semi-monthly invoice generator. */

export interface BillingPeriod {
  start: Date;
  end: Date;
}

/**
 * Billing periods run twice a month:
 *  - 1st invoice of a month: last day of the previous month → the 14th.
 *  - 2nd invoice of a month: the 15th → last day of the month minus one.
 * (e.g. Jun 30 – Jul 14, then Jul 15 – Jul 30, then Jul 31 – Aug 14, …)
 */
export function getBillingPeriod(today: Date = new Date()): BillingPeriod {
  const year = today.getFullYear();
  const month = today.getMonth();
  const day = today.getDate();
  const lastDay = new Date(year, month + 1, 0).getDate();

  if (day < 15) {
    // First period of this month: last day of previous month → 14th.
    return { start: new Date(year, month, 0), end: new Date(year, month, 14) };
  }
  if (day < lastDay) {
    // Second period of this month: 15th → last day − 1.
    return { start: new Date(year, month, 15), end: new Date(year, month, lastDay - 1) };
  }
  // On the month's last day a new period starts: last day → 14th of next month.
  return { start: new Date(year, month, lastDay), end: new Date(year, month + 1, 14) };
}

/** Weekdays (Mon–Fri) in the period, inclusive of both ends. */
export function countWeekdays(start: Date, end: Date): number {
  let count = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const stop = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cursor <= stop) {
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) count++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export const HOURS_PER_WEEKDAY = 8;

export function defaultHours(period: BillingPeriod): number {
  return countWeekdays(period.start, period.end) * HOURS_PER_WEEKDAY;
}

/** "July 14, 2026" */
export function formatLongDate(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/** "June 30" — used inside the notes sentence. */
export function formatMonthDay(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

/** "$880.00" — invoices are billed in USD, unlike the PHP used elsewhere in the app. */
export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

/** "$10" or "$7.50" — the rate drops trailing zeros, matching past invoices. */
export function formatRate(value: number): string {
  return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

/** "$880" — the notes sentence writes the total without cents. */
export function formatUsdWhole(value: number): string {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)}`;
}

export function defaultDescription(period: BillingPeriod): string {
  return `Virtual Assistant Services for the period of ${formatLongDate(period.start)} to ${formatLongDate(period.end)}`;
}

export function defaultNotes(period: BillingPeriod, hours: number, rate: number): string {
  return (
    `Total number of hours worked from ${formatMonthDay(period.start)} to ${formatMonthDay(period.end)} ` +
    `is ${hours} hours at ${formatRate(rate)}/hour, which comes to ${formatUsdWhole(hours * rate)}, ` +
    `including weekday and weekend overtime for specialized tasks and training sessions.`
  );
}

/** "Invoice_Jun30-Jul14_CharlieJeffPlacido.pdf" */
export function invoiceFileName(period: BillingPeriod): string {
  const abbr = (d: Date) =>
    `${d.toLocaleDateString("en-US", { month: "short" })}${d.getDate()}`;
  return `Invoice_${abbr(period.start)}-${abbr(period.end)}_CharlieJeffPlacido.pdf`;
}

/**
 * Placeholders only. The real From and payment details are saved in the
 * `invoice-settings` setting (Supabase), which the generator loads over these.
 */
export const DEFAULT_FROM = `Your Name
City, Province
Country
you@example.com`;

export const DEFAULT_TO = `The Tech Academy
310 SW 4th Ave Suite 200
Portland, Oregon 97204`;

export const DEFAULT_PAYMENT_TERMS = "Please make payment within 30 days of invoice date.";
export const DEFAULT_PAYMENT_METHOD = "Payoneer (you@example.com)";
export const THANK_YOU = "Thank you for your business!";
export const DISCLAIMER =
  "Foreign contractor is a non-U.S. person and performed all services outside the " +
  "United States during the service period shown above.";

export const DEFAULT_RATE = 0;

/** Settings key — now an app_settings row in Supabase, cached in localStorage. */
export const INVOICE_SETTINGS_KEY = "invoice-settings";

export interface InvoiceSettings {
  rate: number;
  from: string;
  to: string;
  paymentTerms: string;
  paymentMethod: string;
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  rate: DEFAULT_RATE,
  from: DEFAULT_FROM,
  to: DEFAULT_TO,
  paymentTerms: DEFAULT_PAYMENT_TERMS,
  paymentMethod: DEFAULT_PAYMENT_METHOD,
};

/**
 * Accepts a partially-shaped stored value and fills the gaps from defaults, so
 * a row written before a field existed still loads. Used as the validator for
 * the synced setting, hence the type predicate.
 */
export function isInvoiceSettings(value: unknown): value is InvoiceSettings {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<InvoiceSettings>;
  return typeof v.rate === "number" || typeof v.from === "string" || typeof v.to === "string";
}

/** Normalizes a loosely-valid stored value into a complete settings object. */
export function withInvoiceDefaults(value: InvoiceSettings): InvoiceSettings {
  return {
    rate: typeof value.rate === "number" && value.rate > 0 ? value.rate : DEFAULT_INVOICE_SETTINGS.rate,
    from: typeof value.from === "string" ? value.from : DEFAULT_INVOICE_SETTINGS.from,
    to: typeof value.to === "string" ? value.to : DEFAULT_INVOICE_SETTINGS.to,
    paymentTerms:
      typeof value.paymentTerms === "string" ? value.paymentTerms : DEFAULT_INVOICE_SETTINGS.paymentTerms,
    paymentMethod:
      typeof value.paymentMethod === "string" ? value.paymentMethod : DEFAULT_INVOICE_SETTINGS.paymentMethod,
  };
}

/** Settings key for the invoice form as last written — see InvoiceDraft. */
export const INVOICE_DRAFT_KEY = "invoice-draft";

/**
 * The invoice form exactly as it was last written, saved as you type so the
 * next visit (on any device) starts from it rather than from blank defaults.
 *
 * Dates are yyyy-mm-dd input values. `description` and `notes` are null while
 * they still follow the auto text, so a restored draft keeps tracking the
 * period and hours instead of freezing a stale sentence.
 */
export interface InvoiceDraft {
  invoiceNumber: string;
  invoiceDate: string;
  periodStart: string;
  periodEnd: string;
  rate: number;
  hours: number;
  description: string | null;
  notes: string | null;
  /** The invoice number that was last downloaded, if any. */
  downloadedNumber: string | null;
}

export function isInvoiceDraft(value: unknown): value is InvoiceDraft {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<InvoiceDraft>;
  return (
    typeof v.invoiceNumber === "string" &&
    typeof v.invoiceDate === "string" &&
    typeof v.periodStart === "string" &&
    typeof v.periodEnd === "string" &&
    typeof v.rate === "number" &&
    typeof v.hours === "number" &&
    (v.description === null || typeof v.description === "string") &&
    (v.notes === null || typeof v.notes === "string") &&
    (v.downloadedNumber === null || typeof v.downloadedNumber === "string")
  );
}

/**
 * The number after `previous`, keeping any prefix and zero-padding:
 * "10" → "11", "INV-009" → "INV-010". Anything not ending in digits is
 * returned unchanged, since there's no safe way to guess what comes next.
 */
export function nextInvoiceNumber(previous: string): string {
  const match = previous.match(/^(.*?)(\d+)$/);
  if (!match) return previous;
  const [, prefix, digits] = match;
  return prefix + String(Number(digits) + 1).padStart(digits.length, "0");
}
