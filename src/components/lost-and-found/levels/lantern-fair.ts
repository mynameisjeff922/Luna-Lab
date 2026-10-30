import { shade } from "@/lib/world";
import type { LevelInfo } from "@/lib/lost-and-found";
import { B, Bb, ball, coneGeo, cyl, cylinderGeo, grp, put, rbox, rnd, seed, torusGeo, type Group } from "@/components/world/kit/core";
import { GOLD, IRON, WHITE, bench, flowers, lampPost, pot, tallGrass, tree } from "@/components/world/kit/parts";
import {
  BLUE,
  FOLK,
  INK,
  RED,
  SKIN,
  SUN,
  WOOD,
  WOOD_DARK,
  barrelBox,
  chestBox,
  crateBox,
  diorama,
  lantern,
  lanternString,
  person,
  sack,
  stall,
  teddy,
} from "./props";
import { Stage } from "./stage";

const GROUND = "#3f7033";
const PAVING = "#c9b88e";
const LIGHTS = ["#e8443a", "#f2c14e"];
const CANVAS = ["#c9473a", "#f4ead2"];

/** The big wheel, facing +z: two rings on an A-frame, eight gondolas hanging level. Returns where each gondola's seat is. */
const WHEEL_Y = 5.2;
const WHEEL_R = 3.8;
const GONDOLAS = 8;
function bigWheel(g: Group, cx: number, cz: number) {
  for (const side of [-1, 1]) {
    const z = cz + side * 0.55;
    put(g, torusGeo(WHEEL_R, 0.07, 6, 48), "#e8e2d6", cx, WHEEL_Y, z);
    for (let i = 0; i < GONDOLAS; i++) {
      const a = (i / GONDOLAS) * Math.PI * 2;
      put(g, rbox(WHEEL_R, 0.05, 0.05, 0.012), "#c9ccd2", cx + (Math.cos(a) * WHEEL_R) / 2, WHEEL_Y + (Math.sin(a) * WHEEL_R) / 2, z, 0, 0, a);
    }
    // The A-frame.
    for (const lean of [-1, 1]) {
      const len = Math.hypot(WHEEL_Y, 2.1);
      put(g, rbox(0.16, len, 0.16, 0.03), "#5a4a6a", cx + lean * 1.05, WHEEL_Y / 2, z + side * 0.25, 0, 0, lean * Math.atan2(2.1, WHEEL_Y));
    }
  }
  put(g, cylinderGeo(0.18, 0.18, 1.6, 14), GOLD, cx, WHEEL_Y, cz, Math.PI / 2);
  const seats: [number, number][] = [];
  for (let i = 0; i < GONDOLAS; i++) {
    const a = (i / GONDOLAS) * Math.PI * 2;
    const x = cx + Math.cos(a) * WHEEL_R;
    const y = WHEEL_Y + Math.sin(a) * WHEEL_R;
    put(g, cylinderGeo(0.035, 0.035, 1.16, 8), "#c9ccd2", x, y, cz, Math.PI / 2);
    const c = i === 1 ? "#3f9a5a" : [RED, BLUE, SUN, "#8e6ad8"][i % 4];
    cyl(g, 0.42, 0.32, 0.36, c, x, y - 0.72, cz, 16);
    for (const side of [-1, 1]) Bb(g, 0.03, 0.4, 0.03, "#c9ccd2", x + side * 0.28, y - 0.38, cz, 0.006);
    put(g, cylinderGeo(0.34, 0.34, 0.03, 14), shade(c, -0.3), x, y - 0.33, cz);
    // Bulbs round the rim.
    lantern(g, cx + Math.cos(a + 0.39) * (WHEEL_R + 0.1), WHEEL_Y + Math.sin(a + 0.39) * (WHEEL_R + 0.1), cz + 0.6, LIGHTS[i % 2], 0.7);
    seats.push([x, y - 0.32]);
  }
  return seats;
}

/** A carousel horse facing +x from its own pole, in a coat colour. Saddle at y = 0.86. */
function horse(g: Group, x: number, z: number, a: number, coat: string) {
  const o = grp(g, x, 0, z, a);
  Bb(o, 0.03, 2.2, 0.03, GOLD, 0, 0, 0, 0.006);
  put(o, rbox(0.62, 0.24, 0.2, 0.08), coat, 0, 0.72, 0);
  put(o, rbox(0.14, 0.36, 0.14, 0.05), coat, 0.3, 0.96, 0, 0, 0, -0.3);
  put(o, rbox(0.26, 0.14, 0.13, 0.05), coat, 0.42, 1.14, 0);
  B(o, 0.2, 0.05, 0.24, RED, -0.02, 0.86, 0, 0.012);
  for (const dx of [-0.22, 0.22]) for (const dz of [-0.07, 0.07]) Bb(o, 0.06, 0.32, 0.06, coat, dx, 0.32, dz, 0.015);
}

const CAROUSEL_SPOTS = 6;
function carousel(g: Group, cx: number, cz: number, blackAt: number) {
  cyl(g, 2.4, 2.5, 0.28, "#7a4a6a", cx, 0, cz, 28);
  cyl(g, 0.36, 0.42, 2.5, "#e8c77a", cx, 0.28, cz, 14);
  for (let k = 0; k < 16; k++) {
    put(g, coneGeo(2.75, 1.0, 16, true, (k * Math.PI) / 8, Math.PI / 8), CANVAS[k % 2], cx, 3.2, cz);
  }
  ball(g, 0.14, GOLD, cx, 3.74, cz, 8);
  cyl(g, 2.75, 2.75, 0.14, GOLD, cx, 2.6, cz, 28);
  for (let i = 0; i < CAROUSEL_SPOTS; i++) {
    const a = (i / CAROUSEL_SPOTS) * Math.PI * 2;
    horse(grp(g, 0, 0.28, 0), cx + Math.cos(a) * 1.75, cz + Math.sin(a) * 1.75, -a + Math.PI / 2, i === blackAt ? "#26262c" : "#f4f0e6");
    lantern(g, cx + Math.cos(a + 0.5) * 2.7, 2.42, cz + Math.sin(a + 0.5) * 2.7, LIGHTS[i % 2], 0.8);
  }
}

/**
 * The big top: a ring of canvas panels round an open floor, a striped cone
 * on top. The gap at the front is the door, which is a flap of its own.
 */
const TENT_R = 2.7;
function bigTent(g: Group, cx: number, cz: number) {
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // i = 0 faces +z; three panels there are the doorway.
    if (i <= 1 || i === n - 1) continue;
    put(g, rbox(0.68, 1.9, 0.05, 0.012), CANVAS[i % 2], cx + Math.sin(a) * TENT_R, 0.95, cz + Math.cos(a) * TENT_R, 0, a);
  }
  B(g, 2.0, 0.3, 0.05, CANVAS[0], cx, 1.78, cz + TENT_R, 0.012);
  for (let k = 0; k < 20; k++) put(g, coneGeo(3.1, 1.9, 20, true, (k * Math.PI) / 10, Math.PI / 10), CANVAS[k % 2], cx, 2.85, cz);
  cyl(g, 0.03, 0.03, 0.6, IRON, cx, 3.75, cz, 6);
  put(g, coneGeo(0.14, 0.3, 3), RED, cx + 0.14, 4.2, cz, 0, 0, -Math.PI / 2);
  Bb(g, 5.2, 0.02, 5.2, "#7a6a4a", cx, 0, cz, 0.005);
}

/** A toffee apple on a stick, stood on a tray. */
function apple(g: Group, x: number, y: number, z: number, c: string) {
  cyl(g, 0.008, 0.008, 0.16, "#e8e2d6", x, y + 0.14, z, 5);
  ball(g, 0.075, c, x, y + 0.08, z, 9);
}

function fan(g: Group, x: number, y: number, z: number, c: string) {
  const o = grp(g, x, y, z);
  for (let k = 0; k < 7; k++) {
    const a = -0.9 + (k / 6) * 1.8;
    put(o, rbox(0.06, 0.26, 0.012, 0.002), k % 2 ? c : shade(c, 0.2), Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0, 0, 0, -a);
  }
  Bb(o, 0.03, 0.08, 0.012, WOOD_DARK, 0, -0.06, 0, 0.004);
}

function mask(g: Group, x: number, y: number, z: number, c: string, accent: string) {
  put(g, cylinderGeo(0.14, 0.14, 0.03, 14), c, x, y, z, Math.PI / 2);
  for (const side of [-1, 1]) ball(g, 0.022, INK, x + side * 0.055, y + 0.02, z + 0.02, 6);
  B(g, 0.09, 0.02, 0.012, accent, x, y - 0.06, z + 0.02, 0.004);
}

/** The band's stage: boards, a back wall, speakers and a kit. */
function bandstand(g: Group, cx: number, cz: number) {
  Bb(g, 5, 0.5, 3, WOOD_DARK, cx, 0, cz, 0.04);
  Bb(g, 5, 2.4, 0.12, "#3a2f55", cx, 0.5, cz - 1.45, 0.03);
  for (const side of [-1, 1]) {
    Bb(g, 0.1, 3.2, 0.1, IRON, cx + side * 2.45, 0, cz + 1.4, 0.02);
    Bb(g, 0.1, 3.2, 0.1, IRON, cx + side * 2.45, 0, cz - 1.4, 0.02);
    Bb(g, 0.5, 0.8, 0.4, INK, cx + side * 2.0, 0.5, cz + 0.6, 0.03);
    put(g, cylinderGeo(0.14, 0.14, 0.02, 12), "#55585f", cx + side * 2.0, 1.0, cz + 0.81, Math.PI / 2);
  }
  B(g, 5, 0.1, 0.1, IRON, cx, 3.2, cz + 1.4, 0.02);
  lanternString(g, cx - 2.4, 3.1, cz + 1.4, cx + 2.4, 3.1, cz + 1.4, LIGHTS, 6);
  cyl(g, 0.28, 0.28, 0.3, "#c9473a", cx - 0.5, 0.5, cz - 0.4, 14);
  cyl(g, 0.2, 0.2, 0.24, "#c9473a", cx + 0.3, 0.72, cz - 0.4, 14);
  cyl(g, 0.02, 0.02, 1.0, IRON, cx + 0.9, 0.5, cz + 0.3, 6);
  ball(g, 0.05, "#55585f", cx + 0.9, 1.54, cz + 0.3, 6);
}

export function lanternFair(info: LevelInfo) {
  seed(37);
  const s = new Stage(info, 14, 13);
  const { r, g } = s;

  diorama(s, GROUND);
  // Paved walks across the fair.
  Bb(r, 22, 0.06, 19, PAVING, 0, 0, 0.5, 0.012);
  for (let i = 0; i < 80; i++) B(g, 0.09, 0.006, 0.09, shade(PAVING, -0.14), -10.6 + rnd() * 21, 0.004, -8.6 + rnd() * 18, 0.001);

  // ── The big wheel, at the back ──
  const seats = bigWheel(g, 0, -8);
  {
    const [x, y] = seats[1];
    const it = grp(s.item("rabbit"), x, 0.06 + y, -8);
    ball(it, 0.09, "#f2e6e0", 0, 0.1, 0, 10);
    ball(it, 0.075, "#f2e6e0", 0, 0.24, 0.01, 10);
    for (const side of [-1, 1]) {
      Bb(it, 0.04, 0.17, 0.02, "#f2e6e0", side * 0.04, 0.3, 0, 0.012);
      ball(it, 0.01, INK, side * 0.03, 0.25, 0.08, 4);
    }
  }

  // ── The carousel: the black horse wears the locket ──
  const blackAt = 2;
  carousel(g, -7.2, 1.2, blackAt);
  {
    const a = (blackAt / CAROUSEL_SPOTS) * Math.PI * 2;
    const it = grp(s.item("locket"), -7.2 + Math.cos(a) * 1.75, 0.06 + 0.28 + 0.92, 1.2 + Math.sin(a) * 1.75);
    put(it, torusGeo(0.05, 0.007, 5, 12), "#e8ecf2", 0, 0.05, 0.05, Math.PI / 2);
    put(it, cylinderGeo(0.04, 0.04, 0.016, 12), "#c9d0da", 0, 0.02, 0.05);
  }

  // ── The big top, with its flap and the drum inside ──
  bigTent(g, 7.6, -5.2);
  {
    const c = s.container("tent flap");
    const flap = c.part(7.6 - 0.9, 0.06, -5.2 + TENT_R + 0.03, { ry: -1.9 });
    for (let i = 0; i < 4; i++) Bb(flap, 0.45, 1.64, 0.04, CANVAS[i % 2], 0.225 + i * 0.45, 0, 0, 0.01);
    cyl(r, 0.5, 0.5, 0.42, "#c9473a", 7.4, 0.06, -6.0, 18);
    put(r, cylinderGeo(0.52, 0.52, 0.04, 18), "#f2c14e", 7.4, 0.28, -6.0);
    cyl(r, 0.46, 0.46, 0.02, "#f4ead2", 7.4, 0.48, -6.0, 18);
    Bb(r, 0.5, 0.8, 0.4, WOOD, 6.1, 0.06, -6.6, 0.03);
    Bb(r, 0.5, 0.5, 0.4, WOOD, 9.0, 0.06, -6.4, 0.03);
    const it = grp(s.item("drumstick", c.index), 8.0, 0.1, -4.6);
    put(it, cylinderGeo(0.02, 0.012, 0.56, 8), "#e0c088", 0, 0, 0, Math.PI / 2, 0, 0.5);
    ball(it, 0.024, "#e0c088", 0.13, 0, 0.24, 6);
  }
  {
    // Kicked off behind the tent.
    const it = grp(s.item("shoe"), 7.9, 0.06, -8.25);
    Bb(it, 0.12, 0.08, 0.26, "#d8353a", 0, 0, 0, 0.04);
    Bb(it, 0.12, 0.06, 0.13, "#d8353a", 0, 0.07, -0.05, 0.03);
    B(it, 0.1, 0.012, 0.03, WHITE, 0, 0.08, 0.05, 0.003);
  }

  // ── The bandstand, with a bench beside it ──
  bandstand(g, -7, -6.4);
  bench(g, -3.7, -5.0, -0.5);
  {
    const it = grp(s.item("stub"), -3.7, 0.075, -5.0);
    put(it, rbox(0.22, 0.012, 0.12, 0.002), GOLD, 0, 0, 0, 0, 0.5);
    put(it, rbox(0.14, 0.014, 0.05, 0.002), "#fff0b0", 0, 0, 0, 0, 0.5);
  }

  // ── Stalls ──
  const counter = 0.81;

  // Masks, on a board at the back of the stall: one has pointed ears.
  stall(g, -1.8, 5.8, ["#5a4a8a", SUN]);
  B(g, 2.5, 0.92, 0.05, "#3a2f55", -1.8, 1.35, 5.28, 0.015);
  const masks: [number, number, string, string][] = [
    [-2.8, 1.62, "#f4f0e6", RED], [-2.3, 1.62, "#e8443a", SUN], [-1.8, 1.62, "#3a78d4", WHITE], [-1.3, 1.62, "#f4f0e6", BLUE], [-0.8, 1.62, "#4caf6a", WHITE],
    [-2.8, 1.12, "#f2a43a", INK], [-2.3, 1.12, "#f4f0e6", "#4caf6a"], [-1.3, 1.12, "#e8443a", WHITE], [-0.8, 1.12, "#8e6ad8", SUN],
  ];
  for (const [x, y, c, accent] of masks) mask(g, x, y, 5.33, c, accent);
  {
    const it = grp(s.item("mask"), -1.8, 0.06 + 1.12, 5.33);
    mask(it, 0, 0, 0, "#f08a3c", WHITE);
    for (const side of [-1, 1]) put(it, coneGeo(0.06, 0.15, 4), "#f08a3c", side * 0.09, 0.16, 0);
    put(it, coneGeo(0.05, 0.09, 4), WHITE, 0, -0.06, 0.04, Math.PI / 2);
  }

  // Sweets: a tray of toffee apples, one green.
  stall(g, 3.0, 5.8, ["#e87ba4", WHITE]);
  Bb(g, 2.3, 0.05, 0.8, "#e8dcc0", 3.0, counter, 5.7, 0.015);
  for (let i = 0; i < 24; i++) {
    if (i === 16) continue;
    apple(g, 2.0 + (i % 6) * 0.38, counter + 0.05, 5.45 + Math.floor(i / 6) * 0.17, "#c9262e");
  }
  apple(s.item("apple"), 2.0 + (16 % 6) * 0.38, 0.06 + counter + 0.05, 5.45 + Math.floor(16 / 6) * 0.17, "#6cc04a");
  for (const x of [1.95, 4.05]) cyl(g, 0.12, 0.1, 0.3, WHITE, x, counter + 0.05, 6.1, 10);

  // Souvenirs: fans on a board, all red bar one.
  stall(g, 8.3, 2.4, [RED, GOLD]);
  B(g, 2.5, 0.92, 0.05, "#2f2a26", 8.3, 1.35, 1.88, 0.015);
  for (let i = 0; i < 12; i++) {
    const x = 7.2 + (i % 6) * 0.44;
    const y = 1.08 + Math.floor(i / 6) * 0.46;
    if (i === 8) fan(s.item("fan"), x, 0.06 + y, 1.94, "#3a78d4");
    else fan(g, x, y, 1.94, i % 2 ? "#e8443a" : "#c9262e");
  }
  for (let i = 0; i < 5; i++) cyl(g, 0.05, 0.06, 0.26, ["#f4f0e6", RED, SUN, BLUE, "#4caf6a"][i], 7.4 + i * 0.45, counter, 2.4, 10);

  // Ring toss: bottles to throw at, plush prizes above, the crate beside it.
  stall(g, -1.5, -0.8, ["#3a9a5a", SUN]);
  for (let i = 0; i < 16; i++) {
    const c = ["#5ab06a", "#8a5a32", "#bfe6ff", "#5ab06a"][i % 4];
    const x = -2.5 + (i % 8) * 0.28;
    const z = -1.1 + Math.floor(i / 8) * 0.3;
    cyl(g, 0.04, 0.05, 0.2, c, x, counter, z, 8);
    cyl(g, 0.015, 0.03, 0.08, c, x, counter + 0.2, z, 6);
  }
  for (const [x, c] of [[-2.6, "#9a6a3a"], [-1.9, "#f2c4d0"], [-1.2, "#a8c8e8"], [-0.5, "#f2e6c0"]] as const) {
    teddy(g, x, 1.5, -1.3, c);
  }
  B(g, 2.6, 0.04, 0.1, WOOD_DARK, -1.5, 1.48, -1.3, 0.01);
  crateBox(s, 0.3, 0.06, -0.5, "prize crate", (inside, body) => {
    for (let i = 0; i < 5; i++) ball(body, 0.08, ["#f2c4d0", "#a8c8e8", SUN, "#c8e8a8", WHITE][i], 0.16 + (i % 3) * 0.14, 0.14, -0.66 + Math.floor(i / 3) * 0.26, 7);
    const it = grp(s.item("bracelet", inside), 0.32, 0.17, -0.42);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ball(it, 0.018, "#f4f0ea", Math.cos(a) * 0.075, 0, Math.sin(a) * 0.075, 6);
    }
  });

  // ── The ticket booth, by the way in ──
  {
    const x = 8.4;
    const z = 8.4;
    const booth = grp(g, x, 0, z);
    Bb(booth, 2.0, 0.08, 1.6, WOOD_DARK, 0, 0, 0, 0.02);
    Bb(booth, 2.0, 2.0, 0.06, CANVAS[1], 0, 0.08, -0.77, 0.015);
    for (const side of [-1, 1]) Bb(booth, 0.06, 2.0, 1.6, CANVAS[1], side * 0.97, 0.08, 0, 0.015);
    Bb(booth, 2.0, 0.8, 0.06, CANVAS[0], 0, 0.08, 0.77, 0.015);
    Bb(booth, 2.1, 0.05, 0.62, WOOD, 0, 0.9, 0.6, 0.012);
    Bb(booth, 1.4, 0.05, 0.4, WOOD, 0, 1.0, -0.56, 0.012);
    put(booth, rbox(2.5, 0.08, 1.2, 0.02), CANVAS[0], 0, 2.42, 0.44, 0.42);
    put(booth, rbox(2.5, 0.08, 1.2, 0.02), CANVAS[1], 0, 2.42, -0.44, -0.42);
    lantern(booth, 0, 1.92, 0.92, LIGHTS[1]);
    s.board(x, 2.12, z + 0.84, 1.3, 0.28, "TICKETS", "#3a2f55", SUN, GOLD);
    chestBox(s, x + 0.4, 0.06 + 0.95, z + 0.6, "cash box", (inside) => {
      const it = grp(s.item("pocketwatch", inside), x + 0.4, 0.06 + 1.01, z + 0.6);
      cyl(it, 0.08, 0.08, 0.03, "#c9ccd2", 0, 0, 0, 14);
      cyl(it, 0.06, 0.06, 0.034, WHITE, 0, 0, 0, 14);
      put(it, torusGeo(0.02, 0.006, 5, 8), "#c9ccd2", 0, 0.015, 0.1, Math.PI / 2);
    });
  }

  // ── Lanterns on strings over the walks, on tall poles ──
  const pole = (x: number, z: number) => {
    Bb(g, 0.12, 3.8, 0.12, WOOD_DARK, x, 0, z, 0.03);
    Bb(g, 0.3, 0.12, 0.3, IRON, x, 0, z, 0.02);
  };
  const posts: [number, number][] = [[-10.4, 8.6], [-3.6, 8.6], [5.0, 8.6], [10.6, 5.4], [-10.4, -2.8], [-3.4, 2.6], [4.2, 0.2], [10.6, -1.4]];
  posts.forEach(([x, z]) => pole(x, z));
  const string = (a: number, b: number, n = 8) => lanternString(g, posts[a][0], 3.7, posts[a][1], posts[b][0], 3.7, posts[b][1], LIGHTS, n);
  string(0, 1);
  string(1, 2);
  string(2, 3);
  string(0, 4);
  string(5, 6);
  string(6, 7);
  string(1, 5);
  string(2, 6);
  string(3, 7);
  // The odd one out, hung higher than the rest from a pole of its own.
  Bb(g, 0.1, 4.7, 0.1, WOOD_DARK, -0.4, 0, 3.0, 0.03);
  B(g, 0.8, 0.05, 0.05, WOOD_DARK, -0.1, 4.68, 3.0, 0.01);
  lantern(s.item("lantern"), 0.2, 0.06 + 4.4, 3.0, "#4a9bff", 1.2, false);

  // ── Trees, one much taller than the rest, with the balloon caught in it ──
  tree(r, -11.6, -10.4, 2.1);
  {
    const it = grp(s.item("balloon"), -11.0, 4.1, -9.75);
    ball(it, 0.2, "#e8443a", 0, 0.2, 0, 12);
    put(it, coneGeo(0.04, 0.06, 6), "#c9262e", 0, -0.02, 0, Math.PI);
    cyl(it, 0.005, 0.005, 0.5, "#f4f2ea", 0, -0.54, 0, 4);
  }
  for (const [x, z, k] of [[-12.2, -5.0, 1.1], [-12.6, 2.0, 1.2], [-12.3, 7.0, 1.2], [12.3, -9.8, 1.2], [12.6, -3.5, 1.1], [12.4, 3.0, 1.2], [12.3, 10.6, 1.1], [-5.0, 11.4, 1.0], [3.6, 11.6, 1.0]] as const) {
    tree(r, x, z, k, 10);
    lantern(r, x + 0.5, 1.2, z + 0.5, LIGHTS[Math.round(x + z) & 1 ? 1 : 0]);
  }
  for (let x = -13; x <= 13; x += 1.5) tree(r, x, -12.2 + rnd() * 0.2, 1.0 + rnd() * 0.2, 9);
  for (const [x, z] of [[-11.8, -7.6], [12.4, -6.8], [12.0, 7.6], [-11.8, 10.4], [0.4, 11.6], [-8.6, 11.4]]) flowers(r, x, z, 6);
  for (const [x, z] of [[-12.8, -2.6], [12.8, 0.4], [-2.0, 11.8], [7.0, 11.6]]) tallGrass(r, x, z);

  // ── Odds and ends ──
  for (const [x, z] of [[-3.0, 7.6], [5.2, 7.6], [0.2, 2.2], [5.6, -0.9]]) sack(g, x, z);
  barrelBox(s, 5.8, 0.06, 1.0, "barrel", (inside) => s.coin(5.8, 0.12, 1.0, inside));
  s.coin(-7.2 - 0.3, 0.06 + 2.75, 1.2 + 2.68);
  s.coin(-4.8, 0.06 + 0.52, -5.2);
  lampPost(g, -10.6, -9.0);
  lampPost(g, 3.6, -9.6);
  lampPost(g, 10.6, 9.6);
  pot(g, -4.6, -8.2);
  pot(g, -9.8, -8.2);

  // ── Townsfolk ──
  const q = Math.PI / 2;
  person(g, -1.8, 4.7, 0, FOLK[4]);
  person(g, -1.4, 7.1, Math.PI, FOLK[0]);
  person(g, -2.4, 7.2, Math.PI, FOLK[1], 1.0);
  person(g, 3.0, 4.7, 0, FOLK[1]);
  person(g, 3.4, 7.1, Math.PI, FOLK[5]);
  person(g, 8.3, 1.3, 0, FOLK[3]);
  person(g, 8.8, 3.7, Math.PI, FOLK[2]);
  person(g, -1.5, -1.9, 0, FOLK[5]);
  person(g, -1.0, 0.6, Math.PI, FOLK[3]);
  person(g, -2.2, 0.7, Math.PI, FOLK[0], 1.0);
  person(g, 8.4, 8.4, 0, { top: "#3a2f55", legs: INK, hair: "#c9ccd2" });
  person(g, 8.0, 10.0, Math.PI, FOLK[4]);
  person(g, 1.8, -3.0, 2.6, FOLK[2]);
  person(g, -0.6, -3.4, 0.4, FOLK[1], 1.0);
  person(g, -3.8, 2.0, -q, FOLK[0]);
  person(g, -6.5, -6.4, 0, { top: "#c9473a", legs: INK, hair: "#2f2a26" });
  person(grp(g, 0, 0.5, 0), -7.5, -6.8, 0.2, { top: "#4caf6a", legs: INK, hair: SKIN });

  return s.finish();
}
