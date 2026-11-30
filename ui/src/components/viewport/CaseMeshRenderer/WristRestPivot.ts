/**
 * WristRestPivot.ts -- where each half's rest stands before its pose: the pivot the case puts it on (the middle of its
 * back edge) and the floor it stands on, in the half's frame. The rest's mesh publishes it from its build
 * (`WristRestMesh.tsx`); the selection's gizmo reads it to stand on the rest and to write the pose back as offsets
 * from it (`SelectionGizmo.rest.ts`). It also carries each drawn rest's outline in plan, so the two rests of a pair on
 * a one-body board can each tell whether they overlap (`restOutlinesOverlap`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { createFiguresChannel } from './WristRestVault';

/** The rest's unposed pivot in the half's frame, mm, and the floor it stands on, Z. */
export interface WristRestPlace {
  x: number;
  y: number;
  floorZ: number;
}

const placeChannel = createFiguresChannel<WristRestPlace>();

/** Publishes a half's rest place, or clears it. */
export const publishWristRestPlace = placeChannel.publish;

/** A half's rest place as last published, for a component: `null` while the half has no rest placed. */
export const useWristRestPlace = placeChannel.use;

const outlineChannel = createFiguresChannel<ReadonlyArray<readonly [number, number]>>();

/** Publishes the outline in plan (the half's frame) of a half's built rest as drawn, or clears it. */
export const publishWristRestOutline = outlineChannel.publish;

/** A half's rest outline as last published, for a component; `null` while the half has none drawn. */
export const useWristRestOutline = outlineChannel.use;

type Pt = readonly [number, number];

const cross = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Whether the segments `ab` and `cd` cross at a point inside both, an end on the other's line or a shared end not
 * counted. */
function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Whether `p` is strictly inside the polygon `poly` (a point on its edge is not). */
function strictlyInside(poly: readonly Pt[], p: Pt): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    const onEdge = Math.abs(cross(a, b, p)) < 1e-9 && p[0] >= Math.min(a[0], b[0]) - 1e-9 && p[0] <= Math.max(a[0], b[0]) + 1e-9
      && p[1] >= Math.min(a[1], b[1]) - 1e-9 && p[1] <= Math.max(a[1], b[1]) + 1e-9;
    if (onEdge) return false;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Whether two rests' outlines overlap in plan: an edge of one crosses an edge of the other, or one stands inside the
 * other. Rests that only touch along an edge or at a point do not overlap. */
export function restOutlinesOverlap(a: readonly Pt[], b: readonly Pt[]): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (segmentsCross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
    }
  }
  const middleOf = (poly: readonly Pt[]): Pt => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
  return a.some((p) => strictlyInside(b, p)) || b.some((p) => strictlyInside(a, p)) || strictlyInside(b, middleOf(a)) || strictlyInside(a, middleOf(b));
}
