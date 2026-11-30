/**
 * lykillApi.shot.ts -- the channel's screenshot: the viewport rendered once more into its own canvas and read out as a
 * PNG, on demand only, and asks for the next frame so the viewport repaints with every pass. `ShotProbe` stands inside the R3F canvas and keeps the renderer, scene and camera in hand;
 * `shotNow` renders a frame with them and posts the PNG to the dev server, which serves it at `GET /api/lykill/shot`.
 * Nothing runs between requests, so the viewport's frame rate is untouched.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { invalidate, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import { postText } from './lykillApi.post';

interface Held {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
}

let held: Held | null = null;

/** Mounted once inside the canvas; keeps the renderer, scene and camera for `shotNow`. Renders nothing. */
export function ShotProbe(): null {
  const { gl, scene, camera } = useThree();
  held = { gl, scene, camera };
  return null;
}

/** Renders one frame and posts it as a PNG; the reply says its size, or why there was none. */
export async function shotNow(): Promise<{ ok: boolean; bytes?: number; error?: string }> {
  if (!held) return { ok: false, error: 'the viewport is not mounted' };
  const { gl, scene, camera } = held;
  // The drawing buffer is not preserved between frames, so the read-out follows a render of its own.
  gl.render(scene, camera);
  const dataUrl = gl.domElement.toDataURL('image/png');
  // The canvas is on the demand frameloop: without this the buffer keeps the frame above, which lacks the Hud pass (the
  // compass arms), until the next orbit or click.
  invalidate();
  const posted = await postText('shot', dataUrl);
  return posted ? { ok: true, bytes: Math.round((dataUrl.length - 22) * 3 / 4) } : { ok: false, error: 'the server did not keep it' };
}
