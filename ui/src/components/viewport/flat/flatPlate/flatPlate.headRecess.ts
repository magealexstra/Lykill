/**
 * flatPlate.headRecess.ts -- the plate's case screws in 3D: each screw's
 * head recess from the top face and its clearance hole through.
 *
 * The screws are cut here, after the 2D section is extruded, and not drawn in the section: the
 * countersink is a cone, and one cutter (`shell/shellHeadRecess`) makes both styles, the same solid
 * the baseplates take. The plate is a prism at the screws, so the cut meets clean faces only. The plate is the
 * socket's own thickness there, and where that is too thin to hold the head it has grown a pad
 * under each screw (`flatPlate.headPad.ts`): the hole runs through both. Where the plate's edge is thicker
 * (`flatPlate.rim.ts`) each recess deepens by the extra: the wall, its boss and the screw do
 * not move against the wall top, so the head keeps its seat over it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { disposeAll } from '../../shell/outline2d';
import { placeHeadRecessCutter } from '../../shell/shellHeadRecess';
import type { FlatPlateFasteners } from './flatPlate.types';

/**
 * The plate with its screws: every screw's recess and clearance hole cut from the top face `plateTopZMm`
 * down through the plate, `plateDepthMm` thick at the screw (its pad with it). `extraMm` (`flatPlateHeadSeat`'s
 * `deepenMm`: the rim thickness over the zone) deepens the recess so the head's seat is as far over the wall top as
 * without a rim. Returns a new solid; the caller
 * still owns `slab`.
 */
export function cutFlatPlateScrews(
  mf: ManifoldToplevel,
  slab: Manifold,
  fasteners: FlatPlateFasteners,
  plateTopZMm: number,
  plateDepthMm: number,
  extraMm = 0,
): Manifold {
  const holes = fasteners.holes.filter((h) => h.diameterMm > 0);
  if (holes.length === 0) return slab.translate(0, 0, 0);
  const recess = extraMm > 0
    ? { ...fasteners.recess, straightDepthMm: fasteners.recess.straightDepthMm + extraMm, depthMm: fasteners.recess.depthMm + extraMm }
    : fasteners.recess;
  const cutters = holes.map((h) => placeHeadRecessCutter(mf, recess, h.x, h.y, plateTopZMm, 'down', plateDepthMm));
  const cutter = mf.Manifold.union(cutters);
  const solid = slab.subtract(cutter);
  disposeAll(cutter, ...cutters);
  return solid;
}
