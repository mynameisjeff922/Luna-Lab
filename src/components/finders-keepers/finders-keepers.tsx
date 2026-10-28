"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Coins, Lightbulb, Loader2, RotateCcw, Timer, X } from "lucide-react";
import {
  HINT_PENALTY,
  MISS_PENALTY,
  RANKS,
  START_HINTS,
  buildMarketDay,
  rankFor,
} from "@/lib/finders-keepers";
import type { SeekTap } from "./seek-scene";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// three.js only ever loads on this page, and only in the browser.
const SeekScene = dynamic(() => import("./seek-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <p className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 text-sm text-[var(--text-secondary)] shadow-[var(--shadow-card)]">
        <Loader2 size={15} className="animate-spin" />
        Setting up the market…
      </p>
    </div>
  ),
});

type Phase = "intro" | "playing" | "done";

/** A little "✓" or "+10s" that floats up from where you tapped. */
interface Pop {
  id: number;
  x: number;
  y: number;
  text: string;
  good: boolean;
}

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const MISS_LINES = ["Nothing there.", "Just part of the square.", "Not that.", "Hmm, no."];

export function FindersKeepers() {
  const scene = useMemo(buildMarketDay, []);
  const fresh = useCallback(
    () => ({
      found: scene.items.map(() => false),
      coins: scene.coins.map(() => false),
      opened: scene.containers.map(() => false),
    }),
    [scene],
  );

  const [phase, setPhase] = useState<Phase>("intro");
  const [state, setState] = useState(fresh);
  const [startedAt, setStartedAt] = useState(0);
  const [endedAt, setEndedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [misses, setMisses] = useState(0);
  const [hintsLeft, setHintsLeft] = useState(START_HINTS);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hint, setHint] = useState<{ item: number; key: number } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [pops, setPops] = useState<Pop[]>([]);
  const sceneRef = useRef<HTMLDivElement>(null);
  const popId = useRef(0);

  const foundCount = state.found.filter(Boolean).length;
  const coinCount = state.coins.filter(Boolean).length;
  const elapsed = phase === "intro" ? 0 : ((phase === "done" ? endedAt : now) - startedAt) / 1000;
  const total = elapsed + misses * MISS_PENALTY + hintsUsed * HINT_PENALTY;

  // The clock ticks only while playing; the canvas never re-renders for it.
  useEffect(() => {
    if (phase !== "playing") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  // A hint's beam lasts a few seconds in the scene; forget it after, so the next one restarts it.
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(null), 6000);
    return () => clearTimeout(id);
  }, [hint]);

  const start = () => {
    const t = Date.now();
    setState(fresh());
    setMisses(0);
    setHintsLeft(START_HINTS);
    setHintsUsed(0);
    setHint(null);
    setSelected(null);
    setPops([]);
    setStartedAt(t);
    setNow(t);
    setMessage("Twelve things to find. Tap one in the list to read its clue.");
    setPhase("playing");
  };

  const pop = (at: { clientX: number; clientY: number }, text: string, good: boolean) => {
    const rect = sceneRef.current?.getBoundingClientRect();
    if (!rect) return;
    const id = ++popId.current;
    setPops((list) => [...list, { id, x: at.clientX - rect.left, y: at.clientY - rect.top, text, good }]);
    setTimeout(() => setPops((list) => list.filter((p) => p.id !== id)), 900);
  };

  const onTap = (tap: SeekTap, at: { clientX: number; clientY: number }) => {
    if (phase !== "playing") return;
    if (tap.kind === "item") {
      const item = scene.items[tap.index];
      const found = state.found.map((f, i) => f || i === tap.index);
      setState((s) => ({ ...s, found }));
      pop(at, "✓", true);
      if (hint?.item === tap.index) setHint(null);
      if (selected === tap.index) setSelected(null);
      if (found.every(Boolean)) {
        setEndedAt(Date.now());
        setPhase("done");
        setMessage("");
      } else {
        setMessage(`Found the ${item.name.toLowerCase()}! ${found.filter((f) => !f).length} to go.`);
      }
    } else if (tap.kind === "coin") {
      setState((s) => ({ ...s, coins: s.coins.map((c, i) => c || i === tap.index) }));
      setHintsLeft((n) => n + 1);
      pop(at, "+1 hint", true);
      setMessage("A gold coin! It buys one more hint charm.");
    } else if (tap.kind === "container") {
      setState((s) => ({ ...s, opened: s.opened.map((o, i) => o || i === tap.index) }));
      setMessage(`You open the ${scene.containers[tap.index].name}…`);
    } else {
      setMisses((n) => n + 1);
      pop(at, `+${MISS_PENALTY}s`, false);
      setMessage(`${MISS_LINES[misses % MISS_LINES.length]} (+${MISS_PENALTY}s)`);
    }
  };

  const spendHint = () => {
    if (phase !== "playing" || hintsLeft === 0) return;
    const target = selected !== null && !state.found[selected] ? selected : state.found.indexOf(false);
    if (target < 0) return;
    setHintsLeft((n) => n - 1);
    setHintsUsed((n) => n + 1);
    setHint({ item: target, key: Date.now() });
    setMessage(`A beam of light marks the ${scene.items[target].name.toLowerCase()}. (+${HINT_PENALTY}s)`);
  };

  const choose = (i: number) => {
    setSelected(i);
    const item = scene.items[i];
    setMessage(state.found[i] ? `${item.name}: returned to its owner.` : `${item.name}: “${item.clue}”`);
  };

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-4 sm:px-7">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href="/"
          className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-white px-3 text-sm font-medium text-[var(--text-secondary)] shadow-[var(--shadow-card)] hover:text-[var(--text-primary)]"
          aria-label="Back to the hub"
        >
          <ArrowLeft size={15} />
          Hub
        </Link>
        <div className="mr-auto">
          <h1 className="text-xl font-semibold leading-6 text-[var(--text-primary)]">Finders Keepers</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {scene.title} · {scene.difficulty}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Stat icon={<Timer size={14} />} label="Time" value={clock(elapsed)} />
          <Stat icon={<Check size={14} />} label="Found" value={`${foundCount}/${scene.items.length}`} />
          <Stat icon={<X size={14} />} label="Misses" value={`${misses}`} />
          <Stat icon={<Coins size={14} />} label="Coins" value={`${coinCount}/${scene.coins.length}`} />
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div
          ref={sceneRef}
          className="relative isolate h-[60vh] min-h-[380px] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[linear-gradient(180deg,#8fd0f5_0%,#d6efff_100%)] shadow-[var(--shadow-card)] lg:h-[calc(100dvh-170px)] lg:min-h-[540px]"
        >
          <SeekScene
            scene={scene}
            found={state.found}
            coins={state.coins}
            opened={state.opened}
            active={phase === "playing"}
            hint={hint}
            onTap={onTap}
          />

          {pops.map((p) => (
            <span
              key={p.id}
              className={cn(
                "pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full animate-[fk-pop_0.9s_ease-out_forwards] rounded-full bg-white px-2 py-0.5 text-sm font-bold shadow-md",
                p.good ? "text-[var(--status-good-text)]" : "text-[var(--status-critical)]",
              )}
              style={{ left: p.x, top: p.y }}
            >
              {p.text}
            </span>
          ))}

          {phase === "playing" && message && (
            <p
              className="pointer-events-none absolute inset-x-3 bottom-3 z-10 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-xl border border-[var(--border-hairline)] bg-white/90 px-3 py-2 text-sm leading-5 text-[var(--text-primary)] shadow-[var(--shadow-card)] backdrop-blur"
              aria-live="polite"
            >
              {message}
            </p>
          )}

          {phase === "intro" && (
            <Overlay>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Market Day</h2>
              <p className="mt-2 text-sm leading-5 text-[var(--text-secondary)]">
                Twelve people came to the lost property desk this morning. Everything they lost is somewhere in the
                square — behind things, under things, inside things, or hiding among things just like it.
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-left text-sm leading-5 text-[var(--text-secondary)]">
                <li>Drag to look around, scroll or pinch to zoom, right-drag or two fingers to pan.</li>
                <li>Tap a lost thing to pick it up. Tap boxes, bins and lids to open them.</li>
                <li>
                  A tap on nothing costs {MISS_PENALTY}s. A hint costs {HINT_PENALTY}s, and you only have{" "}
                  {START_HINTS} — gold coins hidden in the square buy more.
                </li>
              </ul>
              <button
                type="button"
                onClick={start}
                className="mt-4 h-10 rounded-xl bg-[var(--series-1)] px-6 text-sm font-semibold text-white"
              >
                Start
              </button>
            </Overlay>
          )}

          {phase === "done" && (
            <Overlay>
              <p className="text-sm text-[var(--text-secondary)]">All {scene.items.length} returned!</p>
              <p className="mt-1 text-5xl font-bold text-[var(--series-1)]">{rankFor(total)}</p>
              <dl className="mx-auto mt-3 grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-left text-sm text-[var(--text-secondary)]">
                <dt>Time</dt>
                <dd className="text-right">{clock(elapsed)}</dd>
                <dt>Misses</dt>
                <dd className="text-right">
                  {misses} × {MISS_PENALTY}s
                </dd>
                <dt>Hints used</dt>
                <dd className="text-right">
                  {hintsUsed} × {HINT_PENALTY}s
                </dd>
                <dt>Coins</dt>
                <dd className="text-right">
                  {coinCount}/{scene.coins.length}
                </dd>
                <dt className="font-semibold text-[var(--text-primary)]">Final</dt>
                <dd className="text-right font-semibold text-[var(--text-primary)]">{clock(total)}</dd>
              </dl>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {RANKS.filter((r) => r.max !== Infinity)
                  .map((r) => `${r.rank} ≤ ${clock(r.max)}`)
                  .join(" · ")}
              </p>
              <button
                type="button"
                onClick={start}
                className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--series-1)] px-5 text-sm font-semibold text-white"
              >
                <RotateCcw size={14} />
                Play again
              </button>
            </Overlay>
          )}
        </div>

        <Card className="flex flex-col gap-3 px-4 py-4 hover:shadow-[var(--shadow-card)] lg:max-h-[calc(100dvh-170px)] lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Lost property</h2>
            <button
              type="button"
              onClick={spendHint}
              disabled={phase !== "playing" || hintsLeft === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--series-1)] px-3 text-xs font-semibold text-white disabled:opacity-40"
              title={`Shows where one thing is, for ${HINT_PENALTY}s`}
            >
              <Lightbulb size={14} />
              Hint ({hintsLeft})
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-1 lg:grid-cols-1">
            {scene.items.map((item, i) => (
              <li key={item.name}>
                <button
                  type="button"
                  onClick={() => choose(i)}
                  disabled={phase !== "playing"}
                  aria-pressed={selected === i}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm leading-5 text-[var(--text-primary)] hover:bg-[var(--surface-page)] disabled:hover:bg-transparent",
                    selected === i && "bg-[var(--surface-page)] font-medium",
                    state.found[i] && "text-[var(--text-muted)] line-through",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      state.found[i]
                        ? "border-[var(--status-good)] bg-[var(--status-good)] text-white"
                        : "border-[var(--border-hairline-strong)]",
                    )}
                  >
                    {state.found[i] && <Check size={11} strokeWidth={3} />}
                  </span>
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
          {selected !== null && phase === "playing" && (
            <p className="rounded-xl bg-[var(--surface-page)] px-3 py-2 text-sm leading-5 text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{scene.items[selected].name}</span>
              <br />“{scene.items[selected].clue}”
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <span
      className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-white px-3 font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)]"
      aria-label={`${label}: ${value}`}
    >
      <span className="text-[var(--text-muted)]">{icon}</span>
      <span className="tabular-nums">{value}</span>
    </span>
  );
}

/** A card over a dimmed scene: hides the square until you start, so nobody gets a free look. */
function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[rgb(16_24_40/0.55)] p-4 backdrop-blur-sm">
      <div className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-white px-5 py-5 text-center shadow-[var(--shadow-card-hover)]">
        {children}
      </div>
    </div>
  );
}
