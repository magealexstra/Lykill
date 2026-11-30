/**
 * tentBody.foot -- the volume a bumpon pad is cut from: a full disc `TENT_PAD_HEIGHT_MM` tall over its whole circle
 * from the ring's bottom, and beside the ring's inner wall a rise that climbs at 45 degrees into the wall: at the wall
 * the foot stands `TENT_PAD_HEIGHT_MM` above the disc's top, falling to the disc's top that far out from the wall. So
 * a pad prints flat on the bed with no support.
 *
 * On the desk the ring's inner face is vertical, so a point of the open middle at a distance `d` from that face is
 * under the rise when it is lower than `2 * TENT_PAD_HEIGHT_MM - d` over the ring's bottom. That set is the union,
 * over every edge of the inner face's contour, of the hull of the edge at twice the height and the edge's capsule
 * (the edge widened by the height, and by `SKIRT_MM` more where the slope is carried below the disc's top) under it,
 * each a convex solid. The build trims the foot to the pad's circle and to the turned plane, where the ring is lower.
 *
 * Every solid reaches `SKIRT_MM` under the ring's bottom, so the build trims the pad to the ring's bottom by one
 * face, never two coplanar ones.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldInstance, ManifoldModule } from '../../manifold/manifoldInit';
import { distanceToSegment } from '../../shell/outline2d';

/** How tall a pad's disc is over the ring's bottom, and how far the rise at the ring's inner wall stands above the
 * disc's top, mm. */
export const TENT_PAD_HEIGHT_MM = 4;
/** How far the foot reaches under the ring's bottom, mm, so the build trims it by one face. */
const SKIRT_MM = 0.5;
/** Segments round each end of an edge's capsule. */
const CAPSULE_SEGMENTS = 24;

type Contour = ReadonlyArray<readonly [number, number]>;

/**
 * The foot of one pad on the desk: the ring's inner face as `holeContours` (the open middle's contours), the pad's
 * centre and radius, and the ring's bottom height. Only the edges within reach of the pad's circle are built. The caller owns the returned Manifold.
 */
export function padFootOf(
  mf: ManifoldModule,
  holeContours: ReadonlyArray<Contour>,
  centre: readonly [number, number],
  padRadiusMm: number,
  bottomZ: number,
): ManifoldInstance {
  const reachMm = padRadiusMm + TENT_PAD_HEIGHT_MM + SKIRT_MM;
  const topZ = bottomZ + 2 * TENT_PAD_HEIGHT_MM;
  const baseZ = bottomZ + TENT_PAD_HEIGHT_MM - SKIRT_MM;
  const baseRadiusMm = TENT_PAD_HEIGHT_MM + SKIRT_MM;
  const pieces: ManifoldInstance[] = [];
  try {
    for (const contour of holeContours) {
      for (let i = 0; i < contour.length; i++) {
        const [x0, y0] = contour[i];
        const [x1, y1] = contour[(i + 1) % contour.length];
        if (distanceToSegment(centre, [x0, y0], [x1, y1]) > reachMm) continue;
        const points: Array<[number, number, number]> = [[x0, y0, topZ], [x1, y1, topZ]];
        for (const [x, y] of [[x0, y0], [x1, y1]]) {
          for (let k = 0; k < CAPSULE_SEGMENTS; k++) {
            const a = (2 * Math.PI * k) / CAPSULE_SEGMENTS;
            points.push([x + baseRadiusMm * Math.cos(a), y + baseRadiusMm * Math.sin(a), baseZ]);
          }
        }
        pieces.push(mf.Manifold.hull(points));
      }
    }
    const segments = Math.max(8, Math.ceil(2 * Math.PI * padRadiusMm / 0.5));
    const disc = mf.Manifold.cylinder(TENT_PAD_HEIGHT_MM + SKIRT_MM, padRadiusMm, padRadiusMm, segments).translate([centre[0], centre[1], bottomZ - SKIRT_MM]);
    pieces.push(disc);
    return mf.Manifold.union(pieces);
  } finally {
    pieces.forEach((piece) => piece.delete());
  }
}
