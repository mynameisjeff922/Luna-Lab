"use client";

import { useEffect, useState, type ChangeEvent, type FocusEvent } from "react";
import { X } from "lucide-react";
import {
  FALLBACK_RATE,
  JAPAN_CONSUMPTION_TAX,
  formatPesoPlain,
  formatYenPlain,
  isPlausibleRate,
  parseAmount,
  taxFreePrice,
  type FxRate,
} from "@/lib/fx";
import { parseIsoDate } from "@/lib/payroll";

/**
 * The last live rate this device saw. A converter is most needed in a shop
 * with no signal, so the last good rate is kept here and used until a fresh
 * one arrives — a cache for offline use, not a source of truth.
 */
const CACHE_KEY = "fx-jpy-php";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function readCachedRate(): FxRate | null {
  // The converter only mounts after a tap, so this never runs during SSR —
  // but it is guarded anyway rather than relying on that staying true.
  if (typeof window === "undefined") return null;
  try {
    const cached = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "null") as Partial<FxRate> | null;
    if (cached && isPlausibleRate(cached.phpPerJpy) && typeof cached.asOf === "string" && ISO_DATE.test(cached.asOf)) {
      return {
        phpPerJpy: cached.phpPerJpy,
        asOf: cached.asOf,
        source: typeof cached.source === "string" ? cached.source : "saved",
        fallback: false,
      };
    }
  } catch {
    // Private browsing or a corrupted entry: ignore it and use the fallback.
  }
  return null;
}

const shortDate = (iso: string) =>
  parseIsoDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

type Side = "jpy" | "php";

/**
 * Yen <-> peso, both ways at once.
 *
 * Only the field you are typing in holds your raw text; the other is always
 * derived from it. That is what keeps the two from fighting — there is one
 * source value, never two numbers that each try to update the other.
 */
export function YenConverter({ onClose }: { onClose: () => void }) {
  const [rate, setRate] = useState<FxRate>(() => readCachedRate() ?? FALLBACK_RATE);
  const [side, setSide] = useState<Side>("jpy");
  const [text, setText] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/fx")
      .then((res) => (res.ok ? (res.json() as Promise<FxRate>) : null))
      .then((live) => {
        if (cancelled || !live || !isPlausibleRate(live.phpPerJpy)) return;
        if (live.fallback) {
          // The server couldn't reach a live source either. A rate this phone
          // saved earlier is still better than the built-in constant.
          setRate((prev) => (prev.fallback ? live : prev));
          return;
        }
        setRate(live);
        try {
          window.localStorage.setItem(CACHE_KEY, JSON.stringify(live));
        } catch {
          // Storage full or blocked: the rate still works for this session.
        }
      })
      .catch(() => {
        // Offline: whatever rate is already showing stands.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const amount = parseAmount(text);
  const yen = side === "jpy" ? amount : amount === null ? null : amount / rate.phpPerJpy;
  const peso = side === "php" ? amount : amount === null ? null : amount * rate.phpPerJpy;

  // What the price tag comes to at a tax-free counter. Worked out from the yen
  // side whichever field you typed in, since the tax is charged in yen.
  const taxFreeYen = yen === null ? null : taxFreePrice(yen);
  const taxFreePeso = taxFreeYen === null ? null : taxFreeYen * rate.phpPerJpy;

  const valueFor = (which: Side) => {
    if (side === which) return text;
    if (which === "jpy") return yen === null ? "" : formatYenPlain(yen);
    return peso === null ? "" : formatPesoPlain(peso);
  };

  const fieldProps = (which: Side) => ({
    value: valueFor(which),
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setSide(which);
      setText(e.target.value);
    },
    // Select-all on focus, the way a calculator behaves: tapping the other
    // field and typing replaces its derived value instead of appending to it.
    onFocus: (e: FocusEvent<HTMLInputElement>) => e.target.select(),
  });

  return (
    <section className="mt-3 animate-reveal rounded-2xl border border-[var(--border-hairline)] bg-white/85 p-4 backdrop-blur">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold text-[var(--text-primary)]">Yen ⇄ Peso</h2>
        <button
          onClick={onClose}
          aria-label="Close converter"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X size={16} />
        </button>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <AmountField symbol="¥" code="JPY" label="Amount in yen" inputMode="numeric" {...fieldProps("jpy")} />
        <AmountField symbol="₱" code="PHP" label="Amount in pesos" inputMode="decimal" {...fieldProps("php")} />
      </div>

      {taxFreeYen !== null && taxFreePeso !== null && (
        <div className="mt-2 rounded-xl bg-[color-mix(in_srgb,var(--series-2)_10%,white)] px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--series-2)]">Tax-free</span>
            <span className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              ₱{formatPesoPlain(taxFreePeso)}
            </span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>Without Japan&apos;s {Math.round(JAPAN_CONSUMPTION_TAX * 100)}% tax</span>
            <span className="tabular-nums">¥{formatYenPlain(taxFreeYen)}</span>
          </div>
        </div>
      )}

      <p className="mt-3 text-xs text-[var(--text-muted)]">
        ¥1 = ₱{rate.phpPerJpy.toFixed(4)} · ₱1 = ¥{(1 / rate.phpPerJpy).toFixed(2)}
      </p>
      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
        {rate.fallback
          ? `Built-in rate from ${shortDate(rate.asOf)} — couldn't reach a live source.`
          : `Rate as of ${shortDate(rate.asOf)} · ${rate.source}`}
      </p>
    </section>
  );
}

interface AmountFieldProps {
  symbol: string;
  code: string;
  label: string;
  inputMode: "numeric" | "decimal";
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onFocus: (e: FocusEvent<HTMLInputElement>) => void;
}

function AmountField({ symbol, code, label, inputMode, value, onChange, onFocus }: AmountFieldProps) {
  return (
    <label className="flex h-12 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-white px-3 focus-within:border-[var(--series-1)]">
      <span className="w-4 text-base font-semibold text-[var(--text-secondary)]">{symbol}</span>
      {/* text-lg (18px): anything under 16px makes iOS zoom the page on focus. */}
      <input
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        aria-label={label}
        placeholder="0"
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        className="min-w-0 flex-1 bg-transparent text-lg font-semibold tabular-nums text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />
      <span className="text-xs font-semibold text-[var(--text-muted)]">{code}</span>
    </label>
  );
}
