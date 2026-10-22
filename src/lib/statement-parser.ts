/**
 * Bank/credit-card statement parsing — turns the text of a PDF statement into
 * transaction lines: when the purchase happened, what it was, how much.
 *
 * Deliberately only those three. Type, account, category and paid date are
 * yours to fill in on the review grid; guessing them would mean checking
 * every guess anyway.
 *
 * Pure and dependency-free (no `@/` imports, no pdf.js) so it can be tested
 * on its own. `statement-pdf.ts` does the PDF reading, in the browser — the
 * statement never leaves your device.
 *
 * Built against RCBC Bankard statements, whose rows read
 *   SALE DATE  POST DATE  DESCRIPTION  AMOUNT
 *   09/22/26   09/24/26   BIC CAMERA TOUKIYOUTO JP  27,825.40
 *              JPY 66,960.00                       ← foreign amount, own line
 *   10/15/26   10/15/26   CASH PAYMENT  16,399.44-  ← trailing minus = credit
 *   10/20/26   10/20/26   UNLI 0% BIC CAMERA 01/03  9,275.13  ← installment 1 of 3
 * but written for the general shape — one or two leading dates, a
 * description, an amount at the end — so other statements laid out as a
 * dated table have a chance of reading too.
 */

/** A piece of text on a page, as pdf.js reports it: its string and where it starts. */
export interface PositionedText {
  str: string;
  x: number;
  y: number;
}

export interface StatementLine {
  /** The first date on the line — the sale/transaction date — as "yyyy-mm-dd". */
  date: string;
  /** The merchant text, as printed (spacing collapsed, installment marker removed). */
  description: string;
  /** Always positive; `credit` says which way it went. */
  amount: number;
  /** A payment, refund or reversal — printed with a minus or "CR". */
  credit: boolean;
  /** Amount in the original currency when the card was charged abroad, e.g. "JPY 66,960.00". */
  foreign: string | null;
  /** "01/03" when the line is one installment of a converted purchase ("00/03" is the conversion reversing the original). */
  installment: string | null;
  /**
   * Why this line probably isn't an expense — a card payment, a refund, an
   * installment conversion's reversal, or the original charge a conversion
   * reversed (its monthly installments are the expense). Null for an
   * ordinary charge. Only a flag: the grid shows it, you decide.
   */
  notExpense: string | null;
  /** The whole line as printed, for checking a row against the statement. */
  raw: string;
}

export interface ParsedStatement {
  lines: StatementLine[];
  /** "yyyy-mm-dd", when the statement prints one. */
  statementDate: string | null;
  /** "yyyy-mm-dd" — the payment due date, the day the whole bill is normally paid. */
  dueDate: string | null;
}

/** Lines whose baselines are this close (in PDF points) are one printed row. */
const SAME_LINE = 2.5;

/** Group a page's text into printed lines, top to bottom, each joined left to right. */
export function toLines(items: PositionedText[]): string[] {
  const sorted = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { y: number; parts: PositionedText[] }[] = [];
  for (const item of sorted) {
    const line = lines.find((l) => Math.abs(l.y - item.y) <= SAME_LINE);
    if (line) line.parts.push(item);
    else lines.push({ y: item.y, parts: [item] });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map((l) =>
      l.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.str.trim())
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    );
}

const DATE = String.raw`(\d{1,2})/(\d{1,2})(?:/(\d{2}|\d{4}))?`;
const AMOUNT = String.raw`(-)?(?:PHP|₱)?\s?(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s?(-|CR)?`;
const TRANSACTION = new RegExp(String.raw`^${DATE}(?:\s+${DATE})?\s+(.+?)\s+${AMOUNT}$`, "i");
const FOREIGN = /^([A-Z]{3})\s+(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})$/;
const INSTALLMENT = /\s*(\d{2}\/\d{2})$/;

/**
 * The year for a date printed without one. Statements cover about a month,
 * so a month later than the statement's own belongs to the year before
 * (a December purchase on a January statement).
 */
function inferYear(month: number, statementDate: Date | null): number {
  const ref = statementDate ?? new Date();
  return month > ref.getMonth() + 1 ? ref.getFullYear() - 1 : ref.getFullYear();
}

function isoDate(m: string, d: string, y: string | undefined, statementDate: Date | null): string | null {
  const month = Number(m);
  const day = Number(d);
  const year = y === undefined ? inferYear(month, statementDate) : y.length === 2 ? 2000 + Number(y) : Number(y);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

const WORD_DATE = /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi;

/** Every "SEP 20 2026"-style date on line `start` and the `span` lines below it. */
function wordDatesNear(lines: string[], start: number, span: number): Date[] {
  return lines
    .slice(start, start + span + 1)
    .flatMap((line) =>
      Array.from(line.matchAll(WORD_DATE), (m) => new Date(Number(m[3]), MONTHS.indexOf(m[1].toUpperCase()), Number(m[2]))),
    );
}

/** "STATEMENT DATE … SEP 20 2026" — places dates printed without a year. */
export function findStatementDate(lines: string[]): Date | null {
  const i = lines.findIndex((l) => /STATEMENT DATE/i.test(l));
  return i === -1 ? null : (wordDatesNear(lines, i, 2)[0] ?? null);
}

/**
 * "PAYMENT DUE DATE … OCT 15 2026". RCBC prints it beside the statement date,
 * under one header naming both, so it's the first date after the statement's.
 */
export function findDueDate(lines: string[], statementDate: Date | null): Date | null {
  const i = lines.findIndex((l) => /PAYMENT DUE DATE/i.test(l));
  if (i === -1) return null;
  const dates = wordDatesNear(lines, i, 3);
  return (statementDate ? dates.find((d) => d > statementDate) : dates[0]) ?? null;
}

const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const cents = (amount: number) => Math.round(amount * 100);

/**
 * Flag the lines that probably aren't expenses. A converted purchase shows up
 * three ways: the original charge, an "00/03" credit reversing it, then a
 * "01/03" installment each month. The installments are the spending, so the
 * original charge is flagged too — matched to its reversal by amount.
 */
function flagNotExpenses(lines: StatementLine[]): void {
  for (const line of lines) {
    if (!line.credit) continue;
    if (line.installment?.startsWith("00/")) {
      line.notExpense = "Installment conversion — reverses the original charge";
      const original = lines.find(
        (l) => !l.credit && !l.installment && l.notExpense === null && cents(l.amount) === cents(line.amount),
      );
      if (original) original.notExpense = "Converted to installments — the monthly installments are the expense";
    } else if (/PAYMENT/i.test(line.description)) {
      line.notExpense = "Card payment";
    } else if (/REFUND|REVERSAL/i.test(line.description)) {
      line.notExpense = "Refund";
    } else {
      line.notExpense = "Credit";
    }
  }
}

/** Every transaction line on every page, in statement order, plus the statement's own dates. */
export function parseStatement(pages: PositionedText[][]): ParsedStatement {
  const pageLines = pages.map(toLines);
  const statementDate = findStatementDate(pageLines.flat());
  const dueDate = findDueDate(pageLines.flat(), statementDate);
  const out: StatementLine[] = [];

  for (const lines of pageLines) {
    for (const text of lines) {
      const foreign = text.match(FOREIGN);
      if (foreign && out.length > 0 && out[out.length - 1].foreign === null) {
        // A currency line belongs to the transaction printed just above it.
        out[out.length - 1].foreign = `${foreign[1]} ${foreign[2]}`;
        continue;
      }

      const m = text.match(TRANSACTION);
      if (!m) continue;
      const [, m1, d1, y1, , , , rest, minus, amountText, suffix] = m;
      const date = isoDate(m1, d1, y1, statementDate);
      if (!date) continue;

      let description = rest.trim();
      let installment: string | null = null;
      const inst = description.match(INSTALLMENT);
      if (inst && /\b(0%|INSTAL|UNLI)/i.test(description)) {
        installment = inst[1];
        description = description.slice(0, inst.index).trim();
      }

      const amount = Number(amountText.replace(/,/g, ""));
      if (!(amount > 0)) continue;

      out.push({
        date,
        description,
        amount,
        credit: Boolean(minus || suffix),
        foreign: null,
        installment,
        notExpense: null,
        raw: text,
      });
    }
  }
  flagNotExpenses(out);
  return {
    lines: out,
    statementDate: statementDate ? toIso(statementDate) : null,
    dueDate: dueDate ? toIso(dueDate) : null,
  };
}
