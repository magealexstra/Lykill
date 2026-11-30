/**
 * holes.walls.ts -- a half's wall holes on a wall: where each stands (`wallHolePlace` on the wall's outer loop), the
 * walls' solid less every one (`wallsLessHoles`, the flat walls step, before any boss, sleeve or part joins them), and
 * the plan boxes the screw rule keeps its bosses off (`wallHoleKeepOuts`: the holes join the parts' keep-outs, so the
 * rule's taken spans carry them).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { bufferGeometryToManifold, manifoldMeshToBufferGeometry } from '../manifold';
import type { HoleRecord } from '@/types/keyboardTypes.holes';
import { holeNameOf, wallHoleKeepOut, wallHolePlace, wallHoleSolid, type HoleCut, type WallHoleFrame } from './holes.cut';

type P = { x: number; y: number };

/** The plan boxes `holes` take on the wall whose outer loop is `outer`, named for the screw rule's line. */
export function wallHoleKeepOuts(
  holes: readonly HoleCut[] | undefined, outer: readonly P[], frame: Pick<WallHoleFrame, 'wallThicknessMm' | 'leanMm'>,
): { name: string; partId?: string; plan: P[] }[] {
  return (holes ?? []).flatMap((h) => {
    const place = wallHolePlace(outer, h);
    return place ? [{ name: holeNameOf(h), ...(h.partId ? { partId: h.partId } : {}), plan: wallHoleKeepOut(h, place, { floorZ: 0, ...frame }) }] : [];
  });
}

/** The solids of `holes` on the wall whose outer loop is `outer`. The caller owns them. */
function wallHoleSolids(
  mf: ManifoldToplevel, holes: readonly HoleRecord[], outer: readonly P[], frame: WallHoleFrame,
): Manifold[] {
  return holes.flatMap((h) => {
    const place = wallHolePlace(outer, h);
    return place ? [wallHoleSolid(mf, h, place, frame)] : [];
  });
}

/** `walls` (a closed soup) less `holes`, a new non-indexed geometry; `walls` itself with no hole to cut. The caller owns
 * the result; `walls` is left as it is. */
export function wallsLessHoles(
  mf: ManifoldToplevel, walls: THREE.BufferGeometry, holes: readonly HoleRecord[] | undefined, outer: readonly P[], frame: WallHoleFrame,
): THREE.BufferGeometry {
  if (!holes || holes.length === 0) return walls;
  const solids = wallHoleSolids(mf, holes, outer, frame);
  if (solids.length === 0) return walls;
  const solid = bufferGeometryToManifold(walls, mf);
  const cutter = mf.Manifold.union(solids);
  const cut = solid.subtract(cutter);
  try {
    const indexed = manifoldMeshToBufferGeometry(cut.getMesh());
    const geometry = indexed.index ? indexed.toNonIndexed() : indexed;
    if (geometry !== indexed) indexed.dispose();
    geometry.computeVertexNormals();
    return geometry;
  } finally {
    for (const m of [solid, cutter, cut, ...solids]) m.delete();
  }
}
