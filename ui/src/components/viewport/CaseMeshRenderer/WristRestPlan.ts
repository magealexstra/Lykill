/**
 * WristRestPlan.ts -- the wrist rest's outline in plan, made in the rest's own frame from the case's edge toward the
 * user, and where that frame stands on the half.
 *
 * THE BACK EDGE is traced from the case's front contour (the walls' bottom outer loop) grown by the gap: the lower
 * envelope of that grown loop across the rest's width, the part of it the user faces. Where the envelope steps back (a
 * column's stagger, a thumb cluster standing lower), the step is part of the edge, so every point of the edge is the
 * gap or more from the case and none is inside it. Past either end of the case's own width the edge runs on straight
 * at its last height.
 *
 * THE REST'S PLACE comes first from the case: with no pose, the rest stands centred on the case's width, its back
 * edge the trace, reaching toward the user (-Y) by the depth from the trace's frontmost point and ending in a straight
 * line, the user's edge, the top's datum. That place is a block in plan: the width across, from the user's edge back
 * to the trace's deepest point. Its pivot is the middle of its back edge: the trace's point on the block's middle.
 *
 * THE POSE (`WristRestPose`) turns the block about the pivot and moves it by its offsets, in the half's frame. The
 * plan is then made in the block's own frame, the rest frame (origin at the posed pivot, X across the block, -Y
 * toward its user's edge): the case's grown contour is carried into it and THE BACK EDGE IS TRACED AGAIN there, then
 * held to the block's back line. So the rest can never enter the case: slid sideways its back follows the case's edge
 * there, turned it still follows, pulled away past the case's reach it runs straight along the block's back line. The
 * user's edge is square to the rest's own sides and turns with it. With no pose the plan is the block as the case put
 * it, unchanged.
 *
 * The plan is in the rest frame, mm; `frame` carries it onto the half's local frame (the frame the contour is in).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2 } from 'manifold-3d';
import type { ManifoldModule } from '../manifold';
import { normalizeCcw, offsetRound, signedArea } from '../shell/outline2d';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';
import type { WristRestPose } from '@/types/keyboardTypes.wristRest';

/** The printing gap between the rest's back edge and the case, mm. */
export const WRIST_REST_GAP_MM = BUILD_TOLERANCE_MM;

/** Segments per 360 degrees of the grown contour's rounds: a chord stands under 0.001 mm off its arc at the gap. */
const GAP_ROUND_SEGMENTS = 64;

/** Two edge points closer than this are one, mm. */
const SAME_POINT_MM = 1e-6;

/** The nearest two points of the plan's outline stand, mm: far under what the printer shows, far over the float
 * noise a trace leaves (the envelope's stops and a held line's crossings land micrometres from a contour's own
 * vertex), so no edge of the outline is a sliver the top's mesh cannot triangulate cleanly. */
const OUTLINE_SPACING_MM = 0.01;

/** The shallowest the rest may be anywhere across its width, mm: a depth the printer can show. */
const SHALLOWEST_MM = BUILD_TOLERANCE_MM;

/** No pose: the rest where the case puts it. */
export const WRIST_REST_NO_POSE: WristRestPose = { angleDeg: 0, offsetXMm: 0, offsetYMm: 0 };

/** The rest frame on the half: a point `p` of the plan stands at `origin + R(angleDeg) p` in the half's frame. */
export interface WristRestFrame {
  originX: number;
  originY: number;
  angleDeg: number;
}

export interface WristRestPlan {
  /** The whole outline, counter-clockwise: the user's edge, the right side, the back edge from right to left, the
   * left side. */
  outline: Vec2[];
  /** The back edge, from the left side to the right, as traced from the grown contour and held to the back line. */
  backEdge: Vec2[];
  /** The case's own plan width in the rest frame, X: the back edge follows the contour over it, outside it the edge
   * runs straight. */
  caseMinX: number;
  caseMaxX: number;
  /** The user's straight edge, Y. */
  userEdgeY: number;
  /** The rest's middle across its width, X. */
  centreX: number;
  /** Where the rest frame stands on the half. */
  frame: WristRestFrame;
}

/** The plan, or why there is none: `footprint` the block the rest would stand on (in the rest frame) and `frame`
 * where, when the case gave a place for one, so a failed rest can still be drawn. */
export type WristRestPlanResult =
  | { plan: WristRestPlan }
  | { fault: string; footprint: Vec2[] | null; frame: WristRestFrame | null };

/** Which side of the case's middle a rest starts on: 0 centred, -1 and 1 the left and right rest of a pair on a
 * one-body board. */
export type WristRestStartShift = -1 | 0 | 1;

/** The pose a half's rest takes: the left half's as it is, the right half's mirrored in X. */
export function wristRestPoseFor(side: 'left' | 'right', pose: WristRestPose): WristRestPose {
  return side === 'right' ? { angleDeg: -pose.angleDeg, offsetXMm: -pose.offsetXMm, offsetYMm: pose.offsetYMm } : pose;
}

/** The lowest of `values` by a loop: a long list is never passed as arguments (`Math.min(...list)` overflows the stack
 * past the engine's argument limit); `Infinity` for none. */
export function lowestOf(values: Iterable<number>): number {
  let low = Infinity;
  for (const v of values) if (v < low) low = v;
  return low;
}

/** The highest of `values` by a loop (see `lowestOf`); `-Infinity` for none. */
export function highestOf(values: Iterable<number>): number {
  let high = -Infinity;
  for (const v of values) if (v > high) high = v;
  return high;
}

/** The contour without points closer than 0.1 mm to the one before it, counter-clockwise. */
function cleanRing(contour: ReadonlyArray<{ x: number; y: number }>): Vec2[] {
  const out: Vec2[] = [];
  for (const p of contour) {
    const last = out.at(-1);
    if (!last || Math.hypot(p.x - last[0], p.y - last[1]) >= 0.1) out.push([p.x, p.y]);
  }
  const first = out[0], last = out.at(-1);
  if (first && last && out.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.1) out.pop();
  return normalizeCcw(out);
}

/**
 * The lower envelope of the loop `ring` over `xa`..`xb`: at each X, the lowest point of the loop's boundary, left to
 * right. Between two of the loop's vertex X's the edges crossing a vertical line do not change and never cross, so
 * one edge is lowest over the whole span; where the lowest edge changes the envelope may jump, and the jump is kept as
 * a vertical step of the edge.
 */
function lowerEnvelope(ring: Vec2[], xa: number, xb: number): Vec2[] {
  const xs = [xa, xb, ...ring.map((p) => p[0]).filter((x) => x > xa && x < xb)].sort((a, b) => a - b);
  const stops = xs.filter((x, i) => i === 0 || x - xs[i - 1] > SAME_POINT_MM);
  const edges = ring.map((p, i) => [p, ring[(i + 1) % ring.length]] as const)
    .filter(([p, q]) => Math.abs(q[0] - p[0]) > SAME_POINT_MM);
  const yOn = ([p, q]: readonly [Vec2, Vec2], x: number): number => p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
  const out: Vec2[] = [];
  const push = (pt: Vec2): void => {
    const last = out.at(-1);
    if (!last || Math.abs(last[0] - pt[0]) > SAME_POINT_MM || Math.abs(last[1] - pt[1]) > SAME_POINT_MM) out.push(pt);
  };
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i], b = stops[i + 1], m = (a + b) / 2;
    let lowest: readonly [Vec2, Vec2] | null = null;
    let lowestY = Infinity;
    for (const e of edges) {
      if (m <= Math.min(e[0][0], e[1][0]) || m >= Math.max(e[0][0], e[1][0])) continue;
      const y = yOn(e, m);
      if (y < lowestY) { lowestY = y; lowest = e; }
    }
    if (!lowest) continue;
    push([a, yOn(lowest, a)]);
    push([b, yOn(lowest, b)]);
  }
  return out;
}

/** The back edge traced from the grown loop over `x0`..`x1`, left to right, run on straight at its last height past
 * the loop's width; empty where the loop does not reach across any of it. */
function traceBack(grown: Vec2[], x0: number, x1: number): Vec2[] {
  const grownMinX = lowestOf(grown.map((p) => p[0]));
  const grownMaxX = highestOf(grown.map((p) => p[0]));
  const lo = Math.max(x0, grownMinX), hi = Math.min(x1, grownMaxX);
  if (!(hi - lo > SAME_POINT_MM)) return [];
  const edge = lowerEnvelope(grown, lo, hi);
  if (edge.length < 2) return [];
  const first = edge[0], last = edge[edge.length - 1];
  if (first[0] > x0 + SAME_POINT_MM) edge.unshift([x0, first[1]]);
  if (last[0] < x1 - SAME_POINT_MM) edge.push([x1, last[1]]);
  return edge;
}

/** The polyline `line` held at or under `yMax`: a run above it is laid on it, with a point where the line crosses. */
function heldUnder(line: Vec2[], yMax: number): Vec2[] {
  const out: Vec2[] = [];
  const push = (pt: Vec2): void => {
    const last = out.at(-1);
    if (!last || Math.abs(last[0] - pt[0]) > SAME_POINT_MM || Math.abs(last[1] - pt[1]) > SAME_POINT_MM) out.push(pt);
  };
  line.forEach((p, i) => {
    if (i > 0) {
      const q = line[i - 1];
      if ((q[1] - yMax) * (p[1] - yMax) < 0) {
        const s = (yMax - q[1]) / (p[1] - q[1]);
        push([q[0] + s * (p[0] - q[0]), yMax]);
      }
    }
    push([p[0], Math.min(p[1], yMax)]);
  });
  return out;
}

/** The polyline `line` with no point nearer than `minMm` to the one kept before it; its two ends are kept, the last
 * taking the place of a kept point too near it. */
function spacedOut(line: Vec2[], minMm: number): Vec2[] {
  const out: Vec2[] = [];
  line.forEach((p, i) => {
    const last = out.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minMm) out.push(p);
    else if (i === line.length - 1 && out.length > 1) out[out.length - 1] = p;
  });
  return out;
}

/** Where the polyline `line` (left to right) stands at `x`: the first of its segments over `x`, Y. */
function yAt(line: Vec2[], x: number): number {
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]];
    if (x < Math.min(p[0], q[0]) - SAME_POINT_MM || x > Math.max(p[0], q[0]) + SAME_POINT_MM) continue;
    return Math.abs(q[0] - p[0]) > SAME_POINT_MM ? p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]) : Math.min(p[1], q[1]);
  }
  return line[0][1];
}

/** `p` carried from the half's frame into the frame standing at `frame`. */
export function intoFrame(frame: WristRestFrame, [x, y]: Vec2): Vec2 {
  const a = (frame.angleDeg * Math.PI) / 180;
  const dx = x - frame.originX, dy = y - frame.originY;
  return [Math.cos(a) * dx + Math.sin(a) * dy, -Math.sin(a) * dx + Math.cos(a) * dy];
}

/** `p` of the plan carried onto the half's frame. */
export function ontoHalf(frame: WristRestFrame, [x, y]: Vec2): Vec2 {
  const a = (frame.angleDeg * Math.PI) / 180;
  return [frame.originX + Math.cos(a) * x - Math.sin(a) * y, frame.originY + Math.sin(a) * x + Math.cos(a) * y];
}

/**
 * The rest's plan for a half whose case stands on `contour` (the walls' bottom outer loop, either winding): `widthMm`
 * across, reaching `depthMm` toward the user from the case's frontmost point, standing at `pose` (the half's own,
 * mirrored already: `wristRestPoseFor`). `startShift` moves where the rest starts, before the pose, to that side of
 * the case's middle: 0 centred (one rest), -1 and 1 the two rests of a pair, each a quarter of the case's width out, or
 * half its own width where that is farther, so a pair starts side by side.
 */
export function wristRestPlan(
  mf: ManifoldModule,
  contour: ReadonlyArray<{ x: number; y: number }>,
  widthMm: number,
  depthMm: number,
  pose: WristRestPose,
  startShift: WristRestStartShift = 0,
): WristRestPlanResult {
  const ring = cleanRing(contour);
  if (ring.length < 3 || !(signedArea(ring) > 0)) return { fault: 'the case\'s contour encloses nothing to build the rest from', footprint: null, frame: null };
  const grown = offsetRound(mf, ring, WRIST_REST_GAP_MM, GAP_ROUND_SEGMENTS)
    .map(normalizeCcw)
    .reduce<Vec2[] | null>((best, poly) => (!best || signedArea(poly) > signedArea(best) ? poly : best), null);
  if (!grown || grown.length < 3) return { fault: 'the case\'s contour encloses nothing to build the rest from', footprint: null, frame: null };

  // The block the case puts the rest on, and its pivot, in the half's frame.
  const caseLeftX = lowestOf(ring.map((p) => p[0])), caseRightX = highestOf(ring.map((p) => p[0]));
  const halfW = widthMm / 2;
  // A pair's rest starts a quarter of the case's width from its middle, or half its own width where that is farther,
  // so the two start side by side and never into each other.
  const centreX = (caseLeftX + caseRightX) / 2 + startShift * Math.max((caseRightX - caseLeftX) / 4, halfW);
  const placed = traceBack(grown, centreX - halfW, centreX + halfW);
  if (placed.length < 2) return { fault: 'the case\'s front reaches across none of the rest\'s width', footprint: null, frame: null };
  const pivotY = yAt(placed, centreX);
  const backY = highestOf(placed.map((p) => p[1])) - pivotY;
  const userEdgeY = lowestOf(placed.map((p) => p[1])) - depthMm - pivotY;
  const footprint: Vec2[] = [[-halfW, userEdgeY], [halfW, userEdgeY], [halfW, backY], [-halfW, backY]];

  if (![pose.angleDeg, pose.offsetXMm, pose.offsetYMm].every(Number.isFinite)) {
    return { fault: `the rest's pose is not three numbers (${JSON.stringify(pose)})`, footprint, frame: { originX: centreX, originY: pivotY, angleDeg: 0 } };
  }
  const frame: WristRestFrame = { originX: centreX + pose.offsetXMm, originY: pivotY - pose.offsetYMm, angleDeg: pose.angleDeg };

  // The plan in the rest frame: the back edge traced again from the case carried into it, held to the block's back.
  const grownHere = grown.map((p) => intoFrame(frame, p));
  const ringHere = ring.map((p) => intoFrame(frame, p));
  const traced = traceBack(grownHere, -halfW, halfW);
  const backEdge = traced.length >= 2 ? spacedOut(heldUnder(traced, backY), OUTLINE_SPACING_MM) : [[-halfW, backY], [halfW, backY]] as Vec2[];
  const shallowest = lowestOf(backEdge.map((p) => p[1])) - userEdgeY;
  if (shallowest < SHALLOWEST_MM) {
    return { fault: `the rest stands into the case: its depth there is ${shallowest.toFixed(1)} mm; move it toward the user`, footprint, frame };
  }
  const outline: Vec2[] = [[-halfW, userEdgeY], [halfW, userEdgeY], ...[...backEdge].reverse()];
  return {
    plan: {
      outline,
      backEdge,
      caseMinX: lowestOf(ringHere.map((p) => p[0])),
      caseMaxX: highestOf(ringHere.map((p) => p[0])),
      userEdgeY,
      centreX: 0,
      frame,
    },
  };
}
