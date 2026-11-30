/**
 * loopSegmentIndex.ts -- a closed loop's segments in a uniform grid, built once per loop and read by every
 * nearest-point and inside query on it: the screw solve reads the wall's loops and the boss-inset locus thousands of
 * times per solve, and a walk over every segment was most of its cost. The walks take the index in place of the loop
 * (`closestPointOnPolygon2D`, `isPointInPolygon2D`, `closestOnLoop` in `flat/flatEdits/flatEdits.fasteners.ts`).
 *
 * Each query gives the walk's own answer, bit for bit:
 *   - A segment is read with its walk's arithmetic, operation for operation (`polygonSegmentFoot2D`,
 *     `loopSegmentFoot2D`), so a segment read by both gives the same bits. The walks keep their own copy, inline, so
 *     a loop passed as an array runs the walk's code unchanged: a change to one is made to both. The inside test is
 *     one function both read (`crossesRay`, the walk's `insideLoop`).
 *   - The nearest point: the grid's cells are read in square rings round the query's cell until every cell not yet
 *     read lies farther from the query than the best distance found, by `PASS_MARGIN_MM`. Each segment is listed in
 *     every cell its box (padded by `BOX_PAD_MM`) meets, so a segment not read has every point, and its computed foot,
 *     farther than the best: it can be neither nearer nor as near. Of the segments read, the least distance wins and,
 *     at equal distance, the first segment in loop order: the walk's tie, since the walk keeps a later segment only
 *     when it is strictly nearer. `closestOnLoop`'s walk passes a segment by unread only when its squared distance
 *     stands clearly over the best's (`CLOSER_SQUARE_MARGIN`), which never passes by the nearest nor an equal one, so
 *     the index reads no square and keeps the same segment.
 *   - Inside: an edge the ray from the query can cross spans the query's height, so it is listed in the query's row
 *     of the grid (an edge's rows and the query's row are found by the same rounding, which keeps their order); the
 *     crossings are counted on that row's edges alone, and their parity is the walk's.
 * A query point that is not finite, or a loop with a coordinate that is not, has no place in the grid: the index
 * answers `null` and the walk reads the copied loop itself.
 *
 * The index copies the loop: changing the loop after does not change the index's answers.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { crossesRay } from '../shell/outline2d';

/** The nearest point of a loop's boundary to a query, its distance and the segment it lies on. */
export interface ClosestPolygonPoint2D {
  point: THREE.Vector2;
  distance: number;
  edgeIndex: number;
}

/** One segment's nearest point to a query and its distance, written in place so a query allocates nothing. */
interface SegmentFoot2D {
  x: number;
  y: number;
  d: number;
}


/** The nearest point of the segment `(ax, ay)`-`(bx, by)` to `(px, py)` and its distance, into `out`, as
 * `closestPointOnPolygon2D` reads every segment: a segment under 1e-3 mm long is its first point. */
function polygonSegmentFoot2D(
  px: number, py: number, ax: number, ay: number, bx: number, by: number, out: SegmentFoot2D,
): void {
  const lx = bx - ax, ly = by - ay;
  const lineLenSq = lx * lx + ly * ly;
  let fx: number, fy: number;
  if (lineLenSq < 1e-6) {
    fx = ax; fy = ay;
  } else {
    const t = Math.max(0, Math.min(1, ((px - ax) * lx + (py - ay) * ly) / lineLenSq));
    fx = ax + t * lx; fy = ay + t * ly;
  }
  const dx = px - fx, dy = py - fy;
  out.x = fx; out.y = fy; out.d = Math.sqrt(dx * dx + dy * dy);
}

/** The nearest point of the segment `(ax, ay)`-`(bx, by)` to `(px, py)`, into `out` (its `d` left alone), as
 * `closestOnLoop` reads every segment: a zero-length segment is its first point. */
function loopSegmentFoot2D(
  px: number, py: number, ax: number, ay: number, bx: number, by: number, out: SegmentFoot2D,
): void {
  const ex = bx - ax;
  const ey = by - ay;
  const l2 = ex * ex + ey * ey;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / l2)) : 0;
  out.x = ax + ex * u;
  out.y = ay + ey * u;
}

/** How far each segment's box is padded before it is listed in the cells it meets, mm: far over the rounding of a foot
 * computed on it and of the cell it falls in, so the foot stands in a listed cell. */
const BOX_PAD_MM = 1e-6;

/** How much nearer than the best distance an unread cell must be before the search reads it, mm: far over the rounding
 * of a distance and of a cell's edge, so a segment passed by is truly farther. */
const PASS_MARGIN_MM = 1e-7;

/** A cell's side in the loop's mean segment lengths: the wall loops' queries stand a boss inset off the wall, a
 * ring of cells or two away. */
const CELL_SEGMENTS = 2;

/** The most cells per segment the grid may have, so a loop's grid never outgrows its segment count. */
const CELLS_PER_SEGMENT_MAX = 4;

/** The least cell side, mm (a loop whose points all coincide). */
const CELL_MIN_MM = 1e-3;

/** Segments listed per cell: `start[c]` to `start[c + 1]` are cell `c`'s segments in `items`, in loop order. */
interface CellLists {
  start: Int32Array;
  items: Int32Array;
}

/** The lists of `cellCount` cells, each segment listed in the cells `forEachCell` visits for it. */
function buildCellLists(cellCount: number, n: number, forEachCell: (segment: number, visit: (cell: number) => void) => void): CellLists {
  const start = new Int32Array(cellCount + 1);
  for (let s = 0; s < n; s++) forEachCell(s, (c) => { start[c + 1]++; });
  for (let c = 0; c < cellCount; c++) start[c + 1] += start[c];
  const fill = start.slice(0, cellCount);
  const items = new Int32Array(start[cellCount]);
  for (let s = 0; s < n; s++) forEachCell(s, (c) => { items[fill[c]++] = s; });
  return { start, items };
}

/** A closed loop's segments, segment `i` from point `i` to point `i + 1` (the last back to the first), in a grid. */
export class LoopSegmentIndex {
  /** The loop's points, copied when the index is built. */
  readonly points: readonly THREE.Vector2[];
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  /** False for an empty loop or one with a coordinate that is not finite: every query is the walk's. */
  private readonly gridded: boolean;
  private readonly minX: number = 0;
  private readonly minY: number = 0;
  private readonly cellMm: number = 1;
  private readonly cols: number = 0;
  private readonly rows: number = 0;
  /** Each cell's segments, cell `cy * cols + cx`. */
  private readonly cells: CellLists = { start: new Int32Array(1), items: new Int32Array(0) };
  /** Each row's segments: the ones whose height range meets the row's. */
  private readonly strips: CellLists = { start: new Int32Array(1), items: new Int32Array(0) };
  /** The query each segment was last read by, so a segment listed in several cells is read once per query. */
  private readonly seen: Int32Array;
  private query = 0;
  /** One segment's foot as it is read, then the query's answer. */
  private readonly foot: SegmentFoot2D = { x: 0, y: 0, d: 0 };
  /** The nearest segment read so far in a query, and its foot. */
  private readonly best: SegmentFoot2D & { s: number } = { x: 0, y: 0, d: 0, s: -1 };

  constructor(loop: readonly { x: number; y: number }[]) {
    const n = loop.length;
    this.points = loop.map((p) => new THREE.Vector2(p.x, p.y));
    this.xs = Float64Array.from(loop, (p) => p.x);
    this.ys = Float64Array.from(loop, (p) => p.y);
    this.seen = new Int32Array(n);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, perimeter = 0;
    let finite = n > 0;
    for (let i = 0; i < n; i++) {
      const x = this.xs[i], y = this.ys[i];
      if (!Number.isFinite(x) || !Number.isFinite(y)) finite = false;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      const j = i + 1 === n ? 0 : i + 1;
      perimeter += Math.hypot(this.xs[j] - x, this.ys[j] - y);
    }
    this.gridded = finite;
    if (!finite) return;
    const w = maxX - minX + 2 * BOX_PAD_MM;
    const h = maxY - minY + 2 * BOX_PAD_MM;
    this.cellMm = Math.max(CELL_SEGMENTS * (perimeter / n), Math.sqrt((w * h) / (CELLS_PER_SEGMENT_MAX * n)), CELL_MIN_MM);
    this.minX = minX - BOX_PAD_MM;
    this.minY = minY - BOX_PAD_MM;
    this.cols = Math.floor(w / this.cellMm) + 1;
    this.rows = Math.floor(h / this.cellMm) + 1;
    // Each segment's padded box in cells, clamped to the grid: columns `x0` to `x1`, rows `y0` to `y1`.
    const box = new Int32Array(4 * n);
    for (let s = 0; s < n; s++) {
      const j = s + 1 === n ? 0 : s + 1;
      box[4 * s] = this.colOf(Math.min(this.xs[s], this.xs[j]) - BOX_PAD_MM);
      box[4 * s + 1] = this.colOf(Math.max(this.xs[s], this.xs[j]) + BOX_PAD_MM);
      box[4 * s + 2] = this.rowOf(Math.min(this.ys[s], this.ys[j]) - BOX_PAD_MM);
      box[4 * s + 3] = this.rowOf(Math.max(this.ys[s], this.ys[j]) + BOX_PAD_MM);
    }
    const cols = this.cols;
    this.cells = buildCellLists(cols * this.rows, n, (s, visit) => {
      for (let cy = box[4 * s + 2]; cy <= box[4 * s + 3]; cy++) {
        for (let cx = box[4 * s]; cx <= box[4 * s + 1]; cx++) visit(cy * cols + cx);
      }
    });
    this.strips = buildCellLists(this.rows, n, (s, visit) => {
      for (let cy = box[4 * s + 2]; cy <= box[4 * s + 3]; cy++) visit(cy);
    });
  }

  /** The grid column of `x`, clamped to the grid. */
  private colOf(x: number): number {
    return Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.minX) / this.cellMm)));
  }

  /** The grid row of `y`, clamped to the grid. */
  private rowOf(y: number): number {
    return Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.minY) / this.cellMm)));
  }

  /** Whether the grid can place a query at `(x, y)`. */
  private places(x: number, y: number): boolean {
    return this.gridded && Number.isFinite(x) && Number.isFinite(y);
  }

  /** `closestPointOnPolygon2D` on the loop, or `null` where the grid cannot place `pt` (the walk's to answer). */
  closestPoint(pt: { x: number; y: number }): ClosestPolygonPoint2D | null {
    if (!this.places(pt.x, pt.y)) return null;
    const s = this.nearestSegment(pt.x, pt.y, false);
    return { point: new THREE.Vector2(this.foot.x, this.foot.y), distance: this.foot.d, edgeIndex: s };
  }

  /** `closestOnLoop` on the loop, or `null` where the grid cannot place `p` (the walk's to answer). */
  closestOnLoop(p: { x: number; y: number }): { x: number; y: number; d: number } | null {
    if (!this.places(p.x, p.y)) return null;
    this.nearestSegment(p.x, p.y, true);
    return { x: this.foot.x, y: this.foot.y, d: this.foot.d };
  }

  /** `isPointInPolygon2D` on the loop, or `null` where the grid cannot place `pt` (the walk's to answer). */
  contains(pt: { x: number; y: number }): boolean | null {
    if (!this.places(pt.x, pt.y)) return null;
    const n = this.xs.length;
    const row = this.rowOf(pt.y);
    let inside = false;
    for (let k = this.strips.start[row], end = this.strips.start[row + 1]; k < end; k++) {
      // Segment `s` is the walk's edge from point `s + 1` (its `i`) back to point `s` (its `j`).
      const s = this.strips.items[k];
      const i = s + 1 === n ? 0 : s + 1;
      if (crossesRay(pt.x, pt.y, this.xs[i], this.ys[i], this.xs[s], this.ys[s])) inside = !inside;
    }
    return inside;
  }

  /**
   * The segment nearest `(px, py)`, the first in loop order of equally near ones, with its foot and distance left in
   * `this.foot`: `loop` reads each segment as `closestOnLoop` does, else as `closestPointOnPolygon2D` does.
   */
  private nearestSegment(px: number, py: number, loop: boolean): number {
    if (this.query === 0x7fffffff) { this.seen.fill(0); this.query = 0; }
    this.query++;
    const { cols, rows, minX, minY, cellMm } = this;
    const cx = this.colOf(px);
    const cy = this.rowOf(py);
    const best = this.best;
    best.x = px; best.y = py; best.d = Infinity; best.s = -1;
    for (let ring = 0; ; ring++) {
      const x0 = cx - ring, x1 = cx + ring, y0 = cy - ring, y1 = cy + ring;
      const rx0 = Math.max(0, x0), rx1 = Math.min(cols - 1, x1);
      if (y0 >= 0) for (let x = rx0; x <= rx1; x++) this.readCell(y0 * cols + x, px, py, loop);
      if (y1 < rows && y1 !== y0) for (let x = rx0; x <= rx1; x++) this.readCell(y1 * cols + x, px, py, loop);
      const ry0 = Math.max(0, y0 + 1), ry1 = Math.min(rows - 1, y1 - 1);
      if (x0 >= 0) for (let y = ry0; y <= ry1; y++) this.readCell(y * cols + x0, px, py, loop);
      if (x1 < cols && x1 !== x0) for (let y = ry0; y <= ry1; y++) this.readCell(y * cols + x1, px, py, loop);
      // The nearest an unread cell can be: the gap to the read square's nearest side that is not the grid's edge.
      let unread = Infinity;
      if (x0 > 0) unread = Math.min(unread, px - (minX + x0 * cellMm));
      if (x1 < cols - 1) unread = Math.min(unread, minX + (x1 + 1) * cellMm - px);
      if (y0 > 0) unread = Math.min(unread, py - (minY + y0 * cellMm));
      if (y1 < rows - 1) unread = Math.min(unread, minY + (y1 + 1) * cellMm - py);
      if (unread === Infinity || unread > best.d + PASS_MARGIN_MM) break;
    }
    this.foot.x = best.x; this.foot.y = best.y; this.foot.d = best.d;
    return best.s;
  }

  /** Reads cell `cell`'s segments not yet read by this query into `this.best` (`nearestSegment`). */
  private readCell(cell: number, px: number, py: number, loop: boolean): void {
    const { xs, ys, seen, foot, best, query } = this;
    const { start, items } = this.cells;
    const n = xs.length;
    for (let k = start[cell], end = start[cell + 1]; k < end; k++) {
      const s = items[k];
      if (seen[s] === query) continue;
      seen[s] = query;
      const j = s + 1 === n ? 0 : s + 1;
      if (loop) {
        loopSegmentFoot2D(px, py, xs[s], ys[s], xs[j], ys[j], foot);
        foot.d = Math.hypot(foot.x - px, foot.y - py);
      } else {
        polygonSegmentFoot2D(px, py, xs[s], ys[s], xs[j], ys[j], foot);
      }
      if (foot.d < best.d || (foot.d === best.d && s < best.s)) {
        best.d = foot.d; best.x = foot.x; best.y = foot.y; best.s = s;
      }
    }
  }
}
