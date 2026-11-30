/**
 * Prebuilt-board pose orientation.
 *
 * A Prebuilt board (its file sets the pose: `posedBy: "file"`, `fileSetsPose`) stores each switch's
 * true 3D orientation as three declared angles -- `rotationDeg` (about the
 * key-up local Z axis), `tiltXDeg`, `tiltYDeg` -- rather than a matrix or a
 * quaternion, because that is what the cited generator sources (`dactyl.clj`
 * et al) themselves declare. This is the ONE place that composes those three
 * angles into the rotation every consumer (`KeyboardCanvas.keyNodes.ts`'s
 * Prebuilt branch, `computeSocketCriticalPoints`) actually uses.
 *
 * Composition order (THE CONTRACT): `R = Rz(rotationDeg) *
 * Ry(tiltYDeg) * Rx(tiltXDeg)`, applied to the key-up local frame -- tiltX
 * first, then tiltY, then rotationDeg. Degrees in, right-handed Z-up.
 *
 * `KeyNode.rotation` is consumed elsewhere as a three.js `Euler(rx, ry, rz,
 * 'XYZ')` (`computeSocketCriticalPoints`, `keyModels.switchAndKeycap.tsx`),
 * whose matrix convention is `M = Rx(rx) * Ry(ry) * Rz(rz)` -- the REVERSE
 * matrix order from the contract's `Rz * Ry * Rx`. Rather than hand-deriving
 * the (rx, ry, rz) triple that reconstructs the same matrix under that
 * different convention (an easy place to get a sign or an axis wrong),
 * `poseToEuler` builds the contract's matrix directly with three.js's own
 * `Matrix4.multiply` and then asks three.js's own `Euler.setFromRotationMatrix`
 * for the 'XYZ' angles that reproduce it. Compose and decompose both go
 * through the library, so the two conventions can never silently drift apart.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';

const DEG2RAD = Math.PI / 180;

/**
 * Composes a Prebuilt switch's declared pose angles into the `[rx, ry, rz]`
 * Euler radians triple `KeyNode.rotation` stores, matching the three.js
 * `Euler(rx, ry, rz, 'XYZ')` convention every consumer reconstructs it with.
 *
 * All three angles default to 0 (a flat, unrotated key) when omitted, so a
 * caller may pass only the fields a given switch actually declares.
 */
export function poseToEuler(
  rotationDeg: number = 0,
  tiltXDeg: number = 0,
  tiltYDeg: number = 0,
): [number, number, number] {
  const rx = new THREE.Matrix4().makeRotationX(tiltXDeg * DEG2RAD);
  const ry = new THREE.Matrix4().makeRotationY(tiltYDeg * DEG2RAD);
  const rz = new THREE.Matrix4().makeRotationZ(rotationDeg * DEG2RAD);

  // THE CONTRACT: R = Rz * Ry * Rx (tiltX applied first, then tiltY, then
  // rotationDeg) -- `Matrix4.multiply` post-multiplies, so building left to
  // right in this order (rz, then .multiply(ry), then .multiply(rx)) yields
  // exactly that product.
  const composed = rz.clone().multiply(ry).multiply(rx);

  const euler = new THREE.Euler().setFromRotationMatrix(composed, 'XYZ');
  // Normalize -0 to 0 (three.js's atan2-based extraction returns -0 for a
  // zero angle reached from the negative side) so a flat, unrotated key
  // compares equal to a literal [0, 0, 0] rather than failing on Object.is.
  const norm = (n: number): number => (n === 0 ? 0 : n);
  return [norm(euler.x), norm(euler.y), norm(euler.z)];
}

/** Dactyl-manuform's own plate thickness: the plate top is 4 mm along the key's
 * own normal. Every Prebuilt board shares it; a source with a different plate
 * thickness passes its own value to `poseBottomToTopOffset` explicitly. */
const PREBUILT_PLATE_THICKNESS_MM = 4;

/**
 * A Prebuilt switch's declared `x, y, z` is the plate's BOTTOM-face centre
 * (`dactyl.clj`'s own datum). Every 6-DOF
 * consumer downstream of `KeyNode.position` (`computeSocketCriticalPoints`,
 * and every other rendering path's own convention) instead expects the
 * plate TOP -- the switch's own mounting datum, matching flat-mode's z = 0
 * "flange sits at the surface" and sculpted-kinematics' z = the mount plane.
 * `poseBottomToTopOffset` is that one correction, applied once in the
 * Prebuilt branch rather than re-derived at each call site: `plateThicknessMm`
 * along the key-up local +Z axis, rotated by the same pose (`poseToEuler`'s
 * `R = Rz * Ry * Rx`) so the offset direction follows the key's own tilt.
 */
export function poseBottomToTopOffset(
  rotationDeg: number = 0,
  tiltXDeg: number = 0,
  tiltYDeg: number = 0,
  plateThicknessMm: number = PREBUILT_PLATE_THICKNESS_MM,
): [number, number, number] {
  const rx = new THREE.Matrix4().makeRotationX(tiltXDeg * DEG2RAD);
  const ry = new THREE.Matrix4().makeRotationY(tiltYDeg * DEG2RAD);
  const rz = new THREE.Matrix4().makeRotationZ(rotationDeg * DEG2RAD);
  const composed = rz.clone().multiply(ry).multiply(rx);

  // Pure rotation (no translation row/column), so applying it to a vector
  // via Vector3.applyMatrix4 rotates the local +Z direction with no added
  // translation -- exactly the world-frame offset from bottom to top.
  const up = new THREE.Vector3(0, 0, plateThicknessMm).applyMatrix4(composed);
  return [up.x, up.y, up.z];
}

/**
 * A step `local` taken in a key's own frame (x along the row, y along the column, z up), as the world offset it is
 * under the key's pose: `R * local`, `R = Rz(rotationDeg) * Ry(tiltYDeg) * Rx(tiltXDeg)`. A pure rotation, no
 * translation; a key with no tilt gives the in-plane turn by `rotationDeg` alone.
 */
export function poseLocalToWorld(
  local: readonly [number, number, number],
  rotationDeg: number = 0,
  tiltXDeg: number = 0,
  tiltYDeg: number = 0,
): [number, number, number] {
  const rx = new THREE.Matrix4().makeRotationX(tiltXDeg * DEG2RAD);
  const ry = new THREE.Matrix4().makeRotationY(tiltYDeg * DEG2RAD);
  const rz = new THREE.Matrix4().makeRotationZ(rotationDeg * DEG2RAD);
  const composed = rz.clone().multiply(ry).multiply(rx);
  const world = new THREE.Vector3(...local).applyMatrix4(composed);
  return [world.x, world.y, world.z];
}
