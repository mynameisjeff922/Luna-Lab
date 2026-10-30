import * as THREE from "three";
import { shade } from "@/lib/world";
import { B, Bb, ball, coneGeo, cyl, cylinderGeo, grp, put, rbox, rnd, scaled, sphereGeo, torusGeo, type Group } from "@/components/world/kit/core";
import { GLASS, GOLD, IRON, LAMP, WHITE } from "@/components/world/kit/parts";
import type { Stage } from "./stage";

// ── Scenery and containers shared by the levels ─────────────────────────────
// All in the kit's rounded style, standing at y = 0 of the group they're given.

export const INK = "#2f2f35";
export const SKIN = "#f6d0a8";
export const WOOD = "#b07a46";
export const WOOD_DARK = "#8a5a32";
export const CRATE = "#c89a5a";
export const RED = "#d8353a";
export const BLUE = "#3a78d4";
export const SUN = "#f7cf38";
export const STRAW = "#e6d27a";

export interface Outfit {
  top: string;
  legs: string;
  hair: string;
  cap?: string;
}

export const FOLK: Outfit[] = [
  { top: BLUE, legs: "#38415c", hair: "#5a3a22", cap: "#24488f" },
  { top: "#ef6f8e", legs: SKIN, hair: "#7a4a2a" },
  { top: "#4caf6a", legs: "#3d3d4a", hair: "#2f2a26" },
  { top: "#f2a43a", legs: "#5a4a3a", hair: "#3a2a1e" },
  { top: "#8e6ad8", legs: "#38415c", hair: "#c9a25a", cap: "#f4f2ea" },
  { top: WHITE, legs: "#3d3d4a", hair: "#2f2a26", cap: RED },
];

/** The ground slab with Money Town's soil edge and rock underneath; y = 0 is its top. */
export function diorama(stage: Stage, top = "#4b8139") {
  const { r, halfW, halfD } = stage;
  Bb(r, halfW * 2, 0.5, halfD * 2, top, 0, -0.5, 0, 0.15);
  Bb(r, halfW * 2 - 0.2, 1.1, halfD * 2 - 0.2, "#a8784a", 0, -1.6, 0, 0.06);
  Bb(r, halfW * 2 - 0.8, 0.6, halfD * 2 - 0.8, "#857f75", 0, -2.2, 0, 0.06);
}

/** A round little townsperson, as in Money Town: big head, short body. Faces +z, turned by `ry`. */
export function person(g: Group, x: number, z: number, ry: number, o: Outfit, k = 1.35) {
  const p = scaled(grp(g, x, 0, z, ry), k);
  for (const side of [-1, 1]) {
    Bb(p, 0.1, 0.27, 0.12, o.legs, side * 0.075, 0, 0, 0.04);
    Bb(p, 0.08, 0.26, 0.1, o.top, side * 0.19, 0.24, 0, 0.035);
  }
  Bb(p, 0.3, 0.3, 0.2, o.top, 0, 0.24, 0, 0.08);
  ball(p, 0.17, SKIN, 0, 0.67, 0, 12);
  ball(p, 0.175, o.cap ?? o.hair, 0, 0.72, -0.025, 12);
  if (o.cap) B(p, 0.26, 0.03, 0.14, o.cap, 0, 0.76, 0.16, 0.012);
  for (const side of [-1, 1]) ball(p, 0.02, INK, side * 0.07, 0.66, 0.158, 6);
}

/** A pigeon pecking about, pointing along `ry`. */
export function pigeon(g: Group, x: number, z: number, ry = 0) {
  const p = grp(g, x, 0, z, ry);
  for (const side of [-1, 1]) Bb(p, 0.02, 0.06, 0.02, "#e08a8a", 0, 0, side * 0.03, 0.005);
  ball(p, 0.085, "#9aa0ab", 0, 0.1, 0, 8);
  B(p, 0.1, 0.03, 0.08, "#6f7580", -0.12, 0.12, 0, 0.012);
  ball(p, 0.05, "#7a8190", 0.09, 0.17, 0, 8);
  B(p, 0.04, 0.015, 0.02, "#e0a030", 0.14, 0.17, 0, 0.005);
}

/** A market stall facing +z: a wooden counter under a striped canopy on four posts. Its counter top is at y = 0.81. */
export function stall(g: Group, cx: number, cz: number, canopy: readonly string[]) {
  Bb(g, 2.6, 0.75, 1.0, WOOD, cx, 0, cz, 0.04);
  for (const y of [0.08, 0.4]) Bb(g, 2.5, 0.07, 0.02, WOOD_DARK, cx, y, cz + 0.505, 0.008);
  Bb(g, 2.7, 0.06, 1.1, WOOD_DARK, cx, 0.75, cz, 0.02);
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.55, 0.55]) Bb(g, 0.09, 2.0, 0.09, WOOD_DARK, cx + sx, 0, cz + sz, 0.02);
  const n = 8;
  const w = 3.0 / n;
  for (let i = 0; i < n; i++) {
    const x = cx - 1.5 + w * (i + 0.5);
    const c = canopy[i % canopy.length];
    put(g, rbox(w, 0.05, 1.7, 0.012), c, x, 2.04, cz, 0.13);
    ball(g, w * 0.42, c, x, 1.9, cz + 0.84, 8);
  }
}

/** A tray of round fruit: a layer of twelve with six heaped on top. */
export function fruitTray(g: Group, cx: number, y: number, cz: number, color: string, size = 0.065) {
  Bb(g, 0.6, 0.06, 0.46, CRATE, cx, y, cz, 0.015);
  const seg = 7;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) ball(g, size, rnd() > 0.7 ? shade(color, -0.15) : color, cx - 0.21 + i * 0.14, y + 0.12, cz - 0.14 + j * 0.14, seg);
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) ball(g, size, shade(color, 0.08), cx - 0.14 + i * 0.14, y + 0.12 + size * 1.7, cz - 0.07 + j * 0.14, seg);
  }
}

/** A tin bucket with a bunch of flowers. Returns where each head sits, so one can be dressed. */
export function bucket(g: Group, cx: number, y: number, cz: number, head: string, faces?: string) {
  cyl(g, 0.17, 0.13, 0.28, "#aab2bc", cx, y, cz, 12);
  const heads: [number, number, number][] = [
    [-0.08, 0.32, -0.06],
    [0.08, 0.38, -0.05],
    [0, 0.45, 0.06],
    [-0.09, 0.4, 0.08],
    [0.09, 0.3, 0.09],
  ];
  return heads.map(([dx, h, dz]) => {
    const hx = cx + dx;
    const hz = cz + dz;
    const top = y + 0.2 + h;
    cyl(g, 0.012, 0.012, h, "#3a8a3a", hx, y + 0.2, hz, 5);
    put(g, cylinderGeo(0.07, 0.05, 0.04, 10), head, hx, top + 0.02, hz);
    if (faces) put(g, cylinderGeo(0.032, 0.032, 0.012, 8), faces, hx, top + 0.045, hz);
    else ball(g, 0.025, shade(head, 0.4), hx, top + 0.045, hz, 6);
    return new THREE.Vector3(hx, top + 0.05, hz);
  });
}

/** A teddy bear sitting facing +z; `bow` ties a ribbon round its neck. */
export function teddy(g: Group, x: number, y: number, z: number, fur: string, bow?: string) {
  const light = shade(fur, 0.35);
  for (const s of [-1, 1]) {
    ball(g, 0.05, fur, x + s * 0.07, y + 0.05, z + 0.08, 8);
    ball(g, 0.042, fur, x + s * 0.12, y + 0.14, z + 0.01, 8);
    ball(g, 0.04, fur, x + s * 0.08, y + 0.37, z, 8);
    ball(g, 0.012, INK, x + s * 0.04, y + 0.3, z + 0.085, 5);
  }
  ball(g, 0.1, fur, x, y + 0.1, z, 10);
  ball(g, 0.055, light, x, y + 0.1, z + 0.06, 8);
  ball(g, 0.09, fur, x, y + 0.28, z, 10);
  ball(g, 0.038, light, x, y + 0.26, z + 0.07, 7);
  ball(g, 0.012, INK, x, y + 0.27, z + 0.105, 5);
  if (bow) {
    for (const s of [-1, 1]) B(g, 0.06, 0.05, 0.02, bow, x + s * 0.04, y + 0.19, z + 0.09, 0.012);
    ball(g, 0.02, shade(bow, -0.2), x, y + 0.19, z + 0.1, 6);
  }
}

/** A cup with a handle on +x, on a saucer unless `saucer` is false. */
export function cup(g: Group, x: number, y: number, z: number, color: string, saucer = true, k = 1) {
  if (saucer) cyl(g, 0.08, 0.06, 0.012, WHITE, x, y, z, 12);
  const base = y + (saucer ? 0.012 : 0);
  cyl(g, 0.048 * k, 0.04 * k, 0.1 * k, color, x, base, z, 10);
  cyl(g, 0.038 * k, 0.038 * k, 0.004, "#6b4226", x, base + 0.1 * k, z, 10);
  put(g, torusGeo(0.028 * k, 0.008 * k, 5, 10), color, x + 0.056 * k, base + 0.05 * k, z);
}

/** A paper lantern: a lit core between coloured bands. `lit` false is plain paper, which keeps its true colour at night. */
export function lantern(g: Group, x: number, y: number, z: number, color: string, k = 1, lit = true) {
  if (lit) {
    put(g, sphereGeo(0.1 * k, 10), LAMP, x, y, z, 0, 0, 0, 2);
    for (const dy of [-0.075, 0, 0.075]) put(g, torusGeo(dy === 0 ? 0.102 * k : 0.07 * k, 0.012 * k, 5, 12), color, x, y + dy * k, z, Math.PI / 2);
  } else {
    ball(g, 0.11 * k, color, x, y, z, 10);
  }
  put(g, cylinderGeo(0.05 * k, 0.05 * k, 0.03, 8), IRON, x, y + 0.11 * k, z);
  put(g, cylinderGeo(0.05 * k, 0.05 * k, 0.03, 8), color, x, y - 0.11 * k, z);
}

/** A straight string between two points with lanterns hung along it. */
export function lanternString(g: Group, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colors: readonly string[], n = 7) {
  const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  const line = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), line);
  const e = new THREE.Euler().setFromQuaternion(q);
  put(g, cylinderGeo(0.008, 0.008, len, 4), "#e8e2d6", (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, e.x, e.y, e.z);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    lantern(g, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 0.16, z0 + (z1 - z0) * t, colors[i % colors.length]);
  }
}

// ── Containers ──────────────────────────────────────────────────────────────

/** A hollow wooden crate with a lid hinged at the back. Fill it through `fill`, which gets the container's index. */
export function crateBox(stage: Stage, x: number, y: number, z: number, name = "crate", fill?: (inside: number, body: Group) => void) {
  const c = stage.container(name);
  const s = 0.62;
  const h = 0.48;
  Bb(c.body, s, 0.05, s, shade(CRATE, -0.2), x, y, z, 0.01);
  for (const side of [-1, 1]) {
    Bb(c.body, s, h, 0.06, CRATE, x, y, z + (side * (s - 0.06)) / 2, 0.012);
    Bb(c.body, 0.06, h, s - 0.1, CRATE, x + (side * (s - 0.06)) / 2, y, z, 0.012);
  }
  Bb(c.body, s + 0.02, 0.07, 0.02, shade(CRATE, -0.3), x, y + 0.2, z + s / 2, 0.006);
  const lid = c.part(x, y + h, z - s / 2, { rx: -1.75 });
  Bb(lid, s + 0.04, 0.05, s + 0.04, shade(CRATE, 0.12), 0, 0, s / 2, 0.012);
  Bb(lid, s - 0.1, 0.012, 0.06, shade(CRATE, -0.25), 0, 0.05, s / 2, 0.003);
  fill?.(c.index, c.body);
  return c.index;
}

/** A hollow bin with a lid hinged at the back. */
export function binBox(stage: Stage, x: number, y: number, z: number, name: string, color: string, fill?: (inside: number, body: Group) => void) {
  const c = stage.container(name);
  const s = 0.62;
  const h = 0.8;
  Bb(c.body, s, 0.05, s, shade(color, -0.3), x, y, z, 0.01);
  for (const side of [-1, 1]) {
    Bb(c.body, s, h, 0.06, color, x, y, z + (side * (s - 0.06)) / 2, 0.015);
    Bb(c.body, 0.06, h, s - 0.1, color, x + (side * (s - 0.06)) / 2, y, z, 0.015);
  }
  Bb(c.body, s * 0.6, 0.12, 0.02, WHITE, x, y + 0.55, z + s / 2, 0.005);
  const lid = c.part(x, y + h, z - s / 2 - 0.02, { rx: -1.8 });
  Bb(lid, s + 0.05, 0.06, s + 0.05, shade(color, 0.15), 0, 0, s / 2 + 0.02, 0.02);
  fill?.(c.index, c.body);
  return c.index;
}

/** A sea chest with a rounded lid hinged at the back. */
export function chestBox(stage: Stage, x: number, y: number, z: number, name: string, fill?: (inside: number) => void) {
  const c = stage.container(name);
  const w = 0.8;
  const d = 0.5;
  const h = 0.3;
  const wood = "#8a5530";
  Bb(c.body, w, 0.04, d, shade(wood, -0.25), x, y, z, 0.01);
  for (const side of [-1, 1]) {
    Bb(c.body, w, h, 0.05, wood, x, y, z + (side * (d - 0.05)) / 2, 0.012);
    Bb(c.body, 0.05, h, d - 0.1, wood, x + (side * (w - 0.05)) / 2, y, z, 0.012);
  }
  for (const side of [-1, 1]) Bb(c.body, 0.06, h + 0.01, d + 0.02, GOLD, x + side * 0.26, y, z, 0.008);
  const lid = c.part(x, y + h, z - d / 2, { rx: -1.7 });
  put(lid, cylinderGeo(d / 2, d / 2, w, 14, 0, Math.PI), shade(wood, 0.1), 0, 0, d / 2, 0, 0, Math.PI / 2);
  for (const side of [-1, 1]) put(lid, cylinderGeo(d / 2 + 0.008, d / 2 + 0.008, 0.06, 14, 0, Math.PI), GOLD, side * 0.26, 0, d / 2, 0, 0, Math.PI / 2);
  fill?.(c.index);
  return c.index;
}

/** A barrel of staves with a loose lid that tips off to the side. */
export function barrelBox(stage: Stage, x: number, y: number, z: number, name: string, fill?: (inside: number) => void) {
  const c = stage.container(name);
  const r = 0.3;
  const h = 0.72;
  put(c.body, cylinderGeo(r, r, 0.04, 14), shade(WOOD, -0.25), x, y + 0.02, z);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    put(c.body, rbox(0.17, h, 0.05, 0.012), i % 2 ? WOOD : shade(WOOD, -0.08), x + Math.sin(a) * r, y + h / 2, z + Math.cos(a) * r, 0, a);
  }
  for (const hy of [0.14, 0.58]) put(c.body, torusGeo(r + 0.03, 0.016, 5, 20), "#4a4a4a", x, y + hy, z, Math.PI / 2);
  const lid = c.part(x + r, y + h + 0.02, z, { rz: -2.6, dy: -0.1 });
  put(lid, cylinderGeo(r + 0.02, r + 0.02, 0.04, 16), shade(WOOD, 0.15), -r, 0, 0);
  Bb(lid, 0.06, 0.02, r * 1.2, WOOD_DARK, -r, 0.02, 0, 0.005);
  fill?.(c.index);
  return c.index;
}

/** A patch of tall grass that parts and flattens when tapped. `fill` puts something in the middle of it. */
export function grassPatch(stage: Stage, cx: number, y: number, cz: number, cols: number, rows: number, fill?: (inside: number) => void) {
  const c = stage.container("tall grass");
  const blades = c.part(cx, y, cz, { sx: 1.45, sz: 1.45, sy: 0.3 });
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const h = 0.5 + rnd() * 0.16;
      const dx = (i - (cols - 1) / 2) * 0.17 + (rnd() - 0.5) * 0.05;
      const dz = (j - (rows - 1) / 2) * 0.17 + (rnd() - 0.5) * 0.05;
      put(blades, coneGeo(0.1, h, 5), rnd() > 0.5 ? "#2f8a3e" : "#3c9a46", dx, h / 2, dz);
    }
  }
  fill?.(c.index);
  return c.index;
}

// ── Small things used as scenery too ────────────────────────────────────────

export function watchModel(g: Group, x: number, y: number, z: number, strap: string, face: string) {
  Bb(g, 0.07, 0.022, 0.34, strap, x, y, z, 0.006);
  put(g, cylinderGeo(0.07, 0.07, 0.03, 14), face, x, y + 0.035, z);
  put(g, cylinderGeo(0.052, 0.052, 0.034, 12), WHITE, x, y + 0.04, z);
}

export function sack(g: Group, x: number, z: number) {
  ball(g, 0.2, "#c8a874", x, 0.2, z, 9);
  Bb(g, 0.14, 0.1, 0.12, "#b8965e", x, 0.36, z, 0.03);
}

export function lifebuoyStand(g: Group, x: number, z: number) {
  Bb(g, 0.08, 1.1, 0.08, WOOD_DARK, x, 0, z, 0.02);
  for (let q = 0; q < 4; q++) put(g, torusGeo(0.2, 0.06, 6, 6, Math.PI / 2), q % 2 ? WHITE : "#e0483c", x, 0.8, z + 0.07, 0, 0, (q * Math.PI) / 2);
}

export function bollard(g: Group, x: number, z: number, y = 0) {
  cyl(g, 0.12, 0.14, 0.34, IRON, x, y, z, 10);
  cyl(g, 0.17, 0.17, 0.05, IRON, x, y + 0.34, z, 10);
}

export { GLASS };
