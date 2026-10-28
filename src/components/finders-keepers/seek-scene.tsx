"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { TAP_ALLOWANCE, type SeekBlock, type SeekScene, type SeekTag } from "@/lib/finders-keepers";
import { TownMaterial } from "@/components/world/town-material";

/** What a tap landed on, as the HUD needs to know it. */
export type SeekTap = SeekTag | { kind: "miss" };

interface SeekSceneProps {
  scene: SeekScene;
  found: boolean[];
  coins: boolean[];
  opened: boolean[];
  /** Taps only count while playing; the intro and results windows sit over the canvas. */
  active: boolean;
  /** The item a hint charm is pointing at, or null. `key` restarts the beam for a new hint. */
  hint: { item: number; key: number } | null;
  onTap: (tap: SeekTap, at: { clientX: number; clientY: number }) => void;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A tap that moved further than this (px) was an orbit drag, not a tap. */
const TAP_SLOP = 6;
const OPEN_SECONDS = 0.35;
const FOUND_SECONDS = 0.7;
const HINT_SECONDS = 6;

const box = new THREE.BoxGeometry(1, 1, 1);
const scratch = new THREE.Object3D();
const scratchColor = new THREE.Color();

/**
 * Writes one box at its pose for an open amount (0 shut → 1 open) and a found
 * amount (0 in place → 1 gone). A found item pops up and out about its own
 * centre; gone, it is parked far below the ground at a sliver of scale,
 * because a zero-scale matrix can't be inverted for picking.
 */
function writeBlock(
  mesh: THREE.InstancedMesh,
  i: number,
  b: SeekBlock,
  open: number,
  found: number,
  centre: THREE.Vector3 | null,
) {
  let x = b.x;
  let y = b.y;
  let z = b.z;
  let sx = b.sx;
  let sy = b.sy;
  let sz = b.sz;
  if (b.opens && open > 0) {
    const [dx, dy, dz] = b.opens.d;
    const [kx, ky, kz] = b.opens.s ?? [1, 1, 1];
    x += dx * open;
    y += dy * open;
    z += dz * open;
    sx *= 1 + (kx - 1) * open;
    sy *= 1 + (ky - 1) * open;
    sz *= 1 + (kz - 1) * open;
  }
  if (found >= 1) {
    scratch.position.set(x, -100, z);
    scratch.scale.set(1e-3, 1e-3, 1e-3);
  } else if (found > 0 && centre) {
    // Up to 1.4× while rising, then shrinking away to nothing.
    const k = found < 0.35 ? 1 + 0.4 * (found / 0.35) : 1.4 * (1 - (found - 0.35) / 0.65);
    const rise = 0.7 * Math.min(1, found / 0.35);
    scratch.position.set(centre.x + (x - centre.x) * k, centre.y + (y - centre.y) * k + rise, centre.z + (z - centre.z) * k);
    scratch.scale.set(Math.max(1e-3, sx * k), Math.max(1e-3, sy * k), Math.max(1e-3, sz * k));
  } else {
    scratch.position.set(x, y, z);
    scratch.scale.set(sx, sy, sz);
  }
  scratch.updateMatrix();
  mesh.setMatrixAt(i, scratch.matrix);
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Which thing a box belongs to, as one key: "item:3", "coin:0", "container:5". */
const keyOf = (tag: SeekTag) => `${tag.kind}:${tag.index}`;

/**
 * Every box in the square in one instanced mesh, the way Money Town draws
 * its lots: one draw call, picking by instance id. Opening a container and
 * finding an item rewrite only their own boxes, eased over a few frames.
 * There is deliberately no hover highlight — on a hard level, the cursor
 * must not give anything away.
 */
function Square({ scene, found, coins, opened, active, onTap }: Omit<SeekSceneProps, "hint">) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const reducedMotion = useMemo(prefersReducedMotion, []);
  const { blocks } = scene;

  /** Box indices per item, coin and container, and the boxes each container moves. */
  const groups = useMemo(() => {
    const byTag = new Map<string, number[]>();
    const moves = new Map<number, number[]>();
    blocks.forEach((b, i) => {
      if (b.tag) {
        const k = keyOf(b.tag);
        byTag.set(k, [...(byTag.get(k) ?? []), i]);
      }
      if (b.opens) moves.set(b.opens.container, [...(moves.get(b.opens.container) ?? []), i]);
    });
    return { byTag, moves };
  }, [blocks]);

  const centres = useMemo(
    () => ({
      item: scene.items.map((it) => new THREE.Vector3(it.x, it.y, it.z)),
      coin: scene.coins.map((c) => new THREE.Vector3(c.x, c.y, c.z)),
    }),
    [scene],
  );

  // The state each box is drawn in, and animations in flight: key → start time (-1 = not started yet).
  const openAmount = useRef<number[]>([]);
  const foundAmount = useRef<Map<string, number>>(new Map());
  const running = useRef<Map<string, number>>(new Map());

  const draw = (mesh: THREE.InstancedMesh, i: number) => {
    const b = blocks[i];
    const open = b.opens ? (openAmount.current[b.opens.container] ?? 0) : 0;
    const tag = b.tag && b.tag.kind !== "container" ? b.tag : null;
    const gone = tag ? (foundAmount.current.get(keyOf(tag)) ?? 0) : 0;
    const centre = tag ? (tag.kind === "item" ? centres.item[tag.index] : centres.coin[tag.index]) : null;
    writeBlock(mesh, i, b, open, gone, centre);
  };

  // First draw: every box shut and in place, colours once.
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    openAmount.current = scene.containers.map(() => 0);
    foundAmount.current = new Map();
    running.current = new Map();
    blocks.forEach((b, i) => {
      draw(mesh, i);
      mesh.setColorAt(i, scratchColor.set(b.color));
    });
    mesh.count = blocks.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
    // draw only reads refs and the scene, which is this effect's own dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, scene, invalidate]);

  // State changes: newly opened or found things animate; anything reset (play again) snaps back.
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const touched: number[] = [];
    const start = (key: string) => {
      if (reducedMotion) return false;
      running.current.set(key, -1);
      return true;
    };
    opened.forEach((isOpen, c) => {
      const now = openAmount.current[c] ?? 0;
      if (isOpen && now === 0 && !running.current.has(`open:${c}`)) {
        if (!start(`open:${c}`)) openAmount.current[c] = 1;
        touched.push(...(groups.moves.get(c) ?? []));
      } else if (!isOpen && now !== 0) {
        openAmount.current[c] = 0;
        running.current.delete(`open:${c}`);
        touched.push(...(groups.moves.get(c) ?? []));
      }
    });
    const sync = (kind: "item" | "coin", flags: boolean[]) =>
      flags.forEach((isFound, index) => {
        const key = `${kind}:${index}`;
        const now = foundAmount.current.get(key) ?? 0;
        if (isFound && now === 0 && !running.current.has(key)) {
          if (!start(key)) foundAmount.current.set(key, 1);
          touched.push(...(groups.byTag.get(key) ?? []));
        } else if (!isFound && now !== 0) {
          foundAmount.current.delete(key);
          running.current.delete(key);
          touched.push(...(groups.byTag.get(key) ?? []));
        }
      });
    sync("item", found);
    sync("coin", coins);
    if (touched.length === 0) return;
    touched.forEach((i) => draw(mesh, i));
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, found, coins, groups, reducedMotion, invalidate]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || running.current.size === 0) return;
    const t = clock.elapsedTime;
    for (const [key, began] of running.current) {
      if (began < 0) running.current.set(key, t);
      const elapsed = t - (began < 0 ? t : began);
      if (key.startsWith("open:")) {
        const c = Number(key.slice(5));
        const p = Math.min(1, elapsed / OPEN_SECONDS);
        openAmount.current[c] = ease(p);
        (groups.moves.get(c) ?? []).forEach((i) => draw(mesh, i));
        if (p >= 1) running.current.delete(key);
      } else {
        const p = Math.min(1, elapsed / FOUND_SECONDS);
        foundAmount.current.set(key, p);
        (groups.byTag.get(key) ?? []).forEach((i) => draw(mesh, i));
        if (p >= 1) running.current.delete(key);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    // Lids stand clear of where they began, so picking needs the new bounds.
    if (running.current.size === 0) mesh.computeBoundingSphere();
    else invalidate();
  });

  /**
   * What a tap means, most specific first: a lost thing or coin itself; a
   * container not yet opened; near enough to a lost thing that is out in the
   * open (fingers are wider than a key); an opened container (nothing); and
   * otherwise a miss.
   */
  const resolve = (e: ThreeEvent<MouseEvent>): SeekTap | null => {
    const b = e.instanceId === undefined ? undefined : blocks[e.instanceId];
    const tag = b?.tag;
    if (tag?.kind === "item" && !found[tag.index]) return tag;
    if (tag?.kind === "coin" && !coins[tag.index]) return tag;
    if (tag?.kind === "container" && !opened[tag.index]) return tag;
    const visible = (inside?: number) => inside === undefined || opened[inside];
    let best: SeekTap | null = null;
    let bestD = TAP_ALLOWANCE;
    scene.items.forEach((it, index) => {
      if (found[index] || !visible(it.inside)) return;
      const d = e.point.distanceTo(centres.item[index]);
      if (d < bestD) [best, bestD] = [{ kind: "item", index }, d];
    });
    scene.coins.forEach((c, index) => {
      if (coins[index] || !visible(c.inside)) return;
      const d = e.point.distanceTo(centres.coin[index]);
      if (d < bestD) [best, bestD] = [{ kind: "coin", index }, d];
    });
    if (best) return best;
    if (tag?.kind === "container") return null;
    return { kind: "miss" };
  };

  return (
    <instancedMesh
      ref={ref}
      args={[box, undefined, blocks.length]}
      castShadow
      receiveShadow
      onClick={(e) => {
        if (!active || e.delta > TAP_SLOP) return;
        e.stopPropagation();
        const tap = resolve(e);
        if (tap) onTap(tap, { clientX: e.nativeEvent.clientX, clientY: e.nativeEvent.clientY });
      }}
    >
      <TownMaterial />
    </instancedMesh>
  );
}

/** A hint charm's beam: a pale gold column of light through the lost thing, pulsing, for a few seconds. */
function HintBeam({ scene, hint }: Pick<SeekSceneProps, "scene" | "hint">) {
  const ref = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const invalidate = useThree((s) => s.invalidate);
  const began = useRef<number | null>(null);
  const item = hint ? scene.items[hint.item] : null;

  useEffect(() => {
    began.current = null;
    invalidate();
  }, [hint, invalidate]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || !material.current) return;
    if (!item) {
      mesh.visible = false;
      return;
    }
    if (began.current === null) began.current = clock.elapsedTime;
    const t = clock.elapsedTime - began.current;
    mesh.visible = t < HINT_SECONDS;
    if (!mesh.visible) return;
    // Pulses, and fades out over its last second.
    const fade = Math.min(1, HINT_SECONDS - t);
    material.current.opacity = (0.22 + 0.16 * Math.sin(t * 5)) * fade;
    invalidate();
  });

  return (
    <mesh ref={ref} position={item ? [item.x, item.y + 4, item.z] : [0, -50, 0]} raycast={() => null} visible={false}>
      <boxGeometry args={[0.55, 8, 0.55]} />
      <meshBasicMaterial ref={material} color="#ffe680" transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * Frames the square, then lets you go anywhere in it: a full 360° orbit, low
 * enough to look under a bench, close enough to read a key, panning with a
 * right-drag or two fingers, and zoom towards the cursor so you can dive at
 * what you are looking at. The pan is kept inside the square.
 */
function CameraRig({ halfW, halfD }: { halfW: number; halfD: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const controls = useRef<OrbitControlsImpl>(null);
  const aspect = size.width / Math.max(1, size.height);
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fit = (w: number, d: number) =>
    Math.max((w * 0.9 + d * 0.35) / (halfTan * aspect), (d * 0.72 + w * 0.1 + 3.5) / halfTan);
  const distance = fit(halfW, halfD);
  const sideOn = fit(halfD, halfW);

  useEffect(() => {
    const dir = new THREE.Vector3(0.55, 0.8, 1).normalize();
    camera.position.copy(dir.multiplyScalar(distance));
    camera.lookAt(0, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [halfW, halfD, camera]);

  const lo = useMemo(() => new THREE.Vector3(-halfW + 1, 0, -halfD + 1), [halfW, halfD]);
  const hi = useMemo(() => new THREE.Vector3(halfW - 1, 3, halfD - 1), [halfW, halfD]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={[0, 0, 0]}
      enablePan
      screenSpacePanning={false}
      zoomToCursor
      enableDamping
      dampingFactor={0.12}
      minDistance={1.6}
      maxDistance={Math.max(distance, sideOn) * 1.2}
      minPolarAngle={0.15}
      maxPolarAngle={1.5}
      rotateSpeed={0.7}
      zoomSpeed={1.6}
      onChange={() => {
        const c = controls.current;
        if (!c) return;
        // Keep the pan inside the square: move camera and target together.
        const before = c.target.clone();
        c.target.clamp(lo, hi);
        if (!before.equals(c.target)) camera.position.add(c.target.clone().sub(before));
      }}
    />
  );
}

export default function SeekSceneView({ scene, found, coins, opened, active, hint, onTap }: SeekSceneProps) {
  const reach = scene.radius + 3;
  return (
    <Canvas
      shadows
      flat
      dpr={[1, 1.5]}
      frameloop="demand"
      camera={{ fov: 35, near: 0.1, far: 400, position: [30, 26, 40] }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
    >
      {/* Money Town's daylight: tops show their colour as written, shadows half as bright. */}
      <hemisphereLight color="#ffffff" groundColor="#b8ae94" intensity={1.57} />
      <directionalLight
        position={[scene.radius * 0.6, scene.radius * 1.7, scene.radius * 0.9]}
        color="#fffaf0"
        intensity={1.57}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={1}
        shadow-camera-far={scene.radius * 5}
      />
      <Square scene={scene} found={found} coins={coins} opened={opened} active={active} onTap={onTap} />
      <HintBeam scene={scene} hint={hint} />
      <CameraRig halfW={scene.halfW} halfD={scene.halfD} />
    </Canvas>
  );
}
