import { LOT_D, SIDEWALK, shade, type ShopLayout, type ThemeKey } from "@/lib/world";
import { B, Bb, ball, coneGeo, cyl, cylinderGeo, grp, put, rbox, torusGeo, type Group } from "./core";
import {
  FLOWER,
  GLASS,
  GOLD,
  IRON,
  LAMP,
  WATER,
  WHITE,
  SIGN_EAVE,
  awning,
  barrel,
  bench,
  bush,
  crate,
  door,
  emblem,
  flowers,
  lampPost,
  path,
  pot,
  rod,
  roof,
  slidingDoors,
  tree,
  walls,
  win,
} from "./parts";

// ── Stores and workplaces, one builder per theme ────────────────────────────
// Each builds round its `shopLayout` (src/lib/world.ts): the walls are
// exactly where the layout says, so the name board `lotSign` puts on them
// lands on the facade. The Café, Poké Mart, Pokémon Center and Devon tower
// are the approved mockup's; the rest are drawn in the same style.

const FRONT = LOT_D / 2;

/** What a theme builder gets: the lot's content and root groups, its layout, size and category colour. */
interface ShopArgs {
  c: Group;
  /** The lot's root group, for the stretch of path across the verge. */
  r: Group;
  L: ShopLayout;
  s: number;
  color: string;
  /** Draws the front path from z0 to the lot's front edge, then across the verge. */
  frontPath: (x: number, z0: number, w: number, color?: string) => void;
}

const DARK = "#2f2f35";

/** A sandwich board, angled to face the street. */
function chalkboard(g: Group, x: number, z: number, face = "#2b2f2a") {
  const o = grp(g, x, 0, z, -0.4);
  put(o, rbox(0.55, 0.8, 0.05, 0.02), face, 0, 0.42, 0.1, -0.22);
  put(o, rbox(0.55, 0.8, 0.05, 0.02), face, 0, 0.42, -0.1, 0.22);
}

function restaurant({ c, L, s, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  walls(c, { z, w, d, h, c: "#fff0d8" });
  roof(c, { y: h, z, w, d, h: 1.2, color, wall: "#fff0d8", oh: SIGN_EAVE });
  door(c, 0, zf + 0.02, { c: "#4a2c1a", lamp: false });
  for (const side of [-1, 1]) {
    win(c, side * w * 0.31, 0.85, zf + 0.02, { w: 0.85 * s, h: 0.8 });
    win(c, side * w * 0.25, 1.0, z - d / 2 - 0.02, { w: 0.7, h: 0.7, ry: Math.PI });
  }
  awning(c, 0, 1.4, zf, w, [color, WHITE], 10);
  // Outdoor tables under striped umbrellas.
  for (const xx of [-1.7, 0, 1.7]) {
    const tz = 1.75;
    cyl(c, 0.04, 0.06, 0.62, "#3a3f4a", xx, 0, tz, 8);
    cyl(c, 0.36, 0.36, 0.05, WHITE, xx, 0.62, tz, 20);
    for (const side of [-1, 1]) {
      Bb(c, 0.26, 0.05, 0.26, "#b07a46", xx + side * 0.5, 0.36, tz, 0.02);
      Bb(c, 0.26, 0.3, 0.04, "#b07a46", xx + side * 0.5, 0.4, tz - 0.12, 0.015);
      for (const lx of [-0.1, 0.1]) Bb(c, 0.03, 0.36, 0.03, "#3a3f4a", xx + side * 0.5 + lx, 0, tz, 0.01);
    }
    cyl(c, 0.025, 0.025, 1.0, "#e8e2d6", xx, 0.64, tz, 6);
    for (let k = 0; k < 8; k++) put(c, coneGeo(0.62, 0.32, 8, true, (k * Math.PI) / 4, Math.PI / 4), k % 2 ? WHITE : color, xx, 1.78, tz);
  }
  chalkboard(c, 2.55, 0.75);
  for (const side of [-1, 1]) pot(c, side * 0.62, zf + 0.35, 0.9);
  frontPath(0, zf + 0.45, 1.2);
  tree(c, -2.4, -2.1, 0.9);
  bush(c, 2.3, -1.4, 0.8);
}

/** A bicycle side on, facing +x: two wheels, a frame in the shop's colour, saddle and bars. */
function bike(g: Group, x: number, z: number, color: string) {
  for (const wx of [-0.32, 0.32]) put(g, torusGeo(0.21, 0.035, 6, 18), DARK, x + wx, 0.25, z);
  rod(g, x - 0.32, 0.25, x - 0.02, 0.52, z, color, 0.045);
  rod(g, x - 0.02, 0.52, x + 0.28, 0.55, z, color, 0.045);
  rod(g, x + 0.32, 0.25, x + 0.28, 0.62, z, color, 0.045);
  rod(g, x - 0.32, 0.25, x + 0.03, 0.25, z, color, 0.045);
  rod(g, x + 0.03, 0.25, x - 0.02, 0.56, z, color, 0.045);
  B(g, 0.16, 0.05, 0.09, IRON, x - 0.04, 0.6, z, 0.015);
  B(g, 0.05, 0.05, 0.3, IRON, x + 0.28, 0.64, z, 0.015);
}

function gas({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  walls(c, { z, w, d, h, c: "#f4f4f2" });
  roof(c, { y: h, z, w, d, h: 1.0, color, wall: "#f4f4f2", oh: SIGN_EAVE });
  const dx = -w * 0.27;
  door(c, dx, zf + 0.02, { c: shade(color, -0.3), h: 1.2 });
  // A big display window with a bike in it.
  const wx = w * 0.2;
  B(c, 1.4, 0.95, 0.08, WHITE, wx, 0.8, zf + 0.02, 0.03);
  B(c, 1.26, 0.82, 0.06, GLASS, wx, 0.8, zf + 0.05, 0.02, 1);
  bike(c, wx, zf - 0.25, color);
  win(c, 0, 1.0, z - d / 2 - 0.02, { w: 0.7, h: 0.7, ry: Math.PI });
  // The rack out front: a rail on two posts, two bikes leaning on it.
  rod(c, -1.9, 0.45, 0.2, 0.45, 1.65, "#8f8a80", 0.06);
  for (const px of [-1.9, 0.2]) Bb(c, 0.07, 0.45, 0.07, "#8f8a80", px, 0, 1.65, 0.02);
  bike(c, -1.4, 1.85, color);
  bike(c, -0.35, 1.85, shade(color, 0.3));
  // A pump.
  cyl(c, 0.08, 0.1, 0.6, color, 1.6, 0, 1.6, 10);
  B(c, 0.3, 0.05, 0.05, DARK, 1.6, 0.62, 1.6, 0.015);
  frontPath(dx, zf + 0.45, 1.0);
  tree(c, 2.4, -2.0, 0.85);
  bush(c, 2.35, 0.9, 0.8);
}

/** A lifebuoy facing +z: red and white quarters. */
function lifebuoy(g: Group, x: number, y: number, z: number) {
  for (let q = 0; q < 4; q++) put(g, torusGeo(0.2, 0.06, 6, 6, Math.PI / 2), q % 2 ? WHITE : "#e0483c", x, y, z, 0, 0, (q * Math.PI) / 2);
}

function travel({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#eef6fb";
  walls(c, { z, w, d, h, c: wall });
  roof(c, { y: h, z, w, d, h: 1.0, color, wall, oh: SIGN_EAVE });
  const dx = -w * 0.27;
  door(c, dx, zf + 0.02, { c: "#2a5a8a", h: 1.2 });
  // Portholes.
  for (const px of [w * 0.08, w * 0.3]) {
    put(c, cylinderGeo(0.24, 0.24, 0.08, 20), WHITE, px, 0.95, zf + 0.03, Math.PI / 2);
    put(c, cylinderGeo(0.18, 0.18, 0.06, 20), GLASS, px, 0.95, zf + 0.06, Math.PI / 2);
  }
  lifebuoy(c, -w / 2 + 0.25, 1.0, zf + 0.08);
  win(c, 0, 1.0, z - d / 2 - 0.02, { w: 0.7, h: 0.7, ry: Math.PI });
  // The basin: a stone rim round the water, a wooden pier into it, the ferry moored.
  Bb(c, 3.4, 0.16, 2.5, "#cfc8ba", 1.5, -0.02, 1.55, 0.06);
  Bb(c, 3.1, 0.04, 2.2, WATER, 1.5, 0.1, 1.55, 0.02);
  Bb(c, 1.3, 0.08, 0.6, "#b07a46", 0.25, 0.16, 1.0, 0.02);
  for (const px of [-0.3, 0.8]) cyl(c, 0.05, 0.05, 0.3, "#8a5a32", px, 0, 1.33, 8);
  const ferry = grp(c, 1.75, 0.12, 1.95);
  Bb(ferry, 1.8, 0.34, 0.72, WHITE, 0, 0, 0, 0.14);
  B(ferry, 1.82, 0.07, 0.74, color, 0, 0.22, 0, 0.02);
  Bb(ferry, 0.85, 0.36, 0.52, WHITE, -0.15, 0.34, 0, 0.08);
  B(ferry, 0.87, 0.12, 0.54, GLASS, -0.15, 0.56, 0, 0.03, 1);
  cyl(ferry, 0.1, 0.12, 0.32, color, 0.45, 0.34, 0, 12);
  cyl(ferry, 0.105, 0.105, 0.06, DARK, 0.45, 0.66, 0, 12);
  for (const px of [-0.6, 1.0]) cyl(c, 0.08, 0.08, 0.28, "#3a3f4a", px, 0.12, 0.7, 10);
  frontPath(dx, zf + 0.45, 0.9);
  lampPost(c, -2.6, 2.4);
  tree(c, -2.4, -2.2, 0.9);
}

function apartment({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#f3e8d4";
  walls(c, { z, w, d, h, c: wall });
  Bb(c, w + 0.06, 0.08, d + 0.06, "#e2d6bc", 0, 1.35, z, 0.02);
  // Flat roof: a slab, a parapet, a water tank.
  Bb(c, w + 0.24, 0.18, d + 0.24, "#5c6a88", 0, h, z, 0.05);
  Bb(c, w + 0.24, 0.12, 0.1, "#4a5672", 0, h + 0.18, z + d / 2 + 0.07, 0.03);
  cyl(c, 0.3, 0.3, 0.55, "#8f8a80", w / 2 - 0.6, h + 0.18, z - 0.3, 14);
  put(c, coneGeo(0.34, 0.2, 14), "#6b6b6b", w / 2 - 0.6, h + 0.83, z - 0.3);
  const k = w / 3.2;
  for (const side of [-1, 1]) win(c, side * 1.0 * k, 0.8, zf + 0.02, { w: 0.6, h: 0.7 });
  // Upper floors every 0.95, as many as fit under the name board.
  const floors: number[] = [];
  for (let yy = 1.75; yy + 0.37 < h - 0.55; yy += 0.95) floors.push(yy);
  floors.forEach((yy, i) => {
    for (const xx of [-1.0, 0, 1.0]) win(c, xx * k, yy, zf + 0.02, { w: 0.55, h: 0.6, box: xx !== 0 });
    // Balconies in front of the middle windows, above the door canopy.
    if (i === 0) return;
    Bb(c, 0.95, 0.07, 0.4, "#e8dfcd", 0, yy - 0.45, zf + 0.2, 0.02);
    Bb(c, 0.95, 0.3, 0.04, color, 0, yy - 0.38, zf + 0.39, 0.015);
  });
  for (const yy of [0.8, ...floors]) {
    for (const xx of [-1.0, 1.0]) win(c, xx * k, yy, z - d / 2 - 0.02, { w: 0.55, h: 0.6, ry: Math.PI });
    for (const side of [-1, 1]) win(c, side * (w / 2 + 0.02), yy, z, { w: 0.5, h: 0.6, ry: (side * Math.PI) / 2 });
  }
  door(c, 0, zf + 0.02, { c: "#5a3a26", h: 1.1 });
  Bb(c, 1.2, 0.08, 0.6, color, 0, 1.28, zf + 0.3, 0.03);
  frontPath(0, zf + 0.45, 0.9);
  bench(c, -2.0, 1.9);
  for (const side of [-1, 1]) bush(c, side * 1.0, zf + 0.45, 0.6);
  tree(c, 2.4, 1.5, 0.85);
  flowers(c, -2.2, 0.9, 5, 0.8);
}

function mall({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#f6f1fb";
  walls(c, { z, w, d, h, c: wall });
  Bb(c, w + 0.2, 0.28, d + 0.2, shade(color, -0.15), 0, h, z, 0.06);
  slidingDoors(c, 0, zf + 0.02, 1.4, 1.3);
  // Display windows either side, a few goods in each.
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.9);
    B(c, 1.3, 1.0, 0.08, WHITE, x, 0.75, zf + 0.02, 0.03);
    B(c, 1.16, 0.86, 0.06, GLASS, x, 0.75, zf + 0.05, 0.02, 1);
    for (let k = 0; k < 3; k++) Bb(c, 0.24, 0.3 + k * 0.06, 0.12, FLOWER[(k + (side > 0 ? 1 : 0)) % 4], x - 0.35 + k * 0.35, 0.38, zf - 0.1, 0.03);
    win(c, x, 1.2, z - d / 2 - 0.02, { w: 0.8, h: 0.7, ry: Math.PI });
  }
  awning(c, 0, 1.62, zf, w - 0.2, [color, WHITE], 12);
  // A giant shopping bag on the roof.
  const bagY = h + 0.28;
  Bb(c, 1.0, 0.9, 0.5, color, 0, bagY, z, 0.08);
  put(c, torusGeo(0.24, 0.035, 8, 16, Math.PI), shade(color, -0.3), 0, bagY + 0.9, z);
  frontPath(0, zf + 0.45, 1.6);
  for (const side of [-1, 1]) {
    pot(c, side * 1.0, zf + 0.5);
    bench(c, side * 2.2, 1.9);
  }
  tree(c, 2.5, -2.3, 0.8);
}

function clinic({ c, L, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const red = "#d8402f";
  const wall = "#fbfaf5";
  const k = w / 4.4;
  walls(c, { z, w, d, h, c: wall });
  Bb(c, w + 0.06, 0.34, d + 0.06, red, 0, 1.48, z, 0.04);
  roof(c, { y: h, z, w, d, h: 1.45, color: red, wall, oh: SIGN_EAVE });
  emblem(c, 0, h + 0.55, zf + 0.5, 0.42 * Math.max(0.8, k));
  slidingDoors(c, 0, zf + 0.02, 1.9 * Math.max(0.85, k), 1.38);
  Bb(c, 1.7, 0.02, 0.62, "#b8322a", 0, 0, zf + 0.42, 0.01);
  for (const side of [-1, 1]) {
    win(c, side * 1.6 * k, 0.92, zf + 0.02, { w: 0.85 * Math.max(0.8, k), h: 0.7 });
    win(c, side * (w / 2 + 0.02), 1.0, z, { w: 0.7, h: 0.7, ry: (side * Math.PI) / 2 });
    win(c, side * 1.2 * k, 1.0, z - d / 2 - 0.02, { w: 0.8, h: 0.7, ry: Math.PI });
  }
  frontPath(0, zf + 0.75, 1.6, "#d8cfb8");
  for (const side of [-1, 1]) {
    bench(c, side * 2.1, 1.75);
    pot(c, side * 1.15, zf + 0.5);
    flowers(c, side * 2.2, -2.2, 6, 1.0);
  }
  lampPost(c, 2.7, 2.4);
  tree(c, -2.5, -2.3, 0.9);
}

function cinema({ c, L, s, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#4b3f6b";
  walls(c, { z, w, d, h, c: wall });
  Bb(c, w + 0.2, 0.22, d + 0.2, "#2f2747", 0, h, z, 0.05);
  // A gold rim round the roof's edge.
  Bb(c, w + 0.26, 0.06, d + 0.26, GOLD, 0, h + 0.08, z, 0.02);
  // The marquee over the doors, ringed with bulbs.
  Bb(c, w * 0.8, 0.36, 0.7, color, 0, 1.36, zf + 0.35, 0.05);
  const bulbs = Math.round(8 * s);
  for (let i = 0; i < bulbs; i++) {
    ball(c, 0.05, LAMP, -w * 0.38 + (w * 0.76 * i) / (bulbs - 1), 1.54, zf + 0.71, 8);
  }
  door(c, 0, zf + 0.02, { c: "#c7a6e8", double: true, w: 1.0, h: 1.2, lamp: false, glass: true });
  // Posters either side of the doors.
  for (const side of [-1, 1]) {
    B(c, 0.56, 0.78, 0.06, GOLD, side * w * 0.33, 0.75, zf + 0.03, 0.02);
    B(c, 0.46, 0.66, 0.04, side < 0 ? "#e7b3d0" : "#b3d6e7", side * w * 0.33, 0.75, zf + 0.06, 0.01);
    win(c, side * w * 0.25, 1.4, z - d / 2 - 0.02, { w: 0.6, h: 0.6, ry: Math.PI });
  }
  // A big gold coin on the roof.
  put(c, cylinderGeo(0.45, 0.45, 0.12, 28), GOLD, 0, h + 0.75, z + 0.4, Math.PI / 2);
  put(c, cylinderGeo(0.32, 0.32, 0.14, 24), shade(GOLD, -0.15), 0, h + 0.75, z + 0.4, Math.PI / 2);
  Bb(c, 0.2, 0.32, 0.2, "#2f2747", 0, h + 0.22, z + 0.4, 0.04);
  frontPath(0, zf + 0.75, 1.4, "#d8cfb8");
  for (const side of [-1, 1]) lampPost(c, side * 1.4, 2.3);
  tree(c, -2.5, -2.2, 0.85);
  bush(c, 2.4, 0.4, 0.8);
}

function school({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#f5e1c8";
  const k = w / 4.4;
  walls(c, { z, w, d, h, c: wall });
  roof(c, { y: h, z, w, d, h: 1.1, color, wall, oh: SIGN_EAVE });
  // The bell tower over the middle.
  Bb(c, 0.9, 1.7, 0.9, wall, 0, h, z, 0.04);
  B(c, 0.5, 0.45, 0.94, "#3a2a20", 0, h + 1.35, z, 0.03);
  ball(c, 0.14, GOLD, 0, h + 1.32, z, 10);
  roof(c, { y: h + 1.7, z, w: 0.9, d: 0.9, h: 0.6, color, oh: 0.15, wall });
  door(c, 0, zf + 0.02, { c: "#5a3a26", double: true, w: 1.0, h: 1.2, lamp: false });
  for (const xx of [-1.6, -0.75, 0.75, 1.6]) {
    win(c, xx * k, 0.95, zf + 0.02, { w: 0.5, h: 0.6 });
    win(c, xx * k, 0.95, z - d / 2 - 0.02, { w: 0.5, h: 0.6, ry: Math.PI });
  }
  // A flag in the school's colour, and a blackboard by the path.
  cyl(c, 0.04, 0.04, 2.6, "#c9ccd1", 2.6, 0, 1.9, 8);
  B(c, 0.56, 0.38, 0.03, color, 2.88, 2.3, 1.9, 0.01);
  chalkboard(c, -1.3, 2.0, "#2f5a3a");
  frontPath(0, zf + 0.45, 1.2);
  bench(c, -2.3, 1.1);
  tree(c, -2.5, -2.3, 0.9);
  flowers(c, 1.6, 1.6, 6, 1.0);
}

/** A wrapped present: a box in the shop's colour with a gold ribbon and bow. */
function present(g: Group, x: number, y0: number, z: number, size: number, color: string) {
  Bb(g, size, size * 0.85, size, color, x, y0, z, 0.04);
  Bb(g, size + 0.02, size * 0.85 + 0.02, size * 0.18, GOLD, x, y0 - 0.01, z, 0.01);
  Bb(g, size * 0.18, size * 0.85 + 0.02, size + 0.02, GOLD, x, y0 - 0.01, z, 0.01);
  for (const side of [-1, 1]) ball(g, size * 0.16, GOLD, x + side * size * 0.15, y0 + size * 0.9, z, 8);
}

function gifts({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#fdeef4";
  walls(c, { z, w, d, h, c: wall });
  roof(c, { y: h, z, w, d, h: 1.0, color, wall, oh: SIGN_EAVE });
  const dx = -w * 0.27;
  door(c, dx, zf + 0.02, { c: shade(color, -0.35), h: 1.15 });
  const wx = w * 0.2;
  B(c, 1.2, 0.8, 0.08, WHITE, wx, 0.72, zf + 0.02, 0.03);
  B(c, 1.06, 0.68, 0.06, GLASS, wx, 0.72, zf + 0.05, 0.02, 1);
  present(c, wx - 0.25, 0.42, zf - 0.15, 0.26, FLOWER[3]);
  present(c, wx + 0.2, 0.42, zf - 0.15, 0.32, FLOWER[1]);
  win(c, 0, 1.0, z - d / 2 - 0.02, { w: 0.7, h: 0.7, ry: Math.PI });
  awning(c, 0, 1.2, zf, w - 0.3, [color, WHITE], 8);
  present(c, 1.95, 0, 1.55, 0.8, color);
  present(c, 1.95, 0.7, 1.55, 0.42, FLOWER[2]);
  present(c, 1.2, 0, 2.1, 0.4, FLOWER[1]);
  pot(c, dx - 0.7, zf + 0.35, 0.85);
  frontPath(dx, zf + 0.45, 0.9);
  tree(c, -2.4, -2.1, 0.85);
  flowers(c, -2.2, 1.6, 6, 1.0);
}

function bank({ c, L, s, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#f2efe7";
  const base = 0.3;
  // A podium with steps up to it.
  Bb(c, w + 0.6, base, d + 1.0, "#e4e0d6", 0, 0, z + 0.35, 0.04);
  for (let k = 0; k < 3; k++) Bb(c, 2.2 - k * 0.25, 0.1, 0.35, "#e2dccf", 0, k * 0.1, zf + 1.0 - k * 0.12, 0.03);
  walls(c, { z, w, d, h, c: wall, y0: base, stone: false });
  roof(c, { y: base + h, z, w, d, h: 0.9, color: "#cfc8b8", wall, trim: GOLD });
  // Columns under a frieze and a pediment with a gold coin in it.
  const cols = 4;
  for (let i = 0; i < cols; i++) {
    const xx = -w / 2 + 0.35 + ((w - 0.7) * i) / (cols - 1);
    cyl(c, 0.12, 0.13, h, WHITE, xx, base, zf + 0.55, 16);
    Bb(c, 0.32, 0.1, 0.32, "#e8e2d6", xx, base, zf + 0.55, 0.03);
  }
  Bb(c, w + 0.3, 0.42, 0.95, wall, 0, base + h, zf + 0.42, 0.04);
  Bb(c, w + 0.34, 0.06, 0.99, GOLD, 0, base + h + 0.42, zf + 0.42, 0.02);
  const ped = grp(c, 0, base + h + 0.48, zf + 0.42);
  for (let i = 0; i < 4; i++) {
    const t = i / 4;
    Bb(ped, (w + 0.3) * (1 - t) - 0.1, 0.16, 0.9, i % 2 ? shade(wall, -0.04) : wall, 0, i * 0.16, 0, 0.03);
  }
  put(c, cylinderGeo(0.2 * s, 0.2 * s, 0.08, 24), GOLD, 0, base + h + 0.75, zf + 0.9, Math.PI / 2);
  door(c, 0, zf + 0.02, { c: GOLD, double: true, w: 1.0, h: Math.min(1.5, h - 0.6), y0: base, lamp: false, step: false });
  for (const side of [-1, 1]) {
    win(c, side * (w / 2 - 0.55), base + 1.0, zf + 0.02, { w: 0.5, h: 0.8, arch: true });
    win(c, side * (w / 4), base + 1.0, z - d / 2 - 0.02, { w: 0.5, h: 0.8, ry: Math.PI });
    lampPost(c, side * 1.5, 2.6);
    put(c, coneGeo(0.3, 0.85, 12), "#2f8a3e", side * 2.85, 0.42, 1.8);
  }
  frontPath(0, zf + 1.2, 1.4, "#e2dccf");
}

function office({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const stone = "#ddd6c6";
  const navy = "#2f4a7a";
  walls(c, { z, w, d, h, c: stone });
  for (let yy = 1.55; yy < h - 0.3; yy += 0.85) Bb(c, w + 0.06, 0.07, d + 0.06, "#c3baa6", 0, yy, z, 0.015);
  for (let yy = 2.0; yy < h - 0.75; yy += 0.85) {
    for (const xx of [-0.85, 0, 0.85]) {
      win(c, xx, yy, zf + 0.02, { w: 0.5, h: 0.55 });
      win(c, xx, yy, z - d / 2 - 0.02, { w: 0.5, h: 0.55, ry: Math.PI });
    }
    for (const side of [-1, 1]) for (const zz of [-1.3, -0.3]) win(c, side * (w / 2 + 0.02), yy, zz, { w: 0.5, h: 0.55, ry: (side * Math.PI) / 2 });
  }
  slidingDoors(c, 0, zf + 0.02, 1.5, 1.25);
  Bb(c, 2.2, 0.12, 0.9, navy, 0, 1.38, zf + 0.42, 0.04);
  for (const side of [-1, 1]) cyl(c, 0.05, 0.05, 1.38, "#c9ccd1", side * 0.95, 0, zf + 0.8, 8);
  Bb(c, w + 0.3, 0.28, d + 0.3, navy, 0, h, z, 0.05);
  Bb(c, w + 0.36, 0.06, d + 0.36, GOLD, 0, h + 0.28, z, 0.02);
  cyl(c, 0.04, 0.04, 1.2, "#8f8a80", 0.8, h + 0.34, z, 8);
  ball(c, 0.08, "#e3352f", 0.8, h + 1.58, z, 10);
  frontPath(0, zf + 0.85, 1.8, "#e8e2d6");
  for (const side of [-1, 1]) {
    Bb(c, 0.8, 0.4, 0.8, "#bdb4a1", side * 2.0, 0, 1.5, 0.05);
    bush(c, side * 2.0, 1.5, 0.8);
    // Flags in the company's colour.
    cyl(c, 0.035, 0.035, 2.6, "#c9ccd1", side * 2.6, 0, 0.3, 8);
    B(c, 0.5, 0.34, 0.03, color, side * 2.6 + 0.27, 2.2, 0.3, 0.01);
  }
  bench(c, -1.2, 2.3);
  tree(c, 2.4, -2.1, 0.85);
}

/** A little forklift facing +x, forks down. */
function forklift(g: Group, x: number, z: number) {
  const o = grp(g, x, 0, z, 0.4);
  Bb(o, 0.75, 0.42, 0.5, "#f2c14e", 0, 0.12, 0, 0.08);
  for (const sx of [-0.25, 0.25]) for (const sz of [-0.26, 0.26]) put(o, cylinderGeo(0.13, 0.13, 0.1, 14), DARK, sx, 0.13, sz, Math.PI / 2);
  for (const sz of [-0.2, 0.2]) Bb(o, 0.04, 0.55, 0.04, DARK, -0.18, 0.54, sz, 0.01);
  Bb(o, 0.45, 0.04, 0.5, DARK, -0.0, 1.08, 0, 0.01);
  for (const sz of [-0.15, 0.15]) Bb(o, 0.05, 1.0, 0.05, "#5a5f6a", 0.42, 0.05, sz, 0.01);
  for (const sz of [-0.12, 0.12]) Bb(o, 0.45, 0.04, 0.08, "#5a5f6a", 0.62, 0.06, sz, 0.01);
}

function warehouse({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const stone = "#ddd6c6";
  walls(c, { z, w, d, h, c: stone });
  roof(c, { y: h, z, w, d, h: 0.8, color, wall: stone, oh: SIGN_EAVE });
  // A roller door, and a side door with a lamp.
  const rx = -w * 0.13;
  Bb(c, 1.9, 1.7, 0.08, "#8a8f96", rx, 0, zf + 0.02, 0.03);
  Bb(c, 1.8, 1.6, 0.06, "#c3c8ce", rx, 0, zf + 0.05, 0.03);
  for (let yy = 0.2; yy < 1.6; yy += 0.18) Bb(c, 1.75, 0.03, 0.03, "#a3a8ae", rx, yy, zf + 0.09, 0.01);
  door(c, w / 2 - 0.6, zf + 0.02, { c: shade(color, -0.3), w: 0.6, h: 1.1 });
  for (const side of [-1, 1]) win(c, side * w * 0.25, 1.4, z - d / 2 - 0.02, { w: 0.7, h: 0.5, ry: Math.PI });
  // Crates on a pallet, barrels, a forklift.
  Bb(c, 1.1, 0.1, 0.9, "#b07a46", 2.1, 0, 1.6, 0.02);
  crate(c, 1.85, 1.6, 0.42, 0.1);
  crate(c, 2.35, 1.6, 0.42, 0.1);
  crate(c, 2.1, 1.6, 0.38, 0.52);
  barrel(c, 2.6, 0.6);
  barrel(c, 2.6, 0.1);
  forklift(c, -1.9, 1.7);
  frontPath(rx, zf + 0.45, 1.9, "#d8d3c6");
  tree(c, -2.5, -2.3, 0.85);
}

function foodtruck({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const wall = "#e8e4da";
  // The kitchen shed at the back.
  walls(c, { z, w, d, h, c: wall });
  roof(c, { y: h, z, w, d, h: 0.7, color: "#8b939c", wall, oh: SIGN_EAVE });
  door(c, -w * 0.32, zf + 0.02, { c: "#6b4a2e", h: 1.1, w: 0.6, lamp: false });
  win(c, w * 0.3, 0.8, zf + 0.02, { w: 0.6, h: 0.5 });
  // The truck, side on, hatch open.
  const t = grp(c, -0.1, 0, 0.95);
  Bb(t, 2.3, 1.1, 1.0, color, -0.15, 0.28, 0, 0.12);
  Bb(t, 0.75, 0.85, 1.0, shade(color, -0.15), 1.35, 0.28, 0, 0.12);
  B(t, 0.06, 0.38, 0.86, GLASS, 1.73, 0.88, 0, 0.02, 1);
  for (const sx of [-0.85, 1.25]) for (const sz of [-0.5, 0.5]) put(t, cylinderGeo(0.2, 0.2, 0.14, 16), DARK, sx, 0.2, sz, Math.PI / 2);
  B(t, 1.1, 0.45, 0.04, DARK, -0.3, 0.95, 0.51, 0.02);
  put(t, rbox(1.3, 0.05, 0.42, 0.015), WHITE, -0.3, 1.26, 0.68, -0.35);
  B(t, 1.2, 0.06, 0.26, "#b07a46", -0.3, 0.72, 0.6, 0.02);
  for (let i = 0; i < 4; i++) ball(t, 0.06, LAMP, -0.8 + i * 0.33, 1.42, 0.52, 8);
  // Two short posts holding the name board up on the roof.
  for (const px of [-0.95, 0.45]) Bb(c, 0.06, 0.12, 0.06, DARK, px, 1.38, 1.15, 0.01);
  chalkboard(c, 1.9, 2.1);
  // A table to eat at.
  cyl(c, 0.04, 0.06, 0.62, "#3a3f4a", -2.2, 0, 2.1, 8);
  cyl(c, 0.34, 0.34, 0.05, WHITE, -2.2, 0.62, 2.1, 18);
  frontPath(-2.2, 2.45, 0.8);
  tree(c, 2.5, -2.4, 0.85);
  bush(c, -2.6, -0.4, 0.8);
}

/** A gear facing +z: a ring with teeth. */
function gear(g: Group, x: number, y: number, z: number, r: number, color: string) {
  put(g, torusGeo(r, r * 0.28, 6, 16), color, x, y, z);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    put(g, rbox(r * 0.4, r * 0.4, r * 0.4, 0.01), color, x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25, z, 0, 0, a);
  }
}

function factory({ c, L, color, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const brick = "#c4704f";
  walls(c, { z, w, d, h, c: brick });
  roof(c, { y: h, z, w, d, h: 1.0, color, wall: brick, oh: SIGN_EAVE });
  door(c, 0, zf + 0.02, { c: "#5a4a3a", double: true, w: 1.3, h: 1.4 });
  for (const side of [-1, 1]) {
    win(c, side * (w / 2 - 0.55), 1.0, zf + 0.02, { w: 0.55, h: 0.7 });
    win(c, side * w * 0.25, 1.0, z - d / 2 - 0.02, { w: 0.55, h: 0.7, ry: Math.PI });
  }
  // A tall chimney stack, banded.
  const cx = w / 2 - 0.45;
  cyl(c, 0.22, 0.28, h + 1.6, "#8a5a44", cx, 0, z - 0.55, 14);
  for (const yy of [h + 0.6, h + 1.3]) cyl(c, 0.27, 0.27, 0.08, "#6b4434", cx, yy, z - 0.55, 14);
  gear(c, -w / 2 + 0.3, h + 0.4, z - d / 2 - 0.06, 0.28, "#8f8a80");
  // A workbench, crates and a barrel out front.
  Bb(c, 1.1, 0.06, 0.45, "#b07a46", -2.0, 0.55, 1.6, 0.02);
  for (const sx of [-0.45, 0.45]) Bb(c, 0.06, 0.55, 0.4, "#7a4e2c", -2.0 + sx, 0, 1.6, 0.015);
  crate(c, 2.0, 1.5);
  crate(c, 2.45, 1.85, 0.34);
  barrel(c, 2.5, 1.0);
  frontPath(0, zf + 0.45, 1.4, "#d8cfb8");
  tree(c, -2.5, -2.2, 0.85);
}

function store({ c, L, frontPath }: ShopArgs) {
  const { w, h, d, z } = L;
  const zf = z + d / 2;
  const blue = "#3b6ccc";
  const wall = "#fbfaf5";
  const k = w / 3.8;
  walls(c, { z, w, d, h, c: wall });
  roof(c, { y: h, z, w, d, h: 1.3, color: blue, wall, oh: SIGN_EAVE });
  emblem(c, -(L.sign.w / 2 + 0.32), L.sign.y, zf + 0.04, 0.2);
  const dx = -0.65 * k;
  slidingDoors(c, dx, zf + 0.02, 1.2, 1.25);
  const wx = 0.95 * k;
  Bb(c, 1.35 * k, 0.95, 0.08, WHITE, wx, 0.3, zf + 0.02, 0.03);
  Bb(c, 1.2 * k, 0.82, 0.06, GLASS, wx, 0.36, zf + 0.05, 0.02, 1);
  for (let i = 0; i < 4; i++) Bb(c, 0.2, 0.24, 0.05, FLOWER[i], wx - 0.4 * k + i * 0.27 * k, 0.42, zf + 0.09, 0.02);
  Bb(c, 1.2 * k, 0.04, 0.05, "#c9ccd1", wx, 0.68, zf + 0.09, 0.01);
  awning(c, 0, 1.47, zf, 3.0 * k, [blue, "#e0483c"], 10);
  for (const side of [-1, 1]) win(c, side * w * 0.25, 1.0, z - d / 2 - 0.02, { w: 0.7, h: 0.7, ry: Math.PI });
  // Fruit crates, a sandwich board.
  crate(c, 1.9, 1.45);
  crate(c, 2.4, 1.6, 0.36);
  for (let i = 0; i < 6; i++) ball(c, 0.07, i % 2 ? "#e0483c" : "#f8d238", 1.78 + (i % 3) * 0.12, 0.47, 1.36 + Math.floor(i / 3) * 0.14, 8);
  chalkboard(c, -2.1, 1.6, "#2f3448");
  pot(c, dx - 0.8, zf + 0.4);
  frontPath(dx, zf + 0.75, 1.3, "#d8cfb8");
  bush(c, 2.3, -1.6, 0.9);
  tree(c, -2.4, -2.1, 0.85);
}

const BUILDERS: Record<ThemeKey, (args: ShopArgs) => void> = {
  restaurant,
  gas,
  travel,
  apartment,
  mall,
  clinic,
  cinema,
  school,
  gifts,
  bank,
  office,
  warehouse,
  foodtruck,
  factory,
  store,
};

/** Builds a themed lot's building, props and front path onto `c` (content) and `r` (root, for the verge). */
export function buildShop(c: Group, r: Group, theme: ThemeKey, L: ShopLayout, s: number, color: string) {
  const frontPath = (x: number, z0: number, w: number, pathColor = "#d8cfb8") => {
    path(c, x, z0, FRONT, w, pathColor);
    Bb(r, w, 0.035, SIDEWALK, pathColor, x, 0, FRONT + SIDEWALK / 2, 0.012);
  };
  BUILDERS[theme]({ c, r, L, s, color, frontPath });
}
