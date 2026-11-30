/**
 * wallBossGenerator.magnet.ts -- the flat case's magnet pockets. A magnet boss carries the
 * case pocket in its own mesh (`buildWallBossesGeometry` with `caseMagnetPocketProfile`), but at the ring rule's
 * place (`magnetRingAxisMm`) the seat reaches into the wall's ridge and the boss's pad, which the case's union would
 * fill. So the pocket is also cut from the walls with their ridge and pads, the subtractive way: the part whole, then
 * the pocket out of it. (The bosses' union is not cut again: its cavity is the same surface, and a second cut
 * leaves zero-volume slivers; the bosses keep their own cut.)
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MagnetJoint } from '@/data/hardwareCatalog';
import { manifoldMeshToBufferGeometry } from '../../manifold/manifoldToThree';
import { caseMagnetPocketProfile, placeCavitySolid } from '../../shell/shellCavity';
import { bufferGeometryToManifold, vertexCountOf } from '../../manifold/manifoldBufferGeometry';

/**
 * `geometry` with the case's magnet pocket cut at each of `centres`, its mouth on `mouthZ` (the bosses' bottom
 * face) and running up. Flat-shaded and non-indexed, as the side builder's parts are; `geometry` itself is left as
 * it is (the caller disposes it). The input returned unchanged with no centres or an empty geometry.
 */
export function cutCaseMagnetPockets(
  mf: ManifoldToplevel,
  geometry: THREE.BufferGeometry,
  centres: readonly { x: number; y: number }[],
  joint: MagnetJoint,
  mouthZ: number,
): THREE.BufferGeometry {
  if (centres.length === 0 || vertexCountOf(geometry) === 0) return geometry;
  const profile = caseMagnetPocketProfile(joint);
  const handles: Manifold[] = [];
  try {
    const part = bufferGeometryToManifold(geometry, mf);
    handles.push(part);
    const pockets = centres.map((c) => placeCavitySolid(mf, profile, c.x, c.y, mouthZ, 'up'));
    handles.push(...pockets);
    const all = pockets.length === 1 ? pockets[0] : mf.Manifold.union(pockets);
    if (all !== pockets[0]) handles.push(all);
    const cut = mf.Manifold.difference(part, all);
    handles.push(cut);
    const indexed = manifoldMeshToBufferGeometry(cut.getMesh());
    const flat = indexed.index ? indexed.toNonIndexed() : indexed; // already flat, as it is
    if (flat !== indexed) indexed.dispose();
    flat.computeVertexNormals();
    return flat;
  } finally {
    handles.forEach((m) => m.delete());
  }
}
