/**
 * outline2d.plan.ts -- the small plan-geometry functions every engine reads, each written once: whether a point is
 * inside a closed loop (even-odd), a point's distance to a segment and to a closed loop, a loop's signed area, and a
 * point mirrored in x.
 *
 * A point is an `{x, y}` object or an `[x, y]` tuple, and a loop is a list of either; the functions take both, and the
 * per-point arithmetic is one function for both shapes (`crossesRay`, `segmentDistance`, `crossTerm`), so the two
 * shapes give the same bits. A loop is closed: its last point joins its first. An empty loop has no inside and no
 * edge: nothing is inside it, and its distance is `Infinity`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A plan point as an object. */
export interface PlanXY {
  readonly x: number;
  readonly y: number;
}

/** A plan point as a tuple. */
export type PlanTuple = readonly [number, number];

/** A plan point in either shape. */
export type PlanPoint = PlanXY | PlanTuple;

/** A closed plan loop of either point shape. */
export type PlanLoop = readonly PlanXY[] | readonly PlanTuple[];

const isTupleLoop = (loop: PlanLoop): loop is readonly PlanTuple[] => Array.isArray(loop[0]);
const isTuple = (p: PlanPoint): p is PlanTuple => Array.isArray(p);

/** Whether the even-odd ray cast from `(px, py)` towards +x crosses the edge from `(xi, yi)` to `(xj, yj)`. A point
 * on a horizontal edge, or level with its upper end, does not cross it. */
export function crossesRay(px: number, py: number, xi: number, yi: number, xj: number, yj: number): boolean {
  return yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
}

/** The distance from `(px, py)` to the segment `(ax, ay)`-`(bx, by)`: to its nearest point, a zero-length segment's
 * being its one point. */
export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Whether a point stands inside the closed loop `loop` (even-odd), the point as one argument or as `x`, `y`. Each
 * edge is read from point `i` to the one before it (`crossesRay`), the order the ray's on-edge answer follows. */
export function insideLoop(loop: PlanLoop, p: PlanPoint): boolean;
export function insideLoop(loop: PlanLoop, x: number, y: number): boolean;
export function insideLoop(loop: PlanLoop, a: PlanPoint | number, b?: number): boolean {
  const x = typeof a === 'number' ? a : isTuple(a) ? a[0] : a.x;
  const y = typeof a === 'number' ? (b as number) : isTuple(a) ? a[1] : a.y;
  const n = loop.length;
  let inside = false;
  if (isTupleLoop(loop)) {
    for (let i = 0, j = n - 1; i < n; j = i++) {
      if (crossesRay(x, y, loop[i][0], loop[i][1], loop[j][0], loop[j][1])) inside = !inside;
    }
  } else {
    for (let i = 0, j = n - 1; i < n; j = i++) {
      if (crossesRay(x, y, loop[i].x, loop[i].y, loop[j].x, loop[j].y)) inside = !inside;
    }
  }
  return inside;
}

/** The distance from `p` to the segment `a`-`b` (`segmentDistance`), all three of one shape. */
export function distanceToSegment(p: PlanXY, a: PlanXY, b: PlanXY): number;
export function distanceToSegment(p: PlanTuple, a: PlanTuple, b: PlanTuple): number;
export function distanceToSegment(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  if (isTuple(p) && isTuple(a) && isTuple(b)) return segmentDistance(p[0], p[1], a[0], a[1], b[0], b[1]);
  const [q, s, t] = [p as PlanXY, a as PlanXY, b as PlanXY];
  return segmentDistance(q.x, q.y, s.x, s.y, t.x, t.y);
}

/** The distance from a point to the closed loop `loop`'s edges, the point as one argument or as `x`, `y`;
 * `Infinity` for an empty loop. Each edge is read from point `i` to the one after it (`segmentDistance`). */
export function distanceToLoop(loop: PlanLoop, p: PlanPoint): number;
export function distanceToLoop(loop: PlanLoop, x: number, y: number): number;
export function distanceToLoop(loop: PlanLoop, a: PlanPoint | number, b?: number): number {
  const x = typeof a === 'number' ? a : isTuple(a) ? a[0] : a.x;
  const y = typeof a === 'number' ? (b as number) : isTuple(a) ? a[1] : a.y;
  const n = loop.length;
  let best = Infinity;
  if (isTupleLoop(loop)) {
    for (let i = 0; i < n; i++) {
      const s = loop[i], e = loop[(i + 1) % n];
      best = Math.min(best, segmentDistance(x, y, s[0], s[1], e[0], e[1]));
    }
  } else {
    for (let i = 0; i < n; i++) {
      const s = loop[i], e = loop[(i + 1) % n];
      best = Math.min(best, segmentDistance(x, y, s.x, s.y, e.x, e.y));
    }
  }
  return best;
}

/** One edge's term of the shoelace sum. */
const crossTerm = (px: number, py: number, qx: number, qy: number): number => px * qy - qx * py;

/** The loop's signed area, mm2: positive counter-clockwise, negative clockwise; 0 for an empty loop. */
export function signedArea(loop: PlanLoop): number {
  const n = loop.length;
  let area = 0;
  if (isTupleLoop(loop)) {
    for (let i = 0; i < n; i++) {
      const p = loop[i], q = loop[(i + 1) % n];
      area += crossTerm(p[0], p[1], q[0], q[1]);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const p = loop[i], q = loop[(i + 1) % n];
      area += crossTerm(p.x, p.y, q.x, q.y);
    }
  }
  return area / 2;
}

/** `p` mirrored in x, every other field kept. */
export const mirrorX = <T extends { readonly x: number }>(p: T): T => ({ ...p, x: -p.x });

/** The plan point `p` mirrored in x, as a new `{x, y}` holding only those two. */
export const mirrorPointX = (p: PlanXY): { x: number; y: number } => ({ x: -p.x, y: p.y });
