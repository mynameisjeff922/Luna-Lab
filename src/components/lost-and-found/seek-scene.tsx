"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { TAP_ALLOWANCE, type LevelInfo } from "@/lib/lost-and-found";
import { FreeCamera, type ViewControls } from "@/components/world/free-camera";
import { TownLights } from "@/components/world/kit/lights";
import { makeLotMaterial } from "@/components/world/kit/material";
import { SignMesh } from "@/components/world/kit/signs";
import { buildLevel } from "./levels";
import { disposeScene, type BuiltScene, type Container, type MovingPart, type Piece } from "./levels/stage";

/** What a tap landed on, as the page needs to know it. */
export type SeekTap = { kind: "item" | "coin"; index: number } | { kind: "container"; index: number; name: string } | { kind: "miss" };

type TapAt = { clientX: number; clientY: number };

interface SeekSceneProps {
  level: LevelInfo;
  found: boolean[];
  coins: boolean[];
  /** Containers opened so far. */
  opened: number[];
  /** Taps only count while playing; the intro and results windows sit over the canvas. */
  active: boolean;
  /** The item a hint is pointing at, or null. `key` restarts the beam for a new hint. */
  hint: { item: number; key: number } | null;
  onTap: (tap: SeekTap, at: TapAt) => void;
  view: RefObject<ViewControls | null>;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A tap that moved further than this (px) was a drag of the map, not a tap. */
const TAP_SLOP = 6;
const OPEN_SECONDS = 0.45;
const FOUND_SECONDS = 0.7;
const HINT_SECONDS = 6;

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Something to pick up, as a mesh of its own. There is deliberately no hover
 * highlight: on these levels the cursor must not give anything away. Found,
 * it pops up about its own centre and is gone. Shut in a container, it isn't
 * drawn at all until that's opened.
 */
function Collectable({ piece, gone, onHit, material }: { piece: Piece; gone: boolean; onHit: (e: ThreeEvent<MouseEvent>) => void; material: THREE.Material }) {
  const ref = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const [vanished, setVanished] = useState(false);
  const started = useRef<number | null>(null);
  const reducedMotion = useMemo(prefersReducedMotion, []);

  useEffect(() => {
    if (gone && reducedMotion) setVanished(true);
    if (!gone) {
      started.current = null;
      setVanished(false);
    }
    invalidate();
  }, [gone, reducedMotion, invalidate]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || !gone || vanished) return;
    if (started.current === null) started.current = clock.elapsedTime;
    const p = Math.min(1, (clock.elapsedTime - started.current) / FOUND_SECONDS);
    // Up to 1.4× while rising, then shrinking away to nothing.
    const k = p < 0.35 ? 1 + 0.4 * (p / 0.35) : 1.4 * (1 - (p - 0.35) / 0.65);
    mesh.scale.setScalar(Math.max(1e-3, k));
    mesh.position.y = piece.centre.y + 0.7 * Math.min(1, p / 0.35);
    if (p >= 1) setVanished(true);
    invalidate();
  });

  if (vanished) return null;
  return (
    <mesh ref={ref} geometry={piece.geometry} material={material} position={piece.centre} castShadow receiveShadow onClick={onHit} />
  );
}

/** A lid, flap or door: eases from shut to open about its pivot. */
function Mover({ part, opened, material, onHit }: { part: MovingPart; opened: boolean; material: THREE.Material; onHit: (e: ThreeEvent<MouseEvent>) => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const amount = useRef(0);
  const reducedMotion = useMemo(prefersReducedMotion, []);

  const pose = (mesh: THREE.Mesh, t: number) => {
    const { rx = 0, ry = 0, rz = 0, dy = 0, sx = 1, sy = 1, sz = 1 } = part.open;
    mesh.position.set(part.pivot.x, part.pivot.y + dy * t, part.pivot.z);
    mesh.rotation.set(rx * t, ry * t, rz * t);
    mesh.scale.set(1 + (sx - 1) * t, 1 + (sy - 1) * t, 1 + (sz - 1) * t);
  };

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    if (!opened || reducedMotion) {
      amount.current = opened ? 1 : 0;
      pose(mesh, amount.current);
    }
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, reducedMotion, invalidate]);

  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh || !opened || amount.current >= 1) return;
    amount.current = Math.min(1, amount.current + Math.min(delta, 0.1) / OPEN_SECONDS);
    pose(mesh, ease(amount.current));
    invalidate();
  });

  return <mesh ref={ref} geometry={part.geometry} material={material} castShadow receiveShadow onClick={onHit} />;
}

function ContainerMesh({ box, opened, material, onHit }: { box: Container; opened: boolean; material: THREE.Material; onHit: (e: ThreeEvent<MouseEvent>) => void }) {
  return (
    <>
      {box.body && <mesh geometry={box.body} material={material} castShadow receiveShadow onClick={onHit} />}
      {box.parts.map((part, i) => (
        <Mover key={i} part={part} opened={opened} material={material} onHit={onHit} />
      ))}
    </>
  );
}

/** A hint's beam: a pale gold column of light through the lost thing, pulsing, for a few seconds. */
function HintBeam({ scene, hint }: { scene: BuiltScene; hint: SeekSceneProps["hint"] }) {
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
    material.current.opacity = (0.26 + 0.16 * Math.sin(t * 5)) * Math.min(1, HINT_SECONDS - t);
    invalidate();
  });

  return (
    <mesh ref={ref} position={item ? [item.centre.x, 5, item.centre.z] : [0, -50, 0]} raycast={() => null} visible={false}>
      <cylinderGeometry args={[0.32, 0.32, 10, 12]} />
      <meshBasicMaterial ref={material} color="#ffe680" transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Level({ level, found, coins, opened, active, hint, onTap, view }: SeekSceneProps) {
  const invalidate = useThree((s) => s.invalidate);
  const scene = useMemo(() => buildLevel(level), [level]);
  useEffect(() => () => disposeScene(scene), [scene]);
  const look = useMemo(makeLotMaterial, []);
  useEffect(() => () => look.material.dispose(), [look]);
  useLayoutEffect(() => {
    look.night.value = level.night ? 1 : 0;
    invalidate();
  }, [look, level.night, invalidate]);

  const shown = (inside?: number) => inside === undefined || opened.includes(inside);

  const tap = (e: ThreeEvent<MouseEvent>, what: SeekTap | null) => {
    e.stopPropagation();
    if (!active || e.delta > TAP_SLOP || !what) return;
    onTap(what, { clientX: e.nativeEvent.clientX, clientY: e.nativeEvent.clientY });
  };

  /** The lost thing within a finger's width of a tap, if any: fingers are wider than a key. */
  const nearby = (point: THREE.Vector3): SeekTap | null => {
    let best: SeekTap | null = null;
    let bestD = TAP_ALLOWANCE;
    const look = (pieces: Piece[], taken: boolean[], kind: "item" | "coin") =>
      pieces.forEach((piece, index) => {
        if (taken[index] || !shown(piece.inside)) return;
        const d = point.distanceTo(piece.centre);
        if (d < bestD) [best, bestD] = [{ kind, index }, d];
      });
    look(scene.items, found, "item");
    look(scene.coins, coins, "coin");
    return best;
  };

  return (
    <>
      <TownLights radius={scene.radius} night={level.night} moon={1.5} />
      <mesh
        geometry={scene.scenery}
        material={look.material}
        castShadow
        receiveShadow
        onClick={(e) => tap(e, nearby(e.point) ?? { kind: "miss" })}
      />
      {scene.items.map(
        (piece, index) =>
          shown(piece.inside) && (
            <Collectable key={index} piece={piece} gone={found[index]} material={look.material} onHit={(e) => tap(e, { kind: "item", index })} />
          ),
      )}
      {scene.coins.map(
        (piece, index) =>
          shown(piece.inside) && (
            <Collectable key={index} piece={piece} gone={coins[index]} material={look.material} onHit={(e) => tap(e, { kind: "coin", index })} />
          ),
      )}
      {scene.containers.map((box, index) => (
        <ContainerMesh
          key={index}
          box={box}
          opened={opened.includes(index)}
          material={look.material}
          // An opened container is just scenery that doesn't cost a miss.
          onHit={(e) => tap(e, opened.includes(index) ? nearby(e.point) : { kind: "container", index, name: box.name })}
        />
      ))}
      <SignMesh signs={scene.signs} />
      <HintBeam scene={scene} hint={hint} />
      <FreeCamera halfW={scene.halfW} halfD={scene.halfD} minDistance={1.2} view={view} />
    </>
  );
}

export default function SeekScene(props: SeekSceneProps) {
  return (
    <Canvas
      shadows
      // Money Town's colours as written: no tone mapping, linear output.
      flat
      linear
      dpr={[1, 1.5]}
      frameloop="demand"
      camera={{ fov: 35, near: 0.1, far: 400, position: [30, 26, 40] }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
    >
      <Level {...props} />
    </Canvas>
  );
}
