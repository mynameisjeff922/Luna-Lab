import * as THREE from "three";

// ── The building kit's core: parts, groups and merging ──────────────────────
// Only town-scene.tsx (loaded through next/dynamic) imports the kit, so three.js
// stays off every other page.
//
// A lot is built the way the mockup built it — rounded boxes, cylinders and
// spheres put into nested groups — but nothing becomes a mesh. Each `put`
// records a part (shared geometry, colour, glow, world matrix), and `merge`
// bakes every part of the lot into ONE geometry with vertex colours, so the
// whole lot is one draw call however many hundred parts it has.

/** What lights up: nothing, window glass (at night), or a lamp (always a little, more at night). */
export type Glow = 0 | 1 | 2;

interface Part {
  geo: THREE.BufferGeometry;
  rgb: [number, number, number];
  glow: Glow;
  matrix: THREE.Matrix4;
}

/** A place to put parts: the lot's part list, and where this group sits in it. */
export interface Group {
  parts: Part[];
  matrix: THREE.Matrix4;
}

export function root(): Group {
  return { parts: [], matrix: new THREE.Matrix4() };
}

const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);

function local(x: number, y: number, z: number, rx: number, ry: number, rz: number, s = one) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), s);
}

/** A child group at (x, y, z), turned `ry` about y. */
export function grp(g: Group, x: number, y: number, z: number, ry = 0): Group {
  return { parts: g.parts, matrix: g.matrix.clone().multiply(local(x, y, z, 0, ry, 0)) };
}

/** A child group scaled uniformly about its origin. */
export function scaled(g: Group, k: number): Group {
  return { parts: g.parts, matrix: g.matrix.clone().multiply(local(0, 0, 0, 0, 0, 0, new THREE.Vector3(k, k, k))) };
}

// ── Colour ──
// Hex colours are used exactly as written (the scene renders with linear
// output), so a lot looks the way the approved mockup drew it.

const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}

// ── Deterministic randomness, so a lot looks the same every time it's built ──

let state = 1;
export function seed(n: number) {
  state = n;
}
export function rnd() {
  state |= 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ── Geometry, shared and cached ──
// Every cached geometry is non-indexed with only position and normal, ready to merge.

function prepared(geo: THREE.BufferGeometry) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(flat.attributes)) {
    if (name !== "position" && name !== "normal") flat.deleteAttribute(name);
  }
  return flat;
}

const geos = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let geo = geos.get(key);
  if (!geo) {
    geo = prepared(make());
    geos.set(key, geo);
  }
  return geo;
}

function roundedRect(w: number, h: number, r: number) {
  r = Math.max(0.0005, Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005));
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/**
 * A box with rounded edges, centred on the origin. Small parts get a single
 * chamfer rather than a full curve — at town zoom the difference can't be
 * seen, and it keeps a lot's triangle count down on a phone.
 */
export function rbox(w: number, h: number, d: number, r = 0.05) {
  r = Math.min(r, w * 0.3, h * 0.3, d * 0.3);
  const key = `b${[w, h, d, r].map((v) => v.toFixed(3)).join()}`;
  return cached(key, () => {
    if (r < 0.004) return new THREE.BoxGeometry(w, h, d);
    const fine = r >= 0.03 && Math.max(w, h, d) >= 0.5;
    const geo = new THREE.ExtrudeGeometry(roundedRect(w - 2 * r, h - 2 * r, r * 0.8), {
      depth: Math.max(0.001, d - 2 * r),
      bevelEnabled: true,
      bevelThickness: r,
      bevelSize: r,
      bevelSegments: fine ? 2 : 1,
      curveSegments: fine ? 3 : 1,
    });
    geo.center();
    return geo;
  });
}

/** A plain box: roof tiles, where a bevel would cost triangles nobody sees. */
export function plainBox(w: number, h: number, d: number) {
  return cached(`p${[w, h, d].map((v) => v.toFixed(3)).join()}`, () => new THREE.BoxGeometry(w, h, d));
}

export function cylinderGeo(rt: number, rb: number, h: number, seg = 16, thetaStart = 0, thetaLength = Math.PI * 2) {
  const key = `c${[rt, rb, h, seg, thetaStart, thetaLength].map((v) => v.toFixed(3)).join()}`;
  return cached(key, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, false, thetaStart, thetaLength));
}

export function sphereGeo(r: number, seg = 14) {
  return cached(`s${r.toFixed(3)},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.75))));
}

/** A cone; `open` with a theta range gives one wedge of an umbrella. */
export function coneGeo(r: number, h: number, seg: number, open = false, thetaStart = 0, thetaLength = Math.PI * 2) {
  const key = `k${[r, h, seg, thetaStart, thetaLength].map((v) => v.toFixed(3)).join()}${open}`;
  return cached(key, () => new THREE.ConeGeometry(r, h, seg, 1, open, thetaStart, thetaLength));
}

/** A torus in the xy plane (facing +z); `arc` < 2π gives part of a ring, from +x anticlockwise. */
export function torusGeo(r: number, tube: number, radial: number, tubular: number, arc = Math.PI * 2) {
  return cached(`t${[r, tube, radial, tubular, arc.toFixed(3)].join()}`, () => new THREE.TorusGeometry(r, tube, radial, tubular, arc));
}

/** A one-off geometry (gable ends, pediments) made ready to merge. Not cached: each is built once per lot. */
export const forMerge = prepared;

// ── Putting parts ──

export function put(
  g: Group,
  geo: THREE.BufferGeometry,
  color: string,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  glow: Glow = 0,
) {
  g.parts.push({ geo, rgb: rgb(color), glow, matrix: g.matrix.clone().multiply(local(x, y, z, rx, ry, rz)) });
}

/** Rounded box centred at (x, y, z). */
export const B = (g: Group, w: number, h: number, d: number, c: string, x: number, y: number, z: number, r = 0.05, glow: Glow = 0) =>
  put(g, rbox(w, h, d, r), c, x, y, z, 0, 0, 0, glow);
/** Rounded box standing on y0. */
export const Bb = (g: Group, w: number, h: number, d: number, c: string, x: number, y0: number, z: number, r = 0.05, glow: Glow = 0) =>
  B(g, w, h, d, c, x, y0 + h / 2, z, r, glow);
/** Cylinder standing on y0. */
export const cyl = (g: Group, rt: number, rb: number, h: number, c: string, x: number, y0: number, z: number, seg = 16) =>
  put(g, cylinderGeo(rt, rb, h, seg), c, x, y0 + h / 2, z);
export const ball = (g: Group, r: number, c: string, x: number, y: number, z: number, seg = 14) =>
  put(g, sphereGeo(r, seg), c, x, y, z);

// ── Merging ──

const v = new THREE.Vector3();
const n = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();

/**
 * Bakes every part into one geometry: positions and normals transformed,
 * a colour per vertex, and a glow flag the material lights up at night.
 */
export function merge(parts: Part[]): THREE.BufferGeometry {
  let count = 0;
  for (const p of parts) count += p.geo.attributes.position.count;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const color = new Uint8Array(count * 3);
  const glow = new Uint8Array(count);
  let o = 0;
  for (const p of parts) {
    const pos = p.geo.attributes.position.array;
    const nrm = p.geo.attributes.normal.array;
    const m = p.matrix;
    normalMatrix.getNormalMatrix(m);
    const vertices = p.geo.attributes.position.count;
    const lit = p.glow === 2 ? 255 : p.glow === 1 ? 128 : 0;
    for (let i = 0; i < vertices; i++) {
      v.fromArray(pos, i * 3).applyMatrix4(m).toArray(position, (o + i) * 3);
      n.fromArray(nrm, i * 3).applyMatrix3(normalMatrix).normalize().toArray(normal, (o + i) * 3);
      color[(o + i) * 3] = p.rgb[0];
      color[(o + i) * 3 + 1] = p.rgb[1];
      color[(o + i) * 3 + 2] = p.rgb[2];
      glow[o + i] = lit;
    }
    o += vertices;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3, true));
  geometry.setAttribute("glow", new THREE.BufferAttribute(glow, 1, true));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
