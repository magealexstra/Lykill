/**
 * flatEdits.wallFaces.ts -- THE FLAT WALL'S FACES, one derivation: the rings both of its faces stand on, as the wall's
 * paired outer rings give them. The wall's solid (`buildFlatSidewallGeometry`) lofts these rings, and the boss fit
 * (`flatEdits.bossFit.ts`) reads a boss against the wall between the same rings, so the fit reads the faces the
 * solid is built from: a change to how the faces are inset is made here, once.
 *
 * Plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { offsetRingUnfolded } from '../../enclosure/baseplatePolygonUtils';
import type { LoopPoint } from '../../shell/shellEdits';
import { WALL_THICKNESS_MIN_MM } from '../flatOutline/flatOutline.types';

/** The wall's four rings: its outer face at the plate (`outerTop`) and at its foot (`outerBottom`), and the inner face one
 * wall thickness in from each (`offsetRingUnfolded`, which keeps count and order, so vertex `k` of one stands over vertex
 * `k` of the other). The faces are straight between them. */
export interface WallFaceRings {
  outerTop: THREE.Vector2[];
  outerBottom: THREE.Vector2[];
  innerTop: THREE.Vector2[];
  innerBottom: THREE.Vector2[];
}

/** The wall thickness the faces are inset by: the one asked, held to `WALL_THICKNESS_MIN_MM`. */
export const wallFaceThicknessMm = (wallThicknessMm: number): number => Math.max(WALL_THICKNESS_MIN_MM, wallThicknessMm);

/** The inner face's ring for the outer ring `outer`: one wall thickness in, vertex for vertex. */
export const wallInnerRing = (outer: THREE.Vector2[], wallThicknessMm: number): THREE.Vector2[] =>
  offsetRingUnfolded(outer, -wallFaceThicknessMm(wallThicknessMm));

/** The faces' rings of the wall whose outer rings are `top` and `bottom` (paired vertex for vertex, CCW), wall `wallThicknessMm`. */
export function wallFaceRings(top: readonly LoopPoint[], bottom: readonly LoopPoint[], wallThicknessMm: number): WallFaceRings {
  const outerTop = top.map((p) => new THREE.Vector2(p.x, p.y));
  const outerBottom = bottom.map((p) => new THREE.Vector2(p.x, p.y));
  return {
    outerTop, outerBottom, innerTop: wallInnerRing(outerTop, wallThicknessMm), innerBottom: wallInnerRing(outerBottom, wallThicknessMm),
  };
}
