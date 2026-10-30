"use client";

import * as THREE from "three";
import { asWritten } from "./material";

const written = (hex: string) => asWritten(new THREE.Color(), hex);
const LIGHTS = {
  sky: written("#ffffff"),
  ground: written("#7a9a68"),
  sun: written("#fff3dc"),
  nightSky: written("#7f95dd"),
  nightGround: written("#1f2645"),
  nightSun: written("#b9c6ff"),
};

/**
 * Day: the mockup's soft daylight — a white sky over green-tinted bounce
 * light, and a warm sun front-right, so the facades facing the camera are
 * lit. (The mockup's intensities times π: r128's legacy lights.)
 * Night: dim blue moonlight, so the lit windows and signs carry the scene.
 * `moon` brightens that for a scene you have to search in the dark.
 */
export function TownLights({ radius, night, moon = 1 }: { radius: number; night: boolean; moon?: number }) {
  const reach = radius + 4;
  return (
    <>
      <hemisphereLight
        color={night ? LIGHTS.nightSky : LIGHTS.sky}
        groundColor={night ? LIGHTS.nightGround : LIGHTS.ground}
        intensity={night ? 0.85 * moon : 2.26}
      />
      <directionalLight
        position={[radius * 0.6, radius * 1.7, radius * 0.9]}
        color={night ? LIGHTS.nightSun : LIGHTS.sun}
        intensity={night ? 0.8 * moon : 2.76}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={1}
        shadow-camera-far={radius * 5}
      />
    </>
  );
}
