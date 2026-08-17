"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Download, RotateCcw, X } from "lucide-react";
import {
  DISCLAIMER,
  THANK_YOU,
  countWeekdays,
  defaultDescription,
  defaultHours,
  defaultNotes,
  formatLongDate,
  formatUsd,
  getBillingPeriod,
  invoiceFileName,
  DEFAULT_INVOICE_SETTINGS,
  isInvoiceSettings,
  withInvoiceDefaults,
  type BillingPeriod,
  type InvoiceSettings,
} from "@/lib/invoice";
import { INVOICE_LINK_BASE, weekLabel } from "@/lib/payroll";
import { useSyncedSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";

/** yyyy-mm-dd for <input type="date">, in local time. */
function toInputDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Parse a yyyy-mm-dd input value as a local date (avoids UTC off-by-one). */
function fromInputDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const inputCls =
  "w-full rounded-lg border border-[var(--border-hairline-strong)] bg-white px-3 py-2 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--series-1)]";

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">{label}</span>
      {children}
    </label>
  );
}

export function InvoiceGenerator() {
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings, settingsLoaded] = useSyncedSetting<InvoiceSettings>(
    "invoice-settings",
    DEFAULT_INVOICE_SETTINGS,
    isInvoiceSettings,
  );

  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [rate, setRate] = useState(0);
  const [hours, setHours] = useState(0);
  const [description, setDescription] = useState("");
  const [descriptionDirty, setDescriptionDirty] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);
  /** Post-download flow: ask whether to track the invoice on the PITC Payroll page. */
  const [payrollPrompt, setPayrollPrompt] = useState<"ask" | "added" | null>(null);
  const [payrollError, setPayrollError] = useState<string | null>(null);

  // Initialize from today's computed billing period + persisted settings. Waits
  // for the cached settings read so the rate prefill isn't seeded from defaults
  // and then silently overwritten a tick later.
  useEffect(() => {
    if (!settingsLoaded || loaded) return;
    const stored = withInvoiceDefaults(settings);
    const period = getBillingPeriod();
    const h = defaultHours(period);
    setRate(stored.rate);
    setPeriodStart(toInputDate(period.start));
    setPeriodEnd(toInputDate(period.end));
    setInvoiceDate(toInputDate(period.end));
    setHours(h);
    setDescription(defaultDescription(period));
    setNotes(defaultNotes(period, h, stored.rate));
    setLoaded(true);
  }, [settingsLoaded, loaded, settings]);

  const period: BillingPeriod | null = useMemo(() => {
    if (!periodStart || !periodEnd) return null;
    return { start: fromInputDate(periodStart), end: fromInputDate(periodEnd) };
  }, [periodStart, periodEnd]);

  const total = hours * rate;

  /** Recompute everything derived from the period; keep fields the user has hand-edited. */
  const applyPeriod = (startValue: string, endValue: string) => {
    setPeriodStart(startValue);
    setPeriodEnd(endValue);
    if (!startValue || !endValue) return;
    const p = { start: fromInputDate(startValue), end: fromInputDate(endValue) };
    if (p.end < p.start) return;
    const h = defaultHours(p);
    setHours(h);
    setInvoiceDate(endValue);
    if (!descriptionDirty) setDescription(defaultDescription(p));
    if (!notesDirty) setNotes(defaultNotes(p, h, rate));
  };

  const syncNotes = (h: number, r: number) => {
    if (!notesDirty && period) setNotes(defaultNotes(period, h, r));
  };

  const resetDescription = () => {
    if (period) setDescription(defaultDescription(period));
    setDescriptionDirty(false);
  };

  const resetNotes = () => {
    if (period) setNotes(defaultNotes(period, hours, rate));
    setNotesDirty(false);
  };

  const download = async () => {
    if (!period) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "letter" });

    const margin = 64;
    const fontSize = 11;
    const width = doc.internal.pageSize.getWidth() - margin * 2;
    const line = 15;
    let y = margin;

    doc.setFontSize(fontSize);
    // Keep jsPDF's multi-line rendering in step with our own y accounting.
    doc.setLineHeightFactor(line / fontSize);

    /** Bold label + normal value on one line (width measured while bold is active). */
    const writeLabeled = (label: string, value: string) => {
      doc.setFont("helvetica", "bold");
      doc.text(label, margin, y);
      const labelWidth = doc.getTextWidth(`${label} `);
      doc.setFont("helvetica", "normal");
      doc.text(value, margin + labelWidth, y);
      y += line;
    };
    /** Wrapped paragraph; advances y past its own lines. */
    const writeBlock = (text: string) => {
      const lines = doc.splitTextToSize(text, width) as string[];
      doc.text(lines, margin, y);
      y += lines.length * line;
    };
    const writeHeading = (text: string) => {
      doc.setFont("helvetica", "bold");
      doc.text(text, margin, y);
      doc.setFont("helvetica", "normal");
      y += line;
    };
    const blank = () => {
      y += line;
    };

    writeLabeled("Invoice Date:", formatLongDate(fromInputDate(invoiceDate)));
    writeLabeled("Invoice Number:", invoiceNumber);
    blank();

    writeHeading("From:");
    writeBlock(settings.from);
    blank();

    writeHeading("To:");
    writeBlock(settings.to);
    blank();

    writeHeading("Description of Services Provided:");
    blank();
    writeBlock(description);
    blank();

    doc.setFont("helvetica", "bold");
    doc.text(`Total Due: ${formatUsd(total)}`, margin, y);
    doc.setFont("helvetica", "normal");
    y += line;
    blank();

    writeLabeled("Payment Terms:", settings.paymentTerms);
    writeLabeled("Payment Method:", settings.paymentMethod);
    blank();

    // "Notes:" is an inline bold label; the paragraph wraps around it.
    doc.setFont("helvetica", "bold");
    doc.text("Notes:", margin, y);
    const notesIndent = doc.getTextWidth("Notes: ");
    doc.setFont("helvetica", "normal");
    const firstLine = (doc.splitTextToSize(notes, width - notesIndent) as string[])[0] ?? "";
    doc.text(firstLine, margin + notesIndent, y);
    y += line;
    const remainder = notes.slice(firstLine.length).trim();
    if (remainder) writeBlock(remainder);
    blank();

    writeBlock(THANK_YOU);
    blank();

    doc.setFont("helvetica", "italic");
    doc.setTextColor(90);
    writeBlock(DISCLAIMER);

    doc.save(invoiceFileName(period));

    // Persist the reusable pieces so the next invoice starts from them.
    setSettings({ ...settings, rate });

    setPayrollPrompt("ask");
  };

  const addToPayroll = async () => {
    if (!period) return;
    const weekdays = countWeekdays(period.start, period.end);
    const entry = {
      number: invoiceNumber,
      invoiceDate: periodEnd,
      week: weekLabel(period.start, period.end),
      link: `${INVOICE_LINK_BASE}${invoiceFileName(period)}`,
      amount: total,
      rate,
      // Actual hours ÷ actual weekdays, not the HOURS_PER_WEEKDAY default — this
      // stays correct even when hours was hand-edited away from the default.
      hoursPerDay: weekdays > 0 ? hours / weekdays : 0,
    };

    // Upsert keyed on payroll week, resolved server-side against the UNIQUE
    // constraint, so regenerating a week updates its row instead of duplicating.
    try {
      const res = await fetch("/api/payroll", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entry }),
      });
      if (res.status === 401) {
        setPayrollError("Sign in to add this to the payroll tracker.");
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setPayrollError(data?.error ?? "Couldn't add to the payroll tracker.");
        return;
      }
      setPayrollError(null);
      setPayrollPrompt("added");
    } catch {
      setPayrollError("Couldn't reach the server — not added to the payroll tracker.");
    }
  };

  if (!loaded) return null;

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-8 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/"
            className="-ml-2 mb-1 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft size={15} />
            Home
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Invoice Generator</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Semi-monthly invoice, pre-filled from today&apos;s billing period — tweak anything, then download.
          </p>
        </div>
        <button
          onClick={download}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--sidebar-bg)] px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
        >
          <Download size={16} />
          Download PDF
        </button>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(320px,400px)_1fr]">
        {/* Form */}
        <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-hairline)] bg-white/80 p-5 shadow-[var(--shadow-card)] backdrop-blur">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Invoice #">
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. 10"
                className={inputCls}
              />
            </Field>
            <Field label="Invoice date">
              <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Period start">
              <input type="date" value={periodStart} onChange={(e) => applyPeriod(e.target.value, periodEnd)} className={inputCls} />
            </Field>
            <Field label="Period end">
              <input type="date" value={periodEnd} onChange={(e) => applyPeriod(periodStart, e.target.value)} className={inputCls} />
            </Field>
            <Field label="Rate ($/hour)">
              <input
                type="number"
                min={0}
                step={0.5}
                value={rate}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  setRate(r);
                  syncNotes(hours, r);
                }}
                className={inputCls}
              />
            </Field>
            <Field label="Hours">
              <input
                type="number"
                min={0}
                value={hours}
                onChange={(e) => {
                  const h = Number(e.target.value);
                  setHours(h);
                  syncNotes(h, rate);
                }}
                className={inputCls}
              />
            </Field>
          </div>

          <div className="rounded-xl bg-[var(--surface-page)] px-4 py-3 text-sm">
            <span className="text-[var(--text-secondary)]">Total due (hours × rate): </span>
            <span className="font-semibold text-[var(--text-primary)]">{formatUsd(total)}</span>
          </div>

          <Field label="Description of services">
            <textarea
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDescriptionDirty(true);
              }}
              rows={3}
              className={cn(inputCls, "resize-y leading-relaxed")}
            />
            {descriptionDirty && (
              <button onClick={resetDescription} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--series-1)] hover:underline">
                <RotateCcw size={12} /> Reset to auto text
              </button>
            )}
          </Field>

          <Field label="Notes">
            <textarea
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesDirty(true);
              }}
              rows={4}
              className={cn(inputCls, "resize-y leading-relaxed")}
            />
            {notesDirty && (
              <button onClick={resetNotes} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--series-1)] hover:underline">
                <RotateCcw size={12} /> Reset to auto text
              </button>
            )}
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="From">
              <textarea
                value={settings.from}
                onChange={(e) => setSettings({ ...settings, from: e.target.value })}
                rows={5}
                className={cn(inputCls, "resize-y text-xs leading-relaxed")}
              />
            </Field>
            <Field label="Bill to">
              <textarea
                value={settings.to}
                onChange={(e) => setSettings({ ...settings, to: e.target.value })}
                rows={5}
                className={cn(inputCls, "resize-y text-xs leading-relaxed")}
              />
            </Field>
          </div>

          <Field label="Payment terms">
            <input
              type="text"
              value={settings.paymentTerms}
              onChange={(e) => setSettings({ ...settings, paymentTerms: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Payment method">
            <input
              type="text"
              value={settings.paymentMethod}
              onChange={(e) => setSettings({ ...settings, paymentMethod: e.target.value })}
              className={inputCls}
            />
          </Field>
        </div>

        {/* Live preview, styled like the printed page */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-white p-8 shadow-[var(--shadow-card)] sm:p-12">
          <div className="mx-auto max-w-[600px] text-[13px] leading-[1.55] text-[#1a1a1a]">
            <p>
              <strong>Invoice Date:</strong> {invoiceDate ? formatLongDate(fromInputDate(invoiceDate)) : "—"}
            </p>
            <p>
              <strong>Invoice Number:</strong> {invoiceNumber || "—"}
            </p>

            <p className="mt-5 font-bold">From:</p>
            <p className="whitespace-pre-line">{settings.from}</p>

            <p className="mt-5 font-bold">To:</p>
            <p className="whitespace-pre-line">{settings.to}</p>

            <p className="mt-5 font-bold">Description of Services Provided:</p>
            <p className="mt-3">{description}</p>

            <p className="mt-5 font-bold">Total Due: {formatUsd(total)}</p>

            <p className="mt-5">
              <strong>Payment Terms:</strong> {settings.paymentTerms}
            </p>
            <p>
              <strong>Payment Method:</strong> {settings.paymentMethod}
            </p>

            <p className="mt-5">
              <strong>Notes:</strong> {notes}
            </p>

            <p className="mt-5">{THANK_YOU}</p>

            <p className="mt-6 text-xs italic text-[#5a5a5a]">{DISCLAIMER}</p>
          </div>
        </div>
      </div>

      {/* Post-download prompt: track this invoice on the PITC Payroll page */}
      {payrollPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(11,26,74,0.35)] px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-[var(--shadow-card-hover)]">
            {payrollPrompt === "ask" ? (
              <>
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Add to PITC Payroll?</h2>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                  Track invoice {invoiceNumber ? `#${invoiceNumber}` : ""} ({period ? weekLabel(period.start, period.end) : ""},{" "}
                  {formatUsd(total)}) as awaiting payment on the payroll tracker.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    onClick={() => setPayrollPrompt(null)}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-page)]"
                  >
                    <X size={15} />
                    Not now
                  </button>
                  <button
                    onClick={addToPayroll}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sidebar-bg)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--sidebar-bg-deep)]"
                  >
                    <Check size={15} />
                    Add to tracker
                  </button>
                </div>
                {payrollError && (
                  <p className="mt-3 text-right text-sm font-medium text-[var(--status-critical)]">
                    {payrollError}{" "}
                    <Link href="/login?next=/invoice" className="underline underline-offset-2">
                      Sign in
                    </Link>
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check size={16} />
                  </span>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">Added to payroll tracker</h2>
                </div>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  It&apos;s now listed as awaiting payment.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    onClick={() => setPayrollPrompt(null)}
                    className="rounded-xl px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-page)]"
                  >
                    Close
                  </button>
                  <Link
                    href="/dashboard/pitc-payroll"
                    className="rounded-xl bg-[var(--sidebar-bg)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--sidebar-bg-deep)]"
                  >
                    View tracker
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
