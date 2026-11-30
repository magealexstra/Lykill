/**
 * tentBody.plan -- the tenting wedge's plan helpers: the case's bottom outline as distinct points, the segments a round
 * edge is cut to at the print's resolution, a plan region's Euler characteristic (the wedge's openings are read from
 * it), and the point of a region's edge nearest a point (a pad's centre is set on one).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection } from 'manifold-3d';
import { signedArea, toPolygons } from '../../shell/outline2d';

/** Two footprint points closer than this are one point, mm. */
const SAME_POINT_MM = 1e-4;

/** The chord sag a round corner of an offset is cut to, mm: the print's own resolution. */
const ROUND_SAG_MM = 0.1;

/** Segments per full turn of a round corner of radius `radiusMm` at the sag. */
export function roundSegments(radiusMm: number): number {
  return radiusMm <= ROUND_SAG_MM ? 4 : Math.max(4, Math.ceil(Math.PI / Math.acos(1 - ROUND_SAG_MM / radiusMm)));
}

/** A plan region's Euler characteristic: its pieces less its holes (each piece one outer contour, counterclockwise). */
export function eulerOf(region: CrossSection): number {
  const contours = toPolygons(region);
  const pieces = contours.filter((c) => signedArea(c) > 0).length;
  return pieces - (contours.length - pieces);
}

/** The point of `contours`' edges nearest `p`; throws on no contour. */
export function nearestOnContours(contours: ReadonlyArray<ReadonlyArray<readonly [number, number]>>, p: readonly [number, number]): [number, number] {
  let best: [number, number] | null = null;
  let bestD2 = Infinity;
  for (const contour of contours) {
    for (let i = 0; i < contour.length; i++) {
      const [x0, y0] = contour[i];
      const [x1, y1] = contour[(i + 1) % contour.length];
      const dx = x1 - x0, dy = y1 - y0;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / len2)) : 0;
      const q: [number, number] = [x0 + t * dx, y0 + t * dy];
      const d2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = q; }
    }
  }
  if (!best) throw new Error('no edge to set a point on');
  return best;
}

/** The footprint's points with repeats dropped; throws on under three. */
export function distinctPoints(footprint: ReadonlyArray<{ x: number; y: number }>): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  for (const p of footprint) {
    const last = ring.at(-1);
    if (!last || Math.hypot(p.x - last[0], p.y - last[1]) > SAME_POINT_MM) ring.push([p.x, p.y]);
  }
  while (ring.length > 1 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) <= SAME_POINT_MM) ring.pop();
  if (ring.length < 3) throw new Error(`the case's bottom outline has ${ring.length} distinct points, the wedge needs 3`);
  return ring;
}
