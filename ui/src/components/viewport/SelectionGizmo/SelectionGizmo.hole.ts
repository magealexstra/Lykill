/**
 * SelectionGizmo.hole.ts -- the gizmo's target for a HOLE's dot (`types/keyboardTypes.holes.ts`), the foot's plane target
 * (`SelectionGizmo.foot.ts`) on the hole's own surface: on the plate and the base the half's plan (x and y), on a wall
 * the wall's plane where the hole stands (along the wall, and up; on a welled wall, its outer face at the hole's
 * height). The same `FootGizmo` draws it and reports the drag;
 * `holePlaceOf` reads the place it reports back into the hole's record.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { HolePlace, HoleRecord } from '@/types/keyboardTypes.holes';
import { wallPlaceOf, type HalfHoleFrames } from '../holes/holes.frames';
import type { FootPlane, FootPlaneTarget } from './SelectionGizmo.foot';

/** A hole's gizmo target and how a place on its plane reads back as the hole's place. */
export interface HolePlaneTarget {
  target: FootPlaneTarget;
  placeOf: (at: FootPlane) => HolePlace;
  /** The dot's centre in the half's frame. */
  centre: THREE.Vector3;
}

/** The target of `hole` on its half's surfaces `frames`, the half's frame `half` in the scene's lifted frame; `null`
 * where the half has not built the hole's surface. */
export function holePlaneTargetOf(hole: HoleRecord, frames: HalfHoleFrames, half: THREE.Matrix4): HolePlaneTarget | null {
  if (hole.surface !== 'wall') {
    const f = frames[hole.surface];
    if (!f) return null;
    return {
      target: { frame: half, at: { x: hole.x, y: hole.y }, z: f.z },
      placeOf: (at) => ({ x: at.x, y: at.y }),
      centre: new THREE.Vector3(hole.x, hole.y, f.z),
    };
  }
  const w = frames.wall;
  const place = w ? wallPlaceOf(w, hole) : null;
  if (!w || !place) return null;
  const z = w.floorZ + (hole.heightMm ?? 0);
  // The wall's plane at the hole: x along the wall, y up, z out of the wall, its origin the hole's centre.
  const local = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(place.along.x, place.along.y, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(place.out.x, place.out.y, 0),
  ).setPosition(place.at.x, place.at.y, z);
  return {
    target: { frame: half.clone().multiply(local), at: { x: 0, y: 0 }, z: 0 },
    placeOf: (at) => ({
      x: place.at.x + place.along.x * at.x,
      y: place.at.y + place.along.y * at.x,
      heightMm: (hole.heightMm ?? 0) + at.y,
    }),
    centre: new THREE.Vector3(place.at.x, place.at.y, z),
  };
}
