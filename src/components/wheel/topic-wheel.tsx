"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import { TOPICS } from "@/lib/topics";
import { CountdownRing } from "@/components/wheel/countdown-ring";
import { useGameSounds } from "@/components/wheel/use-game-sounds";
import { isNumberArray, useSyncedSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";

const SPIN_MS = 5000;
const READY_SECONDS = 5;
const SPEAK_SECONDS = 60;

const SIZE = 400;
const CENTER = SIZE / 2;
const OUTER_R = 192;
const TEXT_START_R = 66;
const TEXT_END_R = 184;

type Phase = "idle" | "spinning" | "ready" | "speaking";

/** Stable, vivid color per topic (golden-angle hue walk). */
function topicColor(topicIndex: number): string {
  return `hsl(${(topicIndex * 137.508) % 360}, 68%, 60%)`;
}

function polar(angleDeg: number, radius: number): [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  return [CENTER + radius * Math.sin(rad), CENTER - radius * Math.cos(rad)];
}

function segmentPath(startDeg: number, endDeg: number): string {
  const [x1, y1] = polar(startDeg, OUTER_R);
  const [x2, y2] = polar(endDeg, OUTER_R);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${CENTER} ${CENTER} L ${x1} ${y1} A ${OUTER_R} ${OUTER_R} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function fontSizeFor(count: number): number {
  if (count <= 10) return 13;
  if (count <= 20) return 10;
  if (count <= 35) return 8;
  return 6.8;
}

/** Known in-app origins, so `?from=` can't be used to bounce anywhere arbitrary. */
const BACK_TARGETS: Record<string, string> = {
  "/tasks": "Daily Tasks",
  "/": "Home",
};

export function TopicWheel() {
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const backHref = from && BACK_TARGETS[from] ? from : "/";
  const backLabel = BACK_TARGETS[backHref];

  const [used, setUsed, loaded] = useSyncedSetting<number[]>("wheel-used-topics", [], isNumberArray);
  const [phase, setPhase] = useState<Phase>("idle");
  const [rotation, setRotation] = useState(0);
  const [currentTopic, setCurrentTopic] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [justReset, setJustReset] = useState(false);

  const deadlineRef = useRef(0);
  const spinTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { playClick, playLand, playBeep, playTimeUp, startSpinTicks, stopSpinTicks } = useGameSounds();

  const remaining = TOPICS.map((_, i) => i).filter((i) => !used.includes(i));
  const segmentAngle = remaining.length > 0 ? 360 / remaining.length : 360;

  // All topics used and we're back on the wheel: refill the pool.
  useEffect(() => {
    if (loaded && phase === "idle" && used.length >= TOPICS.length) {
      setUsed([]);
      setJustReset(true);
    }
  }, [loaded, phase, used, setUsed]);

  // Drive the two countdowns off a wall-clock deadline (interval drift-proof).
  useEffect(() => {
    if (phase !== "ready" && phase !== "speaking") return;
    const id = setInterval(() => {
      const rem = (deadlineRef.current - Date.now()) / 1000;
      if (rem > 0) {
        setRemainingSec(rem);
        return;
      }
      if (phase === "ready") {
        playBeep();
        deadlineRef.current = Date.now() + SPEAK_SECONDS * 1000;
        setRemainingSec(SPEAK_SECONDS);
        setPhase("speaking");
      } else {
        playTimeUp();
        setPhase("idle");
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, playBeep, playTimeUp]);

  useEffect(() => {
    return () => {
      if (spinTimeoutRef.current) clearTimeout(spinTimeoutRef.current);
    };
  }, []);

  const spin = useCallback(() => {
    if (phase !== "idle" || remaining.length === 0) return;
    playClick();
    setJustReset(false);

    const pos = Math.floor(Math.random() * remaining.length);
    const topicIndex = remaining[pos];
    const centerAngle = pos * segmentAngle + segmentAngle / 2;
    const jitter = (Math.random() - 0.5) * segmentAngle * 0.7;

    // Land the winning segment's center under the top pointer, ≥4 extra turns.
    const target = -centerAngle + jitter;
    const base = rotation + 4 * 360;
    const final = base + ((((target - base) % 360) + 360) % 360);

    setPhase("spinning");
    setRotation(final);
    startSpinTicks(SPIN_MS);

    spinTimeoutRef.current = setTimeout(() => {
      stopSpinTicks();
      playLand();
      // `used` rather than a functional update: the synced setter takes a value,
      // and this callback is already recreated whenever `used` changes (via
      // `remaining`), so the captured array is current.
      setUsed([...used, topicIndex]);
      setCurrentTopic(TOPICS[topicIndex]);
      deadlineRef.current = Date.now() + READY_SECONDS * 1000;
      setRemainingSec(READY_SECONDS);
      setPhase("ready");
    }, SPIN_MS + 60);
  }, [phase, remaining, used, setUsed, segmentAngle, rotation, playClick, playLand, startSpinTicks, stopSpinTicks]);

  const cancel = useCallback(() => {
    playClick();
    setPhase("idle");
    setCurrentTopic(null);
  }, [playClick]);

  const inCountdown = phase === "ready" || phase === "speaking";
  const fontSize = fontSizeFor(remaining.length);
  const maxChars = remaining.length <= 20 ? 24 : 26;

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-3xl flex-col items-center px-6 py-8">
      <header className="flex w-full items-center justify-between">
        <Link
          href={backHref}
          onClick={() => playClick()}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/60 hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={16} />
          {backLabel}
        </Link>
        <span className="rounded-full border border-[var(--border-hairline)] bg-white/70 px-3 py-1 text-xs font-medium tabular-nums text-[var(--text-secondary)] backdrop-blur">
          {used.length}/{TOPICS.length} topics used
        </span>
      </header>

      <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
        Wheel of Topics
      </h1>
      <p className="mt-1 text-center text-sm text-[var(--text-secondary)]">
        Spin, get a topic, speak for one minute. No repeats until all {TOPICS.length} are used.
      </p>
      {justReset && (
        <p className="mt-2 rounded-full bg-[color-mix(in_srgb,var(--status-good)_12%,transparent)] px-3 py-1 text-xs font-medium text-[var(--status-good-text)]">
          All {TOPICS.length} topics used — the wheel has been reset! 🎉
        </p>
      )}

      {inCountdown ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 py-8">
          <div className="max-w-xl rounded-2xl border border-[var(--border-hairline)] bg-white/80 px-8 py-6 text-center shadow-[var(--shadow-card)] backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">Your topic</p>
            <p className="mt-2 text-2xl font-bold leading-snug text-[var(--text-primary)] sm:text-3xl">{currentTopic}</p>
          </div>

          <CountdownRing
            remaining={remainingSec}
            total={phase === "ready" ? READY_SECONDS : SPEAK_SECONDS}
            color={phase === "ready" ? "#eda100" : "#2a78d6"}
            label={phase === "ready" ? "Get ready" : "Speak!"}
          />

          <button
            onClick={cancel}
            className="flex items-center gap-1.5 rounded-full border border-[var(--border-hairline-strong)] bg-white/80 px-5 py-2.5 text-sm font-semibold text-[var(--text-secondary)] shadow-sm backdrop-blur transition-all hover:scale-105 hover:text-[var(--status-critical)]"
          >
            <X size={15} />
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center py-6">
          <div className="relative">
            {/* Pointer */}
            <div className="absolute left-1/2 top-[-6px] z-20 -translate-x-1/2">
              <div className="h-0 w-0 border-l-[14px] border-r-[14px] border-t-[24px] border-l-transparent border-r-transparent border-t-[var(--text-primary)] drop-shadow-md" />
            </div>

            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="h-[min(78vw,520px)] w-[min(78vw,520px)] drop-shadow-xl"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: phase === "spinning" ? `transform ${SPIN_MS}ms cubic-bezier(0.33, 1, 0.68, 1)` : "none",
              }}
            >
              <circle cx={CENTER} cy={CENTER} r={OUTER_R + 6} fill="white" />
              {remaining.map((topicIndex, pos) => {
                const start = pos * segmentAngle;
                const end = start + segmentAngle;
                const mid = start + segmentAngle / 2;
                return (
                  <g key={topicIndex}>
                    {remaining.length > 1 ? (
                      <path d={segmentPath(start, end)} fill={topicColor(topicIndex)} stroke="white" strokeWidth="1.5" />
                    ) : (
                      <circle cx={CENTER} cy={CENTER} r={OUTER_R} fill={topicColor(topicIndex)} />
                    )}
                    <g transform={`rotate(${mid - 90} ${CENTER} ${CENTER})`}>
                      <text
                        x={CENTER + TEXT_START_R}
                        y={CENTER}
                        dominantBaseline="middle"
                        textAnchor="start"
                        fill="white"
                        fontSize={fontSize}
                        fontWeight={600}
                        style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.25)", strokeWidth: 1.5 }}
                        textLength={Math.min((TEXT_END_R - TEXT_START_R), truncate(TOPICS[topicIndex], maxChars).length * fontSize * 0.62)}
                      >
                        {truncate(TOPICS[topicIndex], maxChars)}
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>

            {/* Center spin button */}
            <button
              onClick={spin}
              disabled={phase === "spinning"}
              className={cn(
                "absolute left-1/2 top-1/2 z-10 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full",
                "border-4 border-white bg-[var(--text-primary)] text-lg font-bold uppercase tracking-wider text-white shadow-xl",
                "transition-transform duration-200",
                phase === "spinning" ? "cursor-wait opacity-90" : "hover:scale-110 active:scale-95",
              )}
            >
              {phase === "spinning" ? "…" : "Spin"}
            </button>
          </div>

          <p className="mt-5 text-sm text-[var(--text-muted)]">
            {phase === "spinning" ? "Where will it land…" : `${remaining.length} topics left on the wheel`}
          </p>
        </div>
      )}
    </div>
  );
}
