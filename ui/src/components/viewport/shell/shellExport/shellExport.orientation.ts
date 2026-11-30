/**
 * shellExport.orientation.ts -- each case body turned to the way it prints, for its STL.
 *
 * A flat case's walls print top-down: the faceplate side on the bed (the full wall on the bed, the
 * baseplate's ledge an upward step, the baseplate bosses' 45-degree backs facing the bed). So the walls
 * are written already turned over, half a turn about the X axis (a rotation, not a mirror: the halves keep
 * their hands), and set on z 0, so the file opens in a slicer the way it prints. The baseplate lies on its larger
 * flat face: its underside as drawn, or, with legs standing under it, its top (turned over the same way, the legs
 * up). The flat plate, the tenting wedge and the wrist rest print as they are drawn, and a sculpted case prints
 * floor-down (its plate is curved), as drawn.
 *
 * The viewport's own mesh is never touched: the turned body is a copy made at export time.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';

/** How a body is laid on the bed: as drawn, turned over (top-down), or on whichever of its bottom and top faces
 * is the larger flat face (flat-face-down). */
export type PrintOrientation = 'as-drawn' | 'top-down' | 'flat-face-down';

/** Two heights closer than this are one level, mm. */
const LEVEL_MM = 1e-3;

/** The area of the body's faces lying flat at its lowest level facing down, and at its highest level facing up, mm2. */
function extremeFaceAreas(geometry: THREE.BufferGeometry): { bottom: number; top: number } {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < position.count; i++) {
    minZ = Math.min(minZ, position.getZ(i));
    maxZ = Math.max(maxZ, position.getZ(i));
  }
  let bottom = 0;
  let top = 0;
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t), b = at(t + 1), c = at(t + 2);
    const za = position.getZ(a), zb = position.getZ(b), zc = position.getZ(c);
    // The triangle's plan area, signed by its winding: positive faces up.
    const ux = position.getX(b) - position.getX(a), uy = position.getY(b) - position.getY(a);
    const vx = position.getX(c) - position.getX(a), vy = position.getY(c) - position.getY(a);
    const area = (ux * vy - uy * vx) / 2;
    const level = (z: number) => Math.abs(za - z) < LEVEL_MM && Math.abs(zb - z) < LEVEL_MM && Math.abs(zc - z) < LEVEL_MM;
    if (area < 0 && level(minZ)) bottom -= area;
    else if (area > 0 && level(maxZ)) top += area;
  }
  return { bottom, top };
}

/** `geometry` turned over, half a turn about the X axis, a copy standing on z 0. */
function turnedOver(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const turned = geometry.clone().rotateX(Math.PI);
  turned.computeBoundingBox();
  const minZ = turned.boundingBox?.min.z ?? 0;
  return turned.translate(0, 0, -minZ);
}

/** `geometry` laid as it prints: the same object when drawn that way, else a turned copy standing on z 0.
 * The copy is the caller's to dispose (the gate lists them: `getDisplayedCaseComponents`). */
export function printOrientedGeometry(geometry: THREE.BufferGeometry, orientation: PrintOrientation): THREE.BufferGeometry {
  if (orientation === 'as-drawn') return geometry;
  if (orientation === 'flat-face-down') {
    const { bottom, top } = extremeFaceAreas(geometry);
    return top > bottom ? turnedOver(geometry) : geometry;
  }
  return turnedOver(geometry);
}
