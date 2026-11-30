/**
 * Samples the DXF's curves to polylines at the facet rule: an arc, a circle, a polyline's bulge and a spline become
 * points on the true curve no farther than `DXF_FACET_SAG_MM` from it. Every function works in millimetres.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { DXF_FACET_SAG_MM } from './dxf.constants';
import type { Point2 } from './dxf.types';

/** Facets in a circle at the least, whatever its radius, so a tiny hole is still a closed polygon. */
const MIN_CIRCLE_SEGMENTS = 8;

/** How many times a spline's span is halved at the most while it is still farther than the sag from its chord. */
const MAX_SPLINE_DEPTH = 14;

/** Each spline span starts as this many equal parameter steps, so a span whose curve returns to its chord at the
 * midpoint is not read as straight. */
const SPLINE_SPAN_STEPS = 8;

/** The angle one facet spans so its chord sags at most the rule on a circle of `radius`. */
function facetAngle(radius: number): number {
  return 2 * Math.acos(Math.max(-1, 1 - DXF_FACET_SAG_MM / radius));
}

/** Points along the arc about `center` from angle `startRad` sweeping `sweepRad` (signed, counter-clockwise
 * positive), both ends included. */
export function sampleArc(center: Point2, radius: number, startRad: number, sweepRad: number): Point2[] {
  const segments = Math.max(1, Math.ceil(Math.abs(sweepRad) / facetAngle(radius)));
  const points: Point2[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = startRad + (sweepRad * i) / segments;
    points.push([center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a)]);
  }
  return points;
}

/** The circle's points counter-clockwise from angle 0, the closing point left out. */
export function sampleCircle(center: Point2, radius: number): Point2[] {
  const segments = Math.max(MIN_CIRCLE_SEGMENTS, Math.ceil((2 * Math.PI) / facetAngle(radius)));
  const points: Point2[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (2 * Math.PI * i) / segments;
    points.push([center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a)]);
  }
  return points;
}

/** The arc a polyline's bulge makes between two vertices, both ends included. The bulge is the tangent of a quarter
 * of the arc's sweep; positive runs counter-clockwise from `from` to `to`; zero is the straight chord. */
export function sampleBulge(from: Point2, to: Point2, bulge: number): Point2[] {
  const chordX = to[0] - from[0];
  const chordY = to[1] - from[1];
  const chord = Math.hypot(chordX, chordY);
  if (bulge === 0 || chord === 0) return [from, to];
  const sweep = 4 * Math.atan(bulge);
  const radius = chord / (2 * Math.sin(Math.abs(sweep) / 2));
  // The centre lies on the chord's perpendicular bisector: on the chord's left for a counter-clockwise arc under a
  // half circle, on its right for a clockwise one, and across the chord once the arc passes the half circle (the
  // cosine turns negative there).
  const offset = radius * Math.cos(sweep / 2) * Math.sign(sweep);
  const midX = (from[0] + to[0]) / 2;
  const midY = (from[1] + to[1]) / 2;
  const center: Point2 = [midX - (chordY / chord) * offset, midY + (chordX / chord) * offset];
  const startAngle = Math.atan2(from[1] - center[1], from[0] - center[0]);
  const points = sampleArc(center, radius, startAngle, sweep);
  points[0] = from;
  points[points.length - 1] = to;
  return points;
}

/** A spline as the file stores it: control points, optional weights, knots and degree. */
export interface DxfSplineData {
  degree: number;
  knots: number[];
  control: Point2[];
  /** One weight per control point, or empty for a non-rational spline. */
  weights: number[];
}

/** The curve's point at parameter `u`, by de Boor's algorithm in homogeneous coordinates (a weighted spline is a
 * spline of `[w x, w y, w]`). */
function splinePoint(spline: DxfSplineData, u: number): Point2 {
  const { degree, knots, control, weights } = spline;
  const n = control.length;
  let k = degree;
  while (k < n - 1 && u >= knots[k + 1]) k++;
  const d: [number, number, number][] = [];
  for (let j = 0; j <= degree; j++) {
    const index = j + k - degree;
    const w = weights.length > 0 ? weights[index] : 1;
    d.push([control[index][0] * w, control[index][1] * w, w]);
  }
  for (let r = 1; r <= degree; r++) {
    for (let j = degree; j >= r; j--) {
      const left = knots[j + k - degree];
      const span = knots[j + 1 + k - r] - left;
      const alpha = span === 0 ? 0 : (u - left) / span;
      for (let c = 0; c < 3; c++) d[j][c] = (1 - alpha) * d[j - 1][c] + alpha * d[j][c];
    }
  }
  const [x, y, w] = d[degree];
  return [x / w, y / w];
}

/** How far `p` lies from the segment `a`-`b`. */
function distanceToSegment(p: Point2, a: Point2, b: Point2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** The spline's points from its first to its last parameter, each span halved until the curve's midpoint of every
 * chord lies within the sag rule. */
export function sampleSpline(spline: DxfSplineData): Point2[] {
  const { degree, knots, control } = spline;
  const start = knots[degree];
  const end = knots[control.length];
  const points: Point2[] = [splinePoint(spline, start)];

  const refine = (u0: number, p0: Point2, u1: number, p1: Point2, depth: number): void => {
    const um = (u0 + u1) / 2;
    const pm = splinePoint(spline, um);
    if (depth < MAX_SPLINE_DEPTH && distanceToSegment(pm, p0, p1) > DXF_FACET_SAG_MM) {
      refine(u0, p0, um, pm, depth + 1);
      refine(um, pm, u1, p1, depth + 1);
    } else {
      points.push(p1);
    }
  };

  const breaks = [...new Set(knots.filter((u) => u >= start && u <= end))].sort((a, b) => a - b);
  for (let s = 0; s + 1 < breaks.length; s++) {
    const span = breaks[s + 1] - breaks[s];
    let u0 = breaks[s];
    let p0 = points[points.length - 1];
    for (let step = 1; step <= SPLINE_SPAN_STEPS; step++) {
      const u1 = step === SPLINE_SPAN_STEPS ? breaks[s + 1] : breaks[s] + (span * step) / SPLINE_SPAN_STEPS;
      const p1 = splinePoint(spline, u1);
      refine(u0, p0, u1, p1, 0);
      u0 = u1;
      p0 = p1;
    }
  }
  return points;
}
