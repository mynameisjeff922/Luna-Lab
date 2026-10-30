import { G, shopLayout, shade } from "@/lib/world";
import type { LevelInfo } from "@/lib/lost-and-found";
import { B, Bb, ball, coneGeo, cyl, cylinderGeo, grp, put, rnd, seed, torusGeo, type Group } from "@/components/world/kit/core";
import {
  GLASS,
  GOLD,
  IRON,
  WATER,
  WHITE,
  awning,
  bench,
  bush,
  car,
  door,
  fence,
  flowers,
  lampPost,
  pot,
  roof,
  tallGrass,
  tree,
  walls,
  win,
} from "@/components/world/kit/parts";
import {
  BLUE,
  CRATE,
  FOLK,
  INK,
  RED,
  STRAW,
  SUN,
  WOOD,
  WOOD_DARK,
  barrelBox,
  binBox,
  bucket,
  crateBox,
  cup,
  diorama,
  fruitTray,
  grassPatch,
  person,
  pigeon,
  sack,
  stall,
  teddy,
  watchModel,
} from "./props";
import { Stage } from "./stage";

const PAVING = "#e2cf9f";
const PAVING_EDGE = "#c4a974";
const STONE = "#d4cdbd";
const RIM = "#e9e3d6";
const STUCCO = "#fbf4e2";
const SLATE = "#4a6fa8";
const CAFE_GREEN = "#3aa860";

/** A line of little triangular flags from (x0, z0) to (x1, z1) at height y. */
function bunting(g: Group, x0: number, z0: number, x1: number, z1: number, y: number) {
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const len = Math.hypot(x1 - x0, z1 - z0);
  B(g, alongX ? len : 0.02, 0.02, alongX ? 0.02 : len, "#f4f2ea", (x0 + x1) / 2, y, (z0 + z1) / 2, 0.005);
  const colors = [RED, SUN, BLUE, "#4caf6a", "#f29cc0"];
  const n = Math.floor(len / 0.42);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    put(g, coneGeo(0.11, 0.24, 3), colors[i % colors.length], x0 + (x1 - x0) * t, y - 0.13, z0 + (z1 - z0) * t, Math.PI, alongX ? 0 : Math.PI / 2);
  }
}

function bike(g: Group, x: number, z: number, frame: string) {
  for (const dx of [-0.34, 0.34]) put(g, torusGeo(0.21, 0.03, 6, 16), INK, x + dx, 0.24, z);
  B(g, 0.62, 0.05, 0.04, frame, x, 0.42, z, 0.012);
  Bb(g, 0.05, 0.3, 0.04, frame, x - 0.12, 0.24, z, 0.01);
  Bb(g, 0.16, 0.04, 0.08, INK, x - 0.12, 0.55, z, 0.012);
  Bb(g, 0.04, 0.3, 0.04, frame, x + 0.32, 0.26, z, 0.01);
  B(g, 0.04, 0.04, 0.32, INK, x + 0.32, 0.58, z, 0.01);
}

/** A raised bed of flowers, stone-edged. */
function planter(g: Group, x: number, z: number) {
  Bb(g, 1.0, 0.35, 1.0, "#bcb3a0", x, 0, z, 0.05);
  Bb(g, 0.88, 0.02, 0.88, "#6b4a2a", x, 0.35, z, 0.005);
  flowers(grp(g, 0, 0.36, 0), x, z, 9, 0.7);
}

function hallRoofTop() {
  return G + 3.72;
}

/** The market hall on the square's back row: stucco under a tiled slate roof. Its ridge carries the nest and the watch. */
function marketHall(s: Stage) {
  const z = -10;
  B(s.r, 6.5, 0.16, 6, STONE, 0, G - 0.08, z, 0.06);
  const hall = grp(s.g, 0, 0, z);
  walls(hall, { z: -0.6, w: 5.4, d: 3, h: 2.4, c: STUCCO });
  roof(hall, { y: 2.4, z: -0.6, w: 5.4, d: 3, h: 1.3, color: SLATE, wall: STUCCO, oh: 0.15 });
  door(hall, 0, 0.92, { double: true, c: "#4a6fa8", w: 1.1, lamp: false });
  for (const side of [-1, 1]) {
    win(hall, side * 1.75, 1.2, 0.92, { w: 0.8, h: 0.8, shut: SLATE, box: true });
    win(hall, side * 1.5, 1.2, -2.12, { w: 0.8, h: 0.8, ry: Math.PI });
    pot(hall, side * 0.95, 1.35, 0.85);
  }
  awning(hall, 0, 1.72, 0.9, 3.0, [WHITE, SLATE], 10);
  s.board(0, G + 2.16, z + 0.98, 2.6, 0.34, "MARKET HALL", WHITE, "#2a3f6e", SLATE);
  // A magpie's nest on the ridge, a TV aerial at the far end.
  const top = hallRoofTop();
  const rz = z - 0.6;
  put(s.r, torusGeo(0.15, 0.06, 6, 12), "#7a5a3a", -1.9, top, rz, Math.PI / 2);
  ball(s.r, 0.05, "#e8f0f0", -1.94, top + 0.02, rz + 0.03, 6);
  ball(s.r, 0.05, "#cfe0e6", -1.85, top + 0.02, rz - 0.02, 6);
  Bb(s.r, 0.04, 0.6, 0.04, IRON, 2.3, top - 0.05, rz, 0.01);
  for (const y of [0.3, 0.45]) B(s.r, 0.5, 0.02, 0.02, IRON, 2.3, top + y, rz, 0.005);
}

function fountain(g: Group, cx: number, cz: number) {
  put(g, cylinderGeo(1.56, 1.62, 0.4, 30), STONE, cx, 0.2, cz);
  put(g, cylinderGeo(1.46, 1.46, 0.02, 30), WATER, cx, 0.41, cz);
  put(g, torusGeo(1.5, 0.13, 8, 36), RIM, cx, 0.46, cz, Math.PI / 2);
  cyl(g, 0.24, 0.32, 1.2, STONE, cx, 0.4, cz, 14);
  cyl(g, 0.72, 0.36, 0.22, STONE, cx, 1.35, cz, 20);
  cyl(g, 0.64, 0.64, 0.02, WATER, cx, 1.56, cz, 20);
  cyl(g, 0.1, 0.13, 0.46, STONE, cx, 1.56, cz, 10);
  ball(g, 0.2, "#bfe6ff", cx, 2.1, cz, 10);
  ball(g, 0.13, "#d6efff", cx, 2.3, cz, 8);
}

export function marketDay(info: LevelInfo) {
  seed(11);
  const s = new Stage(info, 15.5, 14);
  const { r, g } = s;

  diorama(s);
  // The paved square with its darker border, and a little speckle.
  Bb(r, 17.3, G * 0.8, 16.8, PAVING_EDGE, 0.5, 0, 1.25, 0.01);
  Bb(r, 17, G, 16.5, PAVING, 0.5, 0, 1.25, 0.012);
  for (let i = 0; i < 120; i++) B(g, 0.09, 0.006, 0.09, PAVING_EDGE, -7.6 + rnd() * 16.2, 0.004, -6.6 + rnd() * 15.6, 0.001);
  // Parking off the right of the square.
  Bb(r, 5.4, G, 9, "#a6a196", 12.3, 0, 7, 0.012);
  for (const z of [5.1, 8.1, 11.1]) B(g, 2.8, 0.008, 0.08, WHITE, 12.3, 0.004, z, 0.002);

  // ── Back row ──
  s.lot({ kind: "house", tier: 3, wall: "#f8efd4", roof: "#b04a32", seed: 1 }, "Abe's", -9.1, -10);
  marketHall(s);
  const cafe = { kind: "shop", theme: "restaurant", s: 1, color: CAFE_GREEN, work: false } as const;
  s.lot(cafe, "Café", 9.1, -10);
  const L = shopLayout("restaurant", 1, CAFE_GREEN);
  const back = -10 + L.z - L.d / 2;

  // Round the back of the café, where customers never go: wheelie bins, a red bucket, a drainpipe, the umbrella.
  for (const x of [7.9, 8.75]) {
    Bb(g, 0.66, 0.85, 0.6, "#3b7a4a", x, 0, back - 0.42, 0.04);
    Bb(g, 0.7, 0.07, 0.64, shade("#3b7a4a", -0.3), x, 0.85, back - 0.42, 0.02);
  }
  cyl(g, 0.17, 0.13, 0.28, RED, 9.45, 0, back - 0.3, 12);
  Bb(g, 0.08, 1.9, 0.08, shade(RED, -0.15), 9.85, 0, back - 0.08, 0.02);
  {
    const it = grp(s.item("umbrella"), 10.35, G, back - 0.16);
    cyl(it, 0.02, 0.02, 0.14, INK, 0, 0, 0, 6);
    cyl(it, 0.05, 0.1, 0.56, "#e2343c", 0, 0.14, 0, 10);
    cyl(it, 0.09, 0.09, 0.05, "#7a1a1e", 0, 0.4, 0, 10);
    cyl(it, 0.018, 0.018, 0.2, INK, 0, 0.7, 0, 6);
    put(it, torusGeo(0.06, 0.018, 6, 10, Math.PI), "#6a4426", 0.06, 0.9, 0);
  }

  // The watch, flown to the market hall's ridge.
  watchModel(s.item("watch"), 1.5, hallRoofTop() - 0.01, -10.6, INK, GOLD);

  // ── Café terrace: cups on the three tables under the umbrellas ──
  const top = G + 0.67;
  cup(r, 7.15, top, -8.1, WHITE);
  cup(r, 7.45, top, -8.4, WHITE);
  cup(r, 8.85, top, -8.1, RED);
  cup(r, 9.15, top, -8.4, "#2a3f8f");
  cup(r, 10.55, top, -8.1, "#4caf6a");
  cup(s.item("mug"), 10.85, top, -8.38, "#6fc0f0", false, 1.1);

  // ── The fountain, with wishing coins on its floor ──
  fountain(g, 0, 0.5);
  const wishes: [number, number, string][] = [
    [-0.8, -0.6, "#c9ccd2"],
    [0.7, 0.8, "#c9ccd2"],
    [-0.5, 0.95, "#c8794a"],
    [0.95, -0.3, "#c8794a"],
    [-1.0, 0.3, "#c9ccd2"],
    [0.45, -0.85, "#c9ccd2"],
    [-0.15, -1.0, "#c8794a"],
  ];
  for (const [dx, dz, c] of wishes) put(g, cylinderGeo(0.08, 0.08, 0.02, 12), c, dx, 0.43, 0.5 + dz);
  s.coin(0.82, G + 0.44, 1.02);
  {
    // Clear lenses, on the rim's far side.
    const it = grp(s.item("glasses"), 0.72, G + 0.6, -0.8);
    for (const side of [-1, 1]) {
      put(it, torusGeo(0.055, 0.012, 6, 12), INK, side * 0.075, 0, 0, Math.PI / 2);
      put(it, cylinderGeo(0.05, 0.05, 0.006, 12), "#cfe8f5", side * 0.075, 0, 0);
      B(it, 0.014, 0.014, 0.15, INK, side * 0.13, 0, -0.08, 0.004);
    }
    B(it, 0.05, 0.012, 0.014, INK, 0, 0, 0, 0.004);
  }

  // ── Stalls ──
  const counter = 0.81;
  stall(g, -4.5, -3.5, [RED, WHITE]);
  stall(g, 4.5, -3.5, ["#f2a43a", WHITE]);
  stall(g, -4.5, 0.5, ["#6a4426", GOLD]);
  stall(g, 4.5, 0.5, ["#4caf6a", WHITE]);
  stall(g, -4.5, 4.5, [BLUE, SUN]);
  stall(g, 4.5, 4.5, ["#8e6ad8", WHITE]);

  // Fruit.
  fruitTray(g, -5.5, counter, -3.6, RED);
  fruitTray(g, -4.8, counter, -3.6, "#f08a24");
  fruitTray(g, -4.1, counter, -3.6, "#f2d23a", 0.06);
  fruitTray(g, -3.45, counter, -3.6, "#7a3fa0", 0.05);
  for (let i = 0; i < 4; i++) ball(g, 0.09, "#6cc04a", -5.4 + i * 0.68, counter + 0.09, -3.14, 9);

  // Crates beside the fruit stall: apples, the wallet on straw, onions.
  crateBox(s, -6.5, G, -3.0, "crate", (_, body) => {
    put(body, cylinderGeo(0.26, 0.26, 0.3, 4), shade(RED, -0.35), -6.5, G + 0.2, -3.0, 0, Math.PI / 4);
    for (let i = 0; i < 9; i++) ball(body, 0.07, RED, -6.65 + (i % 3) * 0.15, G + 0.41, -3.15 + Math.floor(i / 3) * 0.15, 7);
  });
  crateBox(s, -7.2, G, -3.0, "crate", (inside, body) => {
    for (let i = 0; i < 6; i++) B(body, 0.15, 0.05, 0.22, STRAW, -7.38 + (i % 3) * 0.18, G + 0.08, -3.15 + Math.floor(i / 3) * 0.3, 0.01);
    const it = grp(s.item("wallet", inside), -7.2, G + 0.11, -3.0);
    Bb(it, 0.3, 0.06, 0.22, "#5a3a22", 0, 0, 0, 0.015);
    Bb(it, 0.3, 0.012, 0.06, "#7a5232", 0, 0.06, 0, 0.003);
    Bb(it, 0.12, 0.01, 0.09, "#3a7bd5", 0.08, 0.06, 0.05, 0.002);
  });
  crateBox(s, -6.85, G, -2.3, "crate", (_, body) => {
    put(body, cylinderGeo(0.26, 0.26, 0.28, 4), shade("#d9b48a", -0.3), -6.85, G + 0.19, -2.3, 0, Math.PI / 4);
    for (let i = 0; i < 9; i++) ball(body, 0.07, "#d9b48a", -7.0 + (i % 3) * 0.15, G + 0.39, -2.45 + Math.floor(i / 3) * 0.15, 7);
  });

  // Flowers: the ring sits on the tallest sunflower.
  for (const [c, x] of [[RED, 3.45], ["#5a8be0", 3.95], ["#f29cc0", 5.05], [WHITE, 5.55]] as const) bucket(g, x, counter, -3.6, c);
  {
    const heads = bucket(g, 4.5, counter, -3.6, SUN, "#6a3f1e");
    const head = heads[2];
    const it = s.item("ring");
    put(it, torusGeo(0.042, 0.012, 6, 14), GOLD, head.x, head.y + G + 0.02, head.z, Math.PI / 2);
    ball(it, 0.018, "#eaf6ff", head.x, head.y + G + 0.035, head.z + 0.04, 6);
  }
  for (const [x, z] of [[2.75, -4.2], [2.75, -2.8], [6.25, -2.75]]) pot(g, x, z, 0.9);

  // Antiques: a brass key, two watches and dark glasses that aren't the lost ones.
  {
    const y = counter;
    const z = 0.4;
    Bb(g, 0.24, 0.3, 0.14, WOOD_DARK, -5.6, y, z, 0.03);
    put(g, cylinderGeo(0.08, 0.08, 0.02, 14), WHITE, -5.6, y + 0.18, z + 0.075, Math.PI / 2);
    cyl(g, 0.05, 0.07, 0.26, BLUE, -5.25, y, z - 0.1, 10);
    cyl(g, 0.05, 0.06, 0.2, "#f4f2ea", -5.05, y, z + 0.15, 10);
    for (let i = 0; i < 3; i++) Bb(g, 0.26, 0.06, 0.2 - i * 0.02, ["#8a3a3a", "#3a6a4a", "#d8c08c"][i], -4.7, y + i * 0.06, z, 0.01);
    keyModel(g, -4.3, y + 0.01, z + 0.25, "#c9a227");
    watchModel(g, -4.0, y, z - 0.05, "#6a4426", "#c9ccd2");
    watchModel(g, -3.85, y, z + 0.2, INK, "#c9ccd2");
    for (const side of [-1, 1]) cyl(g, 0.05, 0.05, 0.016, INK, -3.55 + side * 0.07, y, z + 0.15, 10);
    B(g, 0.05, 0.012, 0.014, INK, -3.55, y + 0.012, z + 0.15, 0.004);
    cyl(g, 0.05, 0.07, 0.3, GOLD, -3.55, y, z - 0.2, 10);
    put(g, coneGeo(0.15, 0.18, 12), "#f2d6a0", -3.55, y + 0.38, z - 0.2);
  }

  // Vegetables.
  fruitTray(g, 3.45, counter, 0.4, "#e2342c", 0.06);
  fruitTray(g, 4.15, counter, 0.4, "#c8a874", 0.065);
  fruitTray(g, 5.55, counter, 0.4, "#6a3a8a", 0.065);
  Bb(g, 0.6, 0.06, 0.46, CRATE, 4.85, counter, 0.4, 0.015);
  for (let i = 0; i < 5; i++) put(g, coneGeo(0.04, 0.4, 7), "#f08a24", 4.85, counter + 0.1 + (i % 2) * 0.05, 0.22 + i * 0.09, 0, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) ball(g, 0.12, i % 2 ? "#7ac25a" : "#94d074", 3.55 + i * 0.6, counter + 0.12, 0.85, 9);
  for (const [x, z] of [[6.3, 0.0], [6.4, 0.6], [2.75, 0.9], [-2.8, -2.6], [-2.7, -2.0]]) sack(g, x, z);

  // Toys: blocks, cars, balls, two teddies with no bows.
  {
    const y = counter;
    teddy(g, -5.55, y, 4.4, "#9a6a3a");
    teddy(g, -3.4, y, 4.55, "#8a5e34");
    for (let i = 0; i < 6; i++) {
      Bb(g, 0.15, 0.15, 0.15, [RED, SUN, BLUE, "#4caf6a", "#f2a43a", "#8e6ad8"][i], -4.9 + (i % 3) * 0.17, y + Math.floor(i / 3) * 0.15, 4.3 + (i % 2) * 0.05, 0.02);
    }
    for (const [x, z, c] of [[-4.3, 4.75, BLUE], [-4.0, 4.3, RED]] as const) {
      Bb(g, 0.3, 0.09, 0.16, c, x, y + 0.03, z, 0.03);
      Bb(g, 0.16, 0.07, 0.14, GLASS, x, y + 0.12, z, 0.02);
    }
    // A red-and-blue ball: close to the lost one, but not it.
    put(g, cylinderGeo(0.085, 0.085, 0.085, 12), BLUE, -3.75, y + 0.04, 4.85);
    ball(g, 0.085, RED, -3.75, y + 0.09, 4.85, 10);
    ball(g, 0.08, RED, -5.0, y + 0.08, 4.85, 10);
    ball(g, 0.07, WHITE, -4.6, y + 0.07, 4.9, 10);
  }

  // Bakery, and a barrel beside it.
  {
    const y = counter;
    for (let i = 0; i < 5; i++) {
      ball(g, 0.09, "#b7793a", 3.5 + i * 0.25, y + 0.07, 4.3, 8);
      B(g, 0.14, 0.02, 0.06, shade("#b7793a", 0.2), 3.5 + i * 0.25, y + 0.15, 4.3, 0.01);
    }
    for (let i = 0; i < 3; i++) put(g, cylinderGeo(0.035, 0.035, 0.9, 8), "#d29a52", 4.6, y + 0.04, 4.65 + i * 0.1, 0, 0, Math.PI / 2);
    for (const [x, c] of [[5.3, "#f2b8c6"], [5.6, "#f7e3b0"]] as const) {
      cyl(g, 0.13, 0.13, 0.15, c, x, y, 4.4, 14);
      cyl(g, 0.13, 0.13, 0.03, WHITE, x, y + 0.15, 4.4, 14);
      ball(g, 0.03, RED, x, y + 0.2, 4.4, 6);
    }
  }
  barrelBox(s, 6.6, G, 4.4, "barrel", (inside) => {
    Bb(r, 0.16, 0.1, 0.16, STRAW, 6.5, G + 0.04, 4.5, 0.02);
    s.coin(6.68, G + 0.07, 4.32, inside);
  });

  // ── Bins at the front: rubbish (the toy ball) and recycling (bottles) ──
  binBox(s, 2.6, G, 8.6, "rubbish bin", "#3b6e4a", (inside, body) => {
    Bb(body, 0.46, 0.3, 0.46, "#e4e4e4", 2.6, G + 0.05, 8.6, 0.06);
    Bb(body, 0.2, 0.04, 0.06, "#f2d23a", 2.45, G + 0.35, 8.75, 0.015);
    const it = grp(s.item("ball", inside), 2.55, G + 0.45, 8.5);
    ball(it, 0.1, WHITE, 0, 0, 0, 12);
    put(it, cylinderGeo(0.1, 0.1, 0.01, 14), INK, 0, 0, 0);
    put(it, cylinderGeo(0.097, 0.02, 0.1, 14), RED, 0, 0.05, 0);
    put(it, cylinderGeo(0.028, 0.028, 0.02, 10), WHITE, 0, 0, 0.1, Math.PI / 2);
  });
  binBox(s, 3.35, G, 8.6, "recycling bin", BLUE, (_, body) => {
    for (const [dx, dz, c] of [[-0.12, -0.1, "#5ab06a"], [0.1, -0.05, "#bfe6ff"], [0, 0.12, "#8a5a32"]] as const) {
      cyl(body, 0.05, 0.05, 0.32, c, 3.35 + dx, G + 0.05, 8.6 + dz, 8);
      cyl(body, 0.02, 0.05, 0.1, c, 3.35 + dx, G + 0.37, 8.6 + dz, 8);
    }
  });

  // ── The post box: its front door drops open on a bottom hinge (the key) ──
  {
    const c = s.container("post box");
    const x = 8.4;
    const z = 6.2;
    const b = grp(c.body, x, G, z);
    Bb(b, 0.4, 0.3, 0.35, IRON, 0, 0, 0, 0.03);
    Bb(b, 0.6, 0.06, 0.5, RED, 0, 0.3, 0, 0.02);
    Bb(b, 0.6, 0.9, 0.06, RED, 0, 0.3, -0.22, 0.02);
    for (const side of [-1, 1]) Bb(b, 0.06, 0.9, 0.5, RED, side * 0.27, 0.3, 0, 0.02);
    Bb(b, 0.6, 0.15, 0.06, RED, 0, 0.3, 0.22, 0.02);
    put(b, cylinderGeo(0.33, 0.33, 0.12, 18), shade(RED, -0.25), 0, 1.26, 0);
    const flap = c.part(x, G + 0.45, z + 0.225, { rx: 1.5 });
    Bb(flap, 0.56, 0.75, 0.05, RED, 0, 0, 0, 0.015);
    Bb(flap, 0.32, 0.04, 0.02, INK, 0, 0.62, 0.03, 0.005);
    for (const [dx, dz] of [[-0.1, -0.05], [0.1, -0.1]]) Bb(r, 0.16, 0.012, 0.22, "#f4f2ea", x + dx, G + 0.36, z + dz, 0.002);
    keyModel(s.item("key", c.index), x - 0.02, G + 0.39, z + 0.08, "#c9a227");
    // One bonus coin sits on the post box's cap.
    s.coin(x + 0.14, G + 1.34, z - 0.06);
  }

  // ── Parking: a red car, and a teal one with a boot that opens (the notebook) ──
  car(g, 12.4, 6.6, "#d8453a");
  {
    const c = s.container("car boot");
    const x = 12.4;
    const z = 9.6;
    const teal = "#2b9c95";
    const b = grp(c.body, x, G, z);
    Bb(b, 1.42, 0.42, 0.98, teal, 0.24, 0.16, 0, 0.14);
    Bb(b, 1.05, 0.42, 0.9, teal, 0.2, 0.52, 0, 0.14);
    Bb(b, 1.07, 0.26, 0.92, GLASS, 0.2, 0.6, 0, 0.08);
    Bb(b, 0.5, 0.04, 0.98, shade(teal, -0.35), -0.72, 0.18, 0, 0.012);
    for (const side of [-1, 1]) Bb(b, 0.5, 0.42, 0.05, teal, -0.72, 0.16, side * 0.465, 0.02);
    Bb(b, 0.05, 0.42, 0.98, teal, -0.95, 0.16, 0, 0.02);
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.48, 0.48]) put(b, cylinderGeo(0.2, 0.2, 0.16, 18), "#2a2a30", sx, 0.2, sz, Math.PI / 2);
    for (const sz of [-0.3, 0.3]) B(b, 0.06, 0.1, 0.18, RED, -0.98, 0.42, sz, 0.02);
    const lid = c.part(x - 0.47, G + 0.58, z, { rz: -1.25 });
    Bb(lid, 0.52, 0.05, 1.0, teal, -0.25, 0, 0, 0.02);
    Bb(r, 0.3, 0.2, 0.2, RED, x - 0.82, G + 0.22, z - 0.28, 0.02);
    cyl(r, 0.04, 0.04, 0.26, "#bfe6ff", x - 0.6, G + 0.22, z + 0.33, 8);
    const it = grp(s.item("notebook", c.index), x - 0.76, G + 0.22, z + 0.08);
    Bb(it, 0.24, 0.05, 0.32, "#3f9a5a", 0, 0, 0, 0.008);
    Bb(it, 0.22, 0.03, 0.3, "#f4f2ea", 0.012, 0.01, 0, 0.002);
  }

  // ── Lamps, planters, bikes, bunting, a balloon seller ──
  for (const [x, z] of [[-7.5, -6.6], [-7.5, 8.9], [8.6, 8.9], [2.8, -6.6]]) lampPost(g, x, z);
  planter(g, -6.5, -6.3);
  planter(g, 4.0, -6.4);
  planter(g, -6.5, 8.6);
  planter(g, 6.4, 8.6);
  bike(g, -2.6, -6.8, RED);
  bike(g, -2.6, -6.3, BLUE);
  bike(g, 2.0, -5.9, "#4caf6a");
  bunting(g, -7.5, -6.6, 2.8, -6.6, 2.0);
  bunting(g, -7.5, -6.6, -7.5, 8.9, 2.0);
  {
    const x = -1.6;
    const z = 6.3;
    person(g, x, z, 0, { top: SUN, legs: "#3d3d4a", hair: "#7a4a2a", cap: BLUE });
    [RED, BLUE, SUN, "#4caf6a", "#f29cc0", WHITE, "#8e6ad8"].forEach((c, i) => {
      const bx = x + 0.3 + ((i % 3) - 1) * 0.28;
      const bz = z + 0.1 + (Math.floor(i / 3) - 1) * 0.24;
      const h = 1.9 + (i % 3) * 0.22 + Math.floor(i / 3) * 0.12;
      cyl(g, 0.006, 0.006, h - 0.75, "#f4f2ea", bx, 0.75, bz, 4);
      ball(g, 0.15, c, bx, h + 0.12, bz, 10);
    });
  }

  // ── Townsfolk and pigeons ──
  const q = Math.PI / 2;
  person(g, -4.5, -4.5, 0, FOLK[0]);
  person(g, -4.1, -2.2, Math.PI, FOLK[1]);
  person(g, 4.5, -4.5, 0, FOLK[2]);
  person(g, 5.2, -2.2, Math.PI, FOLK[3]);
  person(g, -4.5, -0.6, 0, { top: "#6a4426", legs: "#3d3d4a", hair: "#c9ccd2" });
  person(g, -3.9, 2.1, Math.PI, FOLK[3]);
  person(g, 4.5, -0.6, 0, FOLK[0]);
  person(g, 5.0, 2.1, Math.PI, FOLK[1]);
  person(g, -4.5, 3.5, 0, FOLK[4]);
  person(g, -4.9, 5.8, Math.PI, FOLK[5], 1.0);
  person(g, -4.2, 5.9, Math.PI, FOLK[1], 1.0);
  person(g, 4.5, 3.5, 0, FOLK[3]);
  person(g, 4.0, 5.9, Math.PI, FOLK[0]);
  person(g, 2.05, 1.2, -q, FOLK[4]);
  person(g, -2.4, -0.4, q, FOLK[5]);
  person(g, 1.4, 6.6, -q, FOLK[2], 1.0);
  person(g, 6.6, -2.0, Math.PI, FOLK[4]);
  person(g, 10.6, 8.3, -q, FOLK[5]);
  person(r, -9.2, 2.2, q, FOLK[2]);
  for (const [x, z, ry] of [
    [1.9, 2.6, 2], [-1.8, 2.9, 0.5], [2.2, -1.6, 1], [-2.3, -1.4, 3], [0.4, 3.0, 0], [-0.6, -1.7, 2.5],
    [-1, 5, 1], [1.5, 5.5, 3], [-6, 6.5, 0], [6, -1.2, 2], [-2.5, -5.5, 1], [3, -5, 3],
  ]) pigeon(g, x, z, ry);

  // ── The park, front left ──
  bench(r, -11.5, 4.0);
  bench(r, -11.5, 7.2);
  Bb(r, 0.24, 0.05, 0.3, BLUE, -11.2, 0.37, 7.2, 0.01);
  {
    const it = grp(s.item("phone"), -11.3, 0, 4.0);
    Bb(it, 0.3, 0.03, 0.16, INK, 0, 0, 0, 0.012);
    Bb(it, 0.25, 0.006, 0.12, "#4f86c6", 0, 0.03, 0, 0.002);
  }
  grassPatch(s, -13.2, 0, 9.6, 9, 7, (inside) => teddy(s.item("teddy", inside), -13.15, 0, 9.55, "#a0703e", BLUE));
  grassPatch(s, -9.6, 0, 11.4, 6, 5, () => {
    ball(r, 0.11, "#8a8f98", -9.6, 0.08, 11.4, 7);
    ball(r, 0.08, "#9aa0ab", -9.4, 0.06, 11.3, 7);
  });
  // A picnic: a checked blanket, a basket, a flask.
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 4; j++) Bb(r, 0.32, 0.02, 0.32, (i + j) % 2 ? WHITE : RED, -12 + i * 0.32, 0, 12 + j * 0.32, 0.004);
  }
  Bb(r, 0.5, 0.3, 0.36, "#b8843e", -11.6, 0.02, 12.4, 0.05);
  put(r, torusGeo(0.18, 0.02, 6, 12, Math.PI), "#8a5e2a", -11.6, 0.32, 12.4);
  cyl(r, 0.06, 0.06, 0.34, BLUE, -10.9, 0.02, 12.6, 10);
  tree(r, -9.4, 0.8, 1.3);
  tree(r, -13.6, 2.2, 1.2);
  tree(r, -13.9, 6.0, 1.45);
  tree(r, -9.1, 9.0, 1.1);
  for (const [x, z] of [[-10.5, 1.8], [-12.6, 5.7], [-9.0, 6.0], [-12.0, 10.8], [-14.4, 11.6], [-9.6, 13.0]]) flowers(r, x, z, 6);
  for (const [x, z] of [[-14.4, 4.4], [-10.0, 5.6], [-12.8, 8.0]]) tallGrass(r, x, z);

  // ── Laundry on a line, left of the house: edge-on from the front ──
  {
    const x = -13;
    for (const z of [-6.6, -2.4]) {
      Bb(r, 0.1, 1.75, 0.1, "#8a8f98", x, 0, z, 0.02);
      B(r, 0.1, 0.06, 0.4, "#8a8f98", x, 1.73, z, 0.015);
    }
    B(r, 0.025, 0.025, 4.2, "#e8e8e8", x, 1.7, -4.5, 0.005);
    const cloth = (z: number, w: number, h: number, band: (k: number) => string, bands: number, g2: Group = r) => {
      for (let k = 0; k < bands; k++) Bb(g2, 0.04, h / bands, w, band(k), x, 1.68 - (h / bands) * (k + 1), z, 0.004);
      for (const side of [-1, 1]) B(g2, 0.05, 0.08, 0.035, WOOD, x, 1.69, z + (side * w) / 2.6, 0.008);
    };
    cloth(-6.0, 0.55, 0.6, () => WHITE, 1);
    cloth(-5.4, 0.12, 0.3, () => "#8a8f98", 1);
    cloth(-5.2, 0.12, 0.3, () => "#8a8f98", 1);
    cloth(-4.7, 0.55, 0.7, (k) => (k % 2 ? WHITE : BLUE), 7);
    cloth(-3.45, 0.5, 0.78, (k) => (k === 2 ? WHITE : "#f29cc0"), 6);
    // A checked tablecloth: red and white, like the scarf, but square.
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) Bb(r, 0.04, 0.13, 0.13, (i + j) % 2 ? WHITE : RED, x, 1.68 - 0.13 * (j + 1), -2.9 + (i - 1.5) * 0.13, 0.003);
    }
    cloth(-4.05, 0.16, 0.85, (k) => (k % 2 ? WHITE : RED), 10, s.item("scarf"));
  }

  // ── Edges: trees round the back and sides, a picket fence along the front ──
  for (let x = -14.5; x <= 14.6; x += 1.45) tree(r, x, -13.6 + rnd() * 0.2, 1.05 + rnd() * 0.25, 9);
  for (let z = -11.8; z <= 13; z += 1.45) {
    tree(r, -15, z, 1.05 + rnd() * 0.25, 9);
    if (z < 2) tree(r, 15, z, 1.05 + rnd() * 0.25, 9);
    else flowers(r, 15.1, z, 5);
  }
  fence(r, -15.2, 13.7, -1, 13.7);
  fence(r, 1, 13.7, 15.2, 13.7);
  for (const [x, z] of [[11.6, -3.0], [12.8, 0.6], [-10.0, -6.2], [11.2, -5.4]]) flowers(r, x, z, 6);
  for (const [x, z] of [[11.0, -1.0], [13.5, -6.0], [-11.0, -6.0]]) tallGrass(r, x, z);
  bush(r, 13.6, 2.0);
  bush(r, 10.6, -3.2);

  return s.finish();
}

/** A key lying flat: a bow with a hole, a shaft, two teeth. Also a decoy on the antiques stall. */
function keyModel(g: Group, x: number, y: number, z: number, brass: string) {
  put(g, torusGeo(0.042, 0.015, 6, 12), brass, x - 0.1, y, z, Math.PI / 2);
  B(g, 0.15, 0.02, 0.03, brass, x + 0.02, y, z, 0.006);
  for (const dx of [0.05, 0.09]) B(g, 0.025, 0.02, 0.04, brass, x + dx, y, z + 0.03, 0.005);
}
