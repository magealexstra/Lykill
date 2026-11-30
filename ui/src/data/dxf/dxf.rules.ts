/**
 * The loop rule: of a drawing's closed loops, exactly one contains all the others and is the perimeter, and every
 * other loop is a hole. Anything else refuses the file with its reason: no loop, a loop with no area or over the size
 * limit, a loop crossing itself or another, two outer loops, a hole outside the perimeter, a loop inside a hole.
 * The perimeter comes out counter-clockwise and each hole clockwise.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { DXF_CLOSURE_TOLERANCE_MM, DXF_MAX_EXTENT_MM } from './dxf.constants';
import { DxfRefusalError, type Point2 } from './dxf.types';
import { insideLoop } from '@/components/viewport/shell/outline2d';

interface Loop {
  points: Point2[];
  /** Signed area, positive counter-clockwise. */
  area: number;
  min: Point2;
  max: Point2;
}

const at = (p: Point2): string => `(${p[0].toFixed(2)}, ${p[1].toFixed(2)}) mm`;

function describe(points: Point2[]): Loop {
  let area = 0;
  const min: Point2 = [Infinity, Infinity];
  const max: Point2 = [-Infinity, -Infinity];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    area += (p[0] * q[1] - q[0] * p[1]) / 2;
    min[0] = Math.min(min[0], p[0]);
    min[1] = Math.min(min[1], p[1]);
    max[0] = Math.max(max[0], p[0]);
    max[1] = Math.max(max[1], p[1]);
  });
  return { points, area, min, max };
}

/** How far `p` lies from the segment `a`-`b`. */
function pointToSegment(p: Point2, a: Point2, b: Point2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

const turn = (a: Point2, b: Point2, c: Point2): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

/** True when the segments cross, or come within the closure tolerance of each other (a touch is a joint the loop step
 * would have chained, so two loops meeting there are refused as touching). */
function segmentsMeet(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return true;
  const tol = DXF_CLOSURE_TOLERANCE_MM;
  return pointToSegment(a, c, d) <= tol || pointToSegment(b, c, d) <= tol || pointToSegment(c, a, b) <= tol || pointToSegment(d, a, b) <= tol;
}

/** The first point where an edge of `a` meets an edge of `b`, or null. */
function firstMeeting(a: readonly Point2[], b: readonly Point2[]): Point2 | null {
  for (let i = 0; i < a.length; i++) {
    const a0 = a[i];
    const a1 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      if (segmentsMeet(a0, a1, b[j], b[(j + 1) % b.length])) return a0;
    }
  }
  return null;
}

/** The first point where a loop's edge meets one of its own non-adjacent edges, or null. */
function firstSelfMeeting(points: readonly Point2[]): Point2 | null {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsMeet(points[i], points[i + 1], points[j], points[(j + 1) % n])) return points[i];
    }
  }
  return null;
}

const overlapsBox = (a: Loop, b: Loop): boolean => {
  const tol = DXF_CLOSURE_TOLERANCE_MM;
  return a.min[0] <= b.max[0] + tol && b.min[0] <= a.max[0] + tol && a.min[1] <= b.max[1] + tol && b.min[1] <= a.max[1] + tol;
};

/** The perimeter and the holes of the loops; refuses what the rule forbids. */
export function pickPerimeter(chained: readonly Point2[][]): { perimeter: Point2[]; holes: Point2[][] } {
  if (chained.length === 0) throw new DxfRefusalError('the drawing holds no closed loop');
  const loops = chained.map(describe);

  for (const loop of loops) {
    if (loop.points.length < 3 || Math.abs(loop.area) <= DXF_CLOSURE_TOLERANCE_MM ** 2) {
      throw new DxfRefusalError(`a loop near ${at(loop.points[0])} has no area`);
    }
    const width = loop.max[0] - loop.min[0];
    const height = loop.max[1] - loop.min[1];
    if (width > DXF_MAX_EXTENT_MM || height > DXF_MAX_EXTENT_MM) {
      throw new DxfRefusalError(
        `a loop near ${at(loop.points[0])} spans ${width.toFixed(1)} x ${height.toFixed(1)} mm; a panel is at most ${DXF_MAX_EXTENT_MM} mm in either axis`,
      );
    }
    const crossing = firstSelfMeeting(loop.points);
    if (crossing) throw new DxfRefusalError(`a loop crosses itself near ${at(crossing)}`);
  }
  for (let i = 0; i < loops.length; i++) {
    for (let j = i + 1; j < loops.length; j++) {
      if (!overlapsBox(loops[i], loops[j])) continue;
      const meeting = firstMeeting(loops[i].points, loops[j].points);
      if (meeting) throw new DxfRefusalError(`two loops cross or touch near ${at(meeting)}`);
    }
  }

  // With no two loops meeting, one vertex of a loop says whether the whole loop lies inside another.
  const containers = loops.map((loop, i) => loops.filter((other, j) => j !== i && insideLoop(other.points, loop.points[0])));
  const outer = loops.filter((_, i) => containers[i].length === 0);
  const perimeter = outer.reduce((best, loop) => (Math.abs(loop.area) > Math.abs(best.area) ? loop : best));
  if (outer.length > 1) {
    const stray = outer.find((loop) => loop !== perimeter) ?? perimeter;
    throw new DxfRefusalError(
      containers.some((c) => c.includes(perimeter))
        ? `a loop near ${at(stray.points[0])} lies outside the perimeter, so it is not a hole`
        : `the drawing has ${outer.length} outer loops and none holds the others`,
    );
  }
  const holes = loops.filter((_, i) => containers[i].length > 0);
  const nested = holes.find((hole) => containers[loops.indexOf(hole)].length > 1);
  if (nested) throw new DxfRefusalError(`a loop near ${at(nested.points[0])} lies inside a hole; a panel holds no island`);

  const wound = (loop: Loop, counterClockwise: boolean): Point2[] => (loop.area > 0 === counterClockwise ? loop.points : [...loop.points].reverse());
  return { perimeter: wound(perimeter, true), holes: holes.map((hole) => wound(hole, false)) };
}
