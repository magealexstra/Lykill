/**
 * WristRestFollow.ts -- the rigid move that carries a rest built at one pose to another pose. A pose turns the rest by
 * `angleDeg` about its unposed pivot `c` and then moves it by (`offsetXMm`, `-offsetYMm`) in the half's frame, so the
 * pose carries a point `x` to `R(a)(x - c) + c + t`. The move between two poses is the new one after the inverse of
 * the old one: a turn by the difference of the angles and a shift, applied as a mesh's position and rotation about Z.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WristRestPose } from '@/types/keyboardTypes.wristRest';

/** The mesh transform: a turn about Z by `rotationZ` radians, then a shift by `x`, `y` mm. */
export interface WristRestFollow {
  x: number;
  y: number;
  rotationZ: number;
}

/** No move: the drawn rest is already at the pose. */
export const WRIST_REST_NO_FOLLOW: WristRestFollow = { x: 0, y: 0, rotationZ: 0 };

/** The move from a rest built at `from` to the same rest at `to`, both in the half's frame (mirrored already), about
 * the unposed pivot `pivot`. */
export function wristRestFollow(pivot: readonly [number, number], from: WristRestPose, to: WristRestPose): WristRestFollow {
  const d = ((to.angleDeg - from.angleDeg) * Math.PI) / 180;
  const sx = pivot[0] + from.offsetXMm, sy = pivot[1] - from.offsetYMm;
  const tx = pivot[0] + to.offsetXMm, ty = pivot[1] - to.offsetYMm;
  const cos = Math.cos(d), sin = Math.sin(d);
  // R(d)(x - s) + t, as a turn of x about the origin and a shift.
  return { rotationZ: d, x: tx - (cos * sx - sin * sy), y: ty - (sin * sx + cos * sy) };
}
