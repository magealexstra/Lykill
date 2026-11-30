/**
 * boardWellPose.footprint.ts -- the PLAN KEEP-OUT: every pair's placeholder footprints keep the web minimum,
 * `SOCKET_WEB_MIN_MM` (1.2 mm), between them in plan.
 *
 * A key's FOOTPRINT is its socket's placeholder (the plate's box, `socketPlaceholderPlan`, `shellKeepOut.box.ts`) at
 * its top face, the key's origin, projected on the plan of the HAND'S FRAME: the plate is built there with the tent
 * taken out (`sculptedPlate.tent.ts`), so two boxes stacked at different heights that overlap in that plan pinch the
 * plate's outline. The walks (the row chord, the column pitch, the cluster push) solve in the hand's frame
 * already; the collisions bar takes the tent out of each posed key (`footprintOf`'s `tent`).
 *
 * What a pair is held to (`planRequiredMm`): 1.2 mm; a pair of two keys at the board file's own seats (a PCB
 * board's every pair) the smaller of that and their gap in the file, so a board whose keys sit closer in its file is
 * held there and never flags, and a move brings the 1.2 mm back. Every walk solves with the board's keys at their file
 * seats (a user's move is laid on after), so the walks hold every board key; the bar holds a pair of stock keys
 * (`KeyNode.stock`). A pair inside one rigid thumb cluster is held to its gap as the cluster is posed (the bar skips
 * it): nothing moves one key inside the cluster. This test runs beside the flange-and-cap 3D test; a pair passes when
 * both clear.
 *
 * A SEATED PAIR: a key the user added and a key in its plane at its turn (the key it was
 * seated beside, one pitch from it in that key's own frame: flat on a flat board, on its thumb anchor's posed plane in
 * the well, a rigid row step past a column's end) is read in the two keys' OWN plane, never the hand's
 * (`seatedPairPlan`): the hand's plan foreshortens a tilted flat pair (a thumb anchor pitched 42 degrees shows its
 * 1.05 mm as 0.77). A key with another turn or off the plane keeps the hand's plan. What the collisions bar holds a
 * pair to is ONE rule, in `pairwiseBodySolver.ts`: nothing for a pair one pitch apart or further, the gap
 * one pitch leaves for a closer one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';
import type { PlaceholderPlan } from '../shell/shellKeepOut/shellKeepOut.box';
import { keyAxes, type Vec3 } from './boardWellPose.bodies';
import type { HandTent } from '@/types/keyboardTypes.handTent';

export type PlanPoint = [number, number];

/** A key's seat in the board file: x and y, mm, and its rotation, radians. */
interface FileSeat {
  x: number;
  y: number;
  rotZRad: number;
}

/** What the pose's walks hold a half's pairs to in plan. */
export interface PlanKeepOut {
  /** The board's placeholder (its switch and socket). */
  plan: PlaceholderPlan;
  /** Every board key's seat in the file, by id (a user-added key has none, and takes 1.2 mm). */
  fileSeats: ReadonlyMap<string, FileSeat>;
}

const CORNERS: ReadonlyArray<PlanPoint> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/**
 * A key's footprint in plan: its placeholder's top face at `seat`, turned by the key's rotation (`keyAxes`), CCW. With
 * `tent`, the posed key is turned back into the hand's frame first (the turn's inverse about its pivot: the tilt taken
 * out, then the tent).
 */
export function footprintOf(
  seat: Vec3, rotXRad: number, rotYRad: number, rotZRad: number, plan: PlaceholderPlan, tent?: HandTent,
): PlanPoint[] {
  const [ax, ay] = keyAxes(rotXRad, rotYRad, rotZRad);
  const c = tent ? Math.cos(-tent.aboutYRad) : 1;
  const s = tent ? Math.sin(-tent.aboutYRad) : 0;
  const cx = tent ? Math.cos(-tent.aboutXRad) : 1;
  const sx = tent ? Math.sin(-tent.aboutXRad) : 0;
  return CORNERS.map(([ux, uy]): PlanPoint => {
    const p = [0, 1, 2].map((k) => seat[k] + ux * plan.halfXMm * ax[k] + uy * plan.halfYMm * ay[k]);
    if (!tent) return [p[0], p[1]];
    // The turn about board X through the pivot (three's `makeRotationX`): y' = y cos - z sin, z' = y sin + z cos;
    // then the turn about board Y (`makeRotationY`): x' = x cos + z sin.
    const dx = p[0] - tent.pivot[0];
    const dy = p[1] - tent.pivot[1];
    const dz = p[2] - tent.pivot[2];
    const dzx = dy * sx + dz * cx;
    return [tent.pivot[0] + dx * c + dzx * s, tent.pivot[1] + dy * cx - dz * sx];
  });
}

/** A key's footprint at its seat in the file (flat: no height, no tilt). */
export function fileFootprintOf(seat: FileSeat, plan: PlaceholderPlan): PlanPoint[] {
  return footprintOf([seat.x, seat.y, 0], 0, 0, seat.rotZRad, plan);
}

/** The footprint translated by `dx`, `dy` in plan. */
export function shiftFootprint(footprint: ReadonlyArray<PlanPoint>, dx: number, dy: number): PlanPoint[] {
  return footprint.map(([x, y]): PlanPoint => [x + dx, y + dy]);
}

/** The footprint's bounds in plan. */
function footprintBounds(footprint: ReadonlyArray<PlanPoint>): { min: PlanPoint; max: PlanPoint } {
  const xs = footprint.map((p) => p[0]);
  const ys = footprint.map((p) => p[1]);
  return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
}

/** Are two footprints' bounds within `slackMm` of each other (a pair further apart cannot be under it)? */
export function footprintsWithin(a: ReadonlyArray<PlanPoint>, b: ReadonlyArray<PlanPoint>, slackMm: number): boolean {
  const ba = footprintBounds(a);
  const bb = footprintBounds(b);
  return ba.min[0] - bb.max[0] <= slackMm && bb.min[0] - ba.max[0] <= slackMm
    && ba.min[1] - bb.max[1] <= slackMm && bb.min[1] - ba.max[1] <= slackMm;
}

function pointSegmentMm(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/**
 * The plan gap between two convex footprints, mm: their least distance when apart, minus their least overlap along
 * any edge normal when they overlap (separating axes).
 */
export function footprintGapMm(a: ReadonlyArray<PlanPoint>, b: ReadonlyArray<PlanPoint>): number {
  const overlapMm = Math.min(edgeOverlapMm(a, a, b), edgeOverlapMm(b, a, b));
  if (overlapMm > 0) return -overlapMm;
  return Math.min(pointsToEdgesMm(a, b), pointsToEdgesMm(b, a));
}

/** The least overlap of `a` and `b` along the normals of `poly`'s edges, mm (negative: a gap along one of them). */
function edgeOverlapMm(poly: ReadonlyArray<PlanPoint>, a: ReadonlyArray<PlanPoint>, b: ReadonlyArray<PlanPoint>): number {
  let overlapMm = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const nx = -(q[1] - p[1]) / len;
    const ny = (q[0] - p[0]) / len;
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const v of a) { const t = v[0] * nx + v[1] * ny; minA = Math.min(minA, t); maxA = Math.max(maxA, t); }
    for (const v of b) { const t = v[0] * nx + v[1] * ny; minB = Math.min(minB, t); maxB = Math.max(maxB, t); }
    overlapMm = Math.min(overlapMm, -Math.max(minB - maxA, minA - maxB));
  }
  return overlapMm;
}

/** The least distance from a point of `from` to an edge of `to`, mm. */
function pointsToEdgesMm(from: ReadonlyArray<PlanPoint>, to: ReadonlyArray<PlanPoint>): number {
  let gapMm = Infinity;
  for (const p of from) {
    for (let i = 0; i < to.length; i++) gapMm = Math.min(gapMm, pointSegmentMm(p, to[i], to[(i + 1) % to.length]));
  }
  return gapMm;
}

/** A key as the seated-pair rule reads it: its seat and turn as posed, and its placeholder. */
export interface SeatedKey {
  seat: Vec3;
  rotXRad: number;
  rotYRad: number;
  rotZRad: number;
  plan: PlaceholderPlan;
}

/** Two keys share a turn when their axes agree to this (1 less the cosine), and a plane when one's seat lies within
 * `SAME_PLANE_MM` of the other's top face: float noise of the pose, nothing a hand could set. */
const SAME_TURN_EPS = 1e-8;
const SAME_PLANE_MM = 1e-3;

/**
 * The seated pair's plan (see the header). Null when the two keys do not share a turn and a plane (the pair
 * then takes the hand's plan); else their placeholders' gap in their own plane, mm.
 */
export function seatedPairPlan(a: SeatedKey, b: SeatedKey): number | null {
  const [ax, ay, az] = keyAxes(a.rotXRad, a.rotYRad, a.rotZRad);
  const [bx, by] = keyAxes(b.rotXRad, b.rotYRad, b.rotZRad);
  const dot = (u: ReadonlyArray<number>, v: ReadonlyArray<number>): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  if (dot(ax, bx) < 1 - SAME_TURN_EPS || dot(ay, by) < 1 - SAME_TURN_EPS) return null;
  const d = [b.seat[0] - a.seat[0], b.seat[1] - a.seat[1], b.seat[2] - a.seat[2]];
  if (Math.abs(dot(d, az)) > SAME_PLANE_MM) return null;
  const rect = (cx: number, cy: number, plan: PlaceholderPlan): PlanPoint[] =>
    CORNERS.map(([sx, sy]): PlanPoint => [cx + sx * plan.halfXMm, cy + sy * plan.halfYMm]);
  return footprintGapMm(rect(0, 0, a.plan), rect(dot(d, ax), dot(d, ay), b.plan));
}

/** What a pair held at its file gap is held to: the web minimum, or less where the file puts the two closer. */
export function heldPlanGapMm(fileGapMm: number): number {
  return Math.min(SOCKET_WEB_MIN_MM, fileGapMm);
}

const requiredCache = new WeakMap<PlanKeepOut, Map<string, number>>();

/** The plan gap the walks hold the pair `idA` / `idB` to (see the header). */
export function planRequiredMm(keepOut: PlanKeepOut, idA: string, idB: string): number {
  const sa = keepOut.fileSeats.get(idA);
  const sb = keepOut.fileSeats.get(idB);
  if (!sa || !sb) return SOCKET_WEB_MIN_MM;
  let cache = requiredCache.get(keepOut);
  if (!cache) {
    cache = new Map();
    requiredCache.set(keepOut, cache);
  }
  const key = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
  let required = cache.get(key);
  if (required === undefined) {
    required = heldPlanGapMm(footprintGapMm(fileFootprintOf(sa, keepOut.plan), fileFootprintOf(sb, keepOut.plan)));
    cache.set(key, required);
  }
  return required;
}

/** What the row walk holds a step to: the two rows' footprints at their native step along the column (the file's
 * own seats, as a column's rows sit in it), held at that gap where it is under the web minimum. */
export function rowStepPlanRequiredMm(keepOut: PlanKeepOut, nativeStepMm: number): number {
  return heldPlanGapMm(nativeStepMm - 2 * keepOut.plan.halfYMm);
}
