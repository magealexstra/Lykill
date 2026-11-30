/**
 * lykillApi.camera.ts -- the channel's hold on the viewport's camera: where it stands and what it orbits, and the
 * view selector's presets. `CameraProbe` stands inside the R3F canvas with the orbit controls and the selector's
 * setter in hand; `cameraNow` reads the camera and the controls' target, `viewPreset` presses a preset as the
 * selector's button does.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CameraControllerProps } from '@/components/viewport/CameraController';

type ViewPreset = NonNullable<CameraControllerProps['targetView']>;

interface Held {
  controls: React.RefObject<OrbitControlsImpl | null>;
  setView: (view: ViewPreset) => void;
  camera: () => { x: number; y: number; z: number };
}

let held: Held | null = null;

export const VIEW_PRESETS: readonly ViewPreset[] = ['top', 'front', 'side', 'perspective'];

/** Mounted once inside the canvas; keeps the controls and the selector's setter for the channel. Renders nothing. */
export function CameraProbe({ controlsRef, setView }: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  setView: (view: ViewPreset) => void;
}): null {
  const { camera } = useThree();
  held = { controls: controlsRef, setView, camera: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }) };
  return null;
}

const round = (v: number): number => Math.round(v * 100) / 100;

/** The camera's position and the point it orbits, mm, world frame. */
export function cameraNow(): Record<string, unknown> {
  if (!held) return { error: 'the viewport is not mounted' };
  const target = held.controls.current?.target;
  const position = held.camera();
  return {
    position: { x: round(position.x), y: round(position.y), z: round(position.z) },
    target: target ? { x: round(target.x), y: round(target.y), z: round(target.z) } : null,
  };
}

/** The selector's preset pressed; answers the camera after the snap, which lands on the next frame. */
export function viewPreset(view: ViewPreset): Record<string, unknown> {
  if (!held) return { error: 'the viewport is not mounted' };
  held.setView(view);
  return { ok: true, view };
}
