"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { SignPlacement, TextSign } from "@/lib/world";

// ── Signs: name boards and garden signboards ────────────────────────────────

/**
 * Every sign's face is a flat quad in the scene, textured from one shared
 * atlas: each lot's name board (where `lotSign` puts it; the kit draws the
 * frame round it) and each home's garden signboard (name and balance).
 * Being real geometry, they sit in perspective, hide behind whatever stands
 * in front of them, turn with the town, and vanish from behind (front faces
 * only). All of them together are ONE mesh — one draw call — rebuilt only
 * when the town or privacy mode changes. Unlit, so at night they glow like
 * lit signs.
 */
const SLOT_W = 512;
const SLOT_H = 128;
const ATLAS_COLS = 2;
/** A garden signboard's painted face, in atlas pixels — matched to the board's 1.46 × 0.7 face. */
const POSTER_W = 268;
/** Plain, heavy system lettering — always installed, so the atlas never waits on a font download. */
const LETTER_FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';

/**
 * Splits a long name onto two lines at the space nearest its middle, so
 * "GIFTS & DONATIONS" stacks rather than shrinking to a sliver of letters.
 */
function letterLines(text: string): string[] {
  if (text.length <= 11 || !text.includes(" ")) return [text];
  const middle = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " " && (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))) best = i;
  }
  return [text.slice(0, best), text.slice(best + 1)];
}

/** The part of a slot a board of this shape uses, centred in the slot. */
function boardArea(sign: TextSign) {
  const aspect = sign.w / sign.h;
  return aspect >= SLOT_W / SLOT_H ? { usedW: SLOT_W, usedH: SLOT_W / aspect } : { usedW: SLOT_H * aspect, usedH: SLOT_H };
}

/** Paints a name board: its face colour, and the words as big as fit, on one line or two. */
function drawBoard(ctx: CanvasRenderingContext2D, x: number, y: number, sign: TextSign) {
  const { usedW, usedH } = boardArea(sign);
  const left = x + (SLOT_W - usedW) / 2;
  const top = y + (SLOT_H - usedH) / 2;
  ctx.fillStyle = sign.face;
  ctx.fillRect(left, top, usedW, usedH);
  const lines = letterLines(sign.text);
  let size = usedH * (lines.length === 1 ? 0.64 : 0.4);
  ctx.font = `900 ${size}px ${LETTER_FONT}`;
  const fit = (usedW * 0.88) / Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (fit < 1) {
    size *= fit;
    ctx.font = `900 ${size}px ${LETTER_FONT}`;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = sign.ink;
  const lineH = size * 1.1;
  lines.forEach((line, i) => ctx.fillText(line, left + usedW / 2, top + usedH / 2 + (i - (lines.length - 1) / 2) * lineH + size * 0.04));
  return { usedW, usedH };
}

function drawBoardFace(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  balance: string,
  negative: boolean,
  border: string,
) {
  // A white face (the board's dark frame shows round it), a thin rule in the home's roof colour.
  const left = x + (SLOT_W - POSTER_W) / 2;
  ctx.fillStyle = "#fbfaf4";
  ctx.fillRect(left, y, POSTER_W, SLOT_H);
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.strokeRect(left + 7, y + 7, POSTER_W - 14, SLOT_H - 14);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = left + POSTER_W / 2;
  let size = 42;
  ctx.font = `700 ${size}px ${LETTER_FONT}`;
  const fit = (POSTER_W - 32) / ctx.measureText(name).width;
  if (fit < 1) {
    size = Math.floor(size * fit);
    ctx.font = `700 ${size}px ${LETTER_FONT}`;
  }
  ctx.fillStyle = "#2f3448";
  ctx.fillText(name, cx, y + SLOT_H * 0.36);
  ctx.font = `600 36px ${LETTER_FONT}`;
  ctx.fillStyle = negative ? "#c23b3b" : "#2f7a3a";
  ctx.fillText(balance, cx, y + SLOT_H * 0.72);
}

export type SignEntry =
  /** A name board: its face and words. */
  | { kind: "board"; sign: TextSign }
  /** A home's garden signboard: the name and a balance, already masked if it should be. */
  | { kind: "poster"; place: SignPlacement; name: string; balance: string; negative: boolean; border: string };

/** Builds the atlas texture and one geometry holding every sign's quad. */
function buildSigns(signs: SignEntry[], anisotropy: number) {
  const rows = Math.max(1, Math.ceil(signs.length / ATLAS_COLS));
  const canvas = document.createElement("canvas");
  canvas.width = SLOT_W * ATLAS_COLS;
  canvas.height = SLOT_H * rows;
  const ctx = canvas.getContext("2d")!;

  const draws = signs.map((entry, i) => {
    const x = (i % ATLAS_COLS) * SLOT_W;
    const y = Math.floor(i / ATLAS_COLS) * SLOT_H;
    if (entry.kind === "poster") {
      drawBoardFace(ctx, x, y, entry.name, entry.balance, entry.negative, entry.border);
      return { place: entry.place, usedW: POSTER_W, usedH: SLOT_H };
    }
    return { place: entry.sign, ...drawBoard(ctx, x, y, entry.sign) };
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  draws.forEach(({ place, usedW, usedH }, i) => {
    const { x, y, z, w, h } = place;
    positions.push(x - w / 2, y - h / 2, z, x + w / 2, y - h / 2, z, x + w / 2, y + h / 2, z, x - w / 2, y + h / 2, z);
    const sx = (i % ATLAS_COLS) * SLOT_W + (SLOT_W - usedW) / 2;
    const sy = Math.floor(i / ATLAS_COLS) * SLOT_H + (SLOT_H - usedH) / 2;
    const u0 = sx / canvas.width;
    const u1 = (sx + usedW) / canvas.width;
    // Canvas y runs down; the texture's v runs up (flipY).
    const v0 = 1 - (sy + usedH) / canvas.height;
    const v1 = 1 - sy / canvas.height;
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    const base = i * 4;
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const texture = new THREE.CanvasTexture(canvas);
  // Painted colours show as painted: the canvas outputs linear, like the mockup did.
  texture.colorSpace = THREE.NoColorSpace;
  // Signs are mostly seen at a slant; anisotropic filtering keeps the letters crisp.
  texture.anisotropy = anisotropy;
  return { geometry, texture };
}

export function SignMesh({ signs }: { signs: SignEntry[] }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const { geometry, texture } = useMemo(() => buildSigns(signs, gl.capabilities.getMaxAnisotropy()), [signs, gl]);
  useEffect(() => {
    invalidate();
    return () => {
      geometry.dispose();
      texture.dispose();
    };
  }, [geometry, texture, invalidate]);

  return (
    <mesh geometry={geometry} raycast={() => null}>
      {/* Unlit, so the signs stay bright at night — they read as lit signs then. */}
      <meshBasicMaterial map={texture} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}
