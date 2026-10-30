"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

/** What the buttons over a scene can do to its camera. */
export interface ViewControls {
  /** Turns the view round the point in the middle of the screen. */
  turn: (radians: number) => void;
  /** Back to the view the scene opened on. */
  reset: () => void;
}

interface FreeCameraProps {
  halfW: number;
  halfD: number;
  /** How close you can get to the ground. */
  minDistance: number;
  /** Filled in with the view's controls, for the buttons over the scene. */
  view?: RefObject<ViewControls | null>;
}

const up = new THREE.Vector3(0, 1, 0);
const offset = new THREE.Vector3();

/**
 * The camera both 3D scenes use, moved like a map: drag or one finger to go
 * anywhere on the ground, scroll or pinch to zoom (a scroll zooms towards the
 * cursor), right-drag or two fingers to turn and tilt, a full 360°. The point
 * it looks at stays over the ground, so you can't lose the scene.
 */
export function FreeCamera({ halfW, halfD, minDistance, view }: FreeCameraProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<OrbitControlsImpl>(null);
  const aspect = size.width / Math.max(1, size.height);
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Far enough that the width fits a narrow phone, and the height (plus the
  // tallest tower) a wide desktop. Seen at an angle, the depth adds a little
  // to the width on screen, and the width a little to the height.
  const fit = (w: number, d: number) =>
    Math.max((w * 0.9 + d * 0.35) / (halfTan * aspect), (d * 0.72 + w * 0.1 + 3.5) / halfTan);
  const distance = fit(halfW, halfD);
  // The same framing from the side, once the camera has turned round 90°.
  const sideOn = fit(halfD, halfW);

  const frame = () => {
    camera.position.copy(new THREE.Vector3(0.55, 0.8, 1).normalize().multiplyScalar(distance));
    controls.current?.target.set(0, 0, 0);
    camera.lookAt(0, 0, 0);
    controls.current?.update();
    invalidate();
  };

  // Only re-frame when the ground itself changes size, not on every resize.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(frame, [halfW, halfD, camera]);

  /** Radians still to turn: the buttons ease round rather than snapping. */
  const turning = useRef(0);
  useEffect(() => {
    if (!view) return;
    view.current = {
      turn: (radians) => {
        turning.current += radians;
        invalidate();
      },
      reset: () => {
        turning.current = 0;
        frame();
      },
    };
    return () => {
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, distance]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c || Math.abs(turning.current) < 1e-3) return;
    const step = turning.current * Math.min(1, Math.min(delta, 0.1) * 9);
    turning.current -= step;
    offset.copy(camera.position).sub(c.target).applyAxisAngle(up, step);
    camera.position.copy(c.target).add(offset);
    c.update();
    invalidate();
  });

  const lo = useMemo(() => new THREE.Vector3(-halfW, 0, -halfD), [halfW, halfD]);
  const hi = useMemo(() => new THREE.Vector3(halfW, 3, halfD), [halfW, halfD]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={[0, 0, 0]}
      mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
      touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      enablePan
      // Dragging slides over the ground, not up the screen into the sky.
      screenSpacePanning={false}
      zoomToCursor
      enableDamping
      dampingFactor={0.12}
      minDistance={minDistance}
      // Room to zoom out far enough that it all fits side-on too.
      maxDistance={Math.max(distance, sideOn) * 1.35}
      // Nearly overhead to nearly level, and all the way round: no azimuth limits.
      minPolarAngle={0.15}
      maxPolarAngle={1.5}
      rotateSpeed={0.7}
      zoomSpeed={1.4}
      onChange={() => {
        const c = controls.current;
        if (!c) return;
        // Stay over the ground: camera and target move together, so the view doesn't tilt at the edge.
        const before = c.target.clone();
        c.target.clamp(lo, hi);
        if (!before.equals(c.target)) camera.position.add(c.target.clone().sub(before));
      }}
    />
  );
}
