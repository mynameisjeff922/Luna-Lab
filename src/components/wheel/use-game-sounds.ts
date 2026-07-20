"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Oscillator-based game sounds via the Web Audio API — no audio files.
 * The AudioContext is created lazily on the first user gesture.
 */
export function useGameSounds() {
  const ctxRef = useRef<AudioContext | null>(null);
  const tickTimeouts = useRef<ReturnType<typeof setTimeout>[]>([]);

  const ensureContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    try {
      if (!ctxRef.current) ctxRef.current = new AudioContext();
      if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
      return ctxRef.current;
    } catch {
      return null;
    }
  }, []);

  const blip = useCallback(
    (freq: number, durationMs: number, type: OscillatorType, peakGain: number, delayMs = 0) => {
      const ctx = ensureContext();
      if (!ctx) return;
      const start = ctx.currentTime + delayMs / 1000;
      const end = start + durationMs / 1000;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    },
    [ensureContext],
  );

  /** Short click for any button press. */
  const playClick = useCallback(() => blip(950, 45, "square", 0.06), [blip]);

  /** One wheel tick (like a clicker pin passing a peg). */
  const playTick = useCallback(() => blip(1900, 25, "square", 0.045), [blip]);

  /** Rising three-note arpeggio when the wheel lands. */
  const playLand = useCallback(() => {
    blip(523, 140, "sine", 0.12, 0);
    blip(659, 140, "sine", 0.12, 110);
    blip(784, 240, "sine", 0.14, 220);
  }, [blip]);

  /** Soft beep for countdown moments. */
  const playBeep = useCallback(() => blip(660, 120, "sine", 0.1), [blip]);

  /** Double-tone when the speaking minute is up. */
  const playTimeUp = useCallback(() => {
    blip(784, 160, "sine", 0.12, 0);
    blip(523, 320, "sine", 0.12, 170);
  }, [blip]);

  /**
   * Schedule ticks over the spin: rotation eases out (cubic), so ticks are
   * dense at the start and sparse near the stop — t_k = T(1 - (1 - k/K)^(1/3)).
   */
  const startSpinTicks = useCallback(
    (durationMs: number, tickCount = 48) => {
      stopSpinTicksInternal(tickTimeouts.current);
      const ids: ReturnType<typeof setTimeout>[] = [];
      for (let k = 1; k <= tickCount; k++) {
        const t = durationMs * (1 - Math.pow(1 - k / tickCount, 1 / 3));
        ids.push(setTimeout(playTick, t));
      }
      tickTimeouts.current = ids;
    },
    [playTick],
  );

  const stopSpinTicks = useCallback(() => {
    stopSpinTicksInternal(tickTimeouts.current);
    tickTimeouts.current = [];
  }, []);

  useEffect(() => {
    const timeouts = tickTimeouts.current;
    return () => {
      stopSpinTicksInternal(timeouts);
      void ctxRef.current?.close().catch(() => {});
    };
  }, []);

  return { playClick, playLand, playBeep, playTimeUp, startSpinTicks, stopSpinTicks };
}

function stopSpinTicksInternal(ids: ReturnType<typeof setTimeout>[]) {
  for (const id of ids) clearTimeout(id);
}
