/**
 * shellEdits.polygon.ts -- the plan-polygon tests the eased falloff needs to keep an edited loop simple:
 * the fold removal it applies to every edited loop (`unfoldEditedLoop`,
 * and its second pass `removeBacktracking`, which the walls' and the baseplate's own inset rings share),
 * and the self-crossing and "inside the derived loop" tests the drag constraint
 * (`shellEdits.constrain.ts`) checks a move with.
 *
 * Pure functions on `[x, y]` tuples: no store, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { distanceToLoop, insideLoop } from '../outline2d';

export type Vec = [number, number];

/** Where segment p0-p1 crosses segment q0-q1 (touching included), or `null`. */
function segmentCrossing(p0: Vec, p1: Vec, q0: Vec, q1: Vec): Vec | null {
  const rx = p1[0] - p0[0];
  const ry = p1[1] - p0[1];
  const sx = q1[0] - q0[0];
  const sy = q1[1] - q0[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qpx = q0[0] - p0[0];
  const qpy = q0[1] - p0[1];
  const t = (qpx * sy - qpy * sx) / den;
  const u = (qpx * ry - qpy * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [p0[0] + t * rx, p0[1] + t * ry];
}

/** How many edges either side of a reversed run the crossing is looked for (as the walls' own
 * `offsetRingUnfolded`, `enclosure/baseplatePolygonUtils.ts`). */
const UNFOLD_SEARCH_EDGES = 200;

/**
 * An edited loop with its folds removed, count and order kept. `base` is the loop the offsets were
 * applied to and `edited` the result, vertex for vertex. Where the edited edge k points against base
 * edge k the offset reversed it. Two passes:
 *   1. the swallowtails (a push at a concave corner: the two edges' offsets cross before the corner):
 *      the nearest crossing of the forward edges either side of the run is found and every vertex
 *      between them moves to that crossing, which is where the true offset has its corner. This is the
 *      walls' `offsetRingUnfolded` rule on a variable offset;
 *   2. whatever still runs reversed (`removeBacktracking`): a fold whose forward edges do not cross,
 *      a Z, or a small loop inside the run.
 * `folded` is true only when pass 2 gave up and the loop still runs back on itself. A loop with no
 * reversed edge is returned as is (the same array).
 */
export function unfoldEditedLoop(base: readonly Vec[], edited: Vec[]): { loop: Vec[]; folded: boolean } {
  const swallowtails = unfoldSwallowtails(base, edited);
  return removeBacktracking(base, swallowtails);
}

/** Pass 1 of `unfoldEditedLoop`: the swallowtails, by the walls' rule. */
function unfoldSwallowtails(base: readonly Vec[], edited: Vec[]): Vec[] {
  const n = edited.length;
  if (n < 4 || n !== base.length) return edited;
  const backwards = edited.map((p, k) => {
    const q = edited[(k + 1) % n];
    const a = base[k];
    const b = base[(k + 1) % n];
    return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) < 0;
  });
  const start = backwards.indexOf(false);
  if (start < 0 || !backwards.includes(true)) return edited;
  const out = edited.slice();
  const reach = Math.min(UNFOLD_SEARCH_EDGES, Math.floor(n / 2) - 1);
  const span = Math.floor(n / 2);
  const at = (k: number): Vec => out[((k % n) + n) % n];

  for (let step = 0; step < n; step++) {
    const a = start + step;
    if (!backwards[a % n]) continue;
    let b = a;
    while (b + 1 < start + n && backwards[(b + 1) % n]) b++;
    let found: { i: number; j: number; x: Vec } | null = null;
    for (let sum = 2; sum <= 2 * reach && !found; sum++) {
      for (let back = Math.max(1, sum - reach); back <= Math.min(reach, sum - 1) && !found; back++) {
        const i = a - back;
        const j = b + (sum - back);
        // A swallowtail is never more than half the loop: past that, edges `i` and `j` come round to
        // meet from the other side (circular neighbours share a vertex, which "crosses"), and moving
        // every vertex between them to that point would collapse the whole loop to a point. With no
        // crossing the loop is left folded, and the drag constraint refuses it as self-crossing.
        if (j - i > span) continue;
        const x = segmentCrossing(at(i), at(i + 1), at(j), at(j + 1));
        if (x) found = { i, j, x };
      }
    }
    if (found) {
      for (let v = found.i + 1; v <= found.j; v++) out[((v % n) + n) % n] = [found.x[0], found.x[1]];
      step = found.j - start;
    } else {
      step = b - start;
    }
  }
  return out;
}

/** Back-tracking along a base edge shorter than this (mm) is floating-point noise, not a fold. */
const BACKTRACK_TOLERANCE_MM = 1e-6;

/** Two points closer than this (mm) are one point. */
const SAME_POINT_MM = 1e-9;

/** How many edges past a reversed run the crossing that closes it is looked for. */
const BACKTRACK_SEARCH_EDGES = 8;

/** Two consecutive edges turning by more than about 162 degrees are a spike (the loop goes out and
 * comes straight back)... */
const SPIKE_TURN_COS = -0.95;

/** ...unless the base itself turns by more than 120 degrees there (a slot the loop already had). */
const BASE_SHARP_TURN_COS = -0.5;

/**
 * A loop with nothing running reversed, count and order kept. `base` is the loop
 * the offsets were applied to and `loop` the result, vertex for vertex; edge k runs reversed when it
 * goes against base edge k by more than `BACKTRACK_TOLERANCE_MM`. The swallowtail rule (`unfoldEditedLoop`
 * pass 1, `offsetRingUnfolded`) only removes a fold whose forward edges either side cross. On a curve
 * whose radius is under the offset, or where a tangent offset slides one point past its neighbour, the
 * loop can run back without that crossing: a Z (forward, back, forward, side by side), a small loop
 * whose crossing lies inside the run, or a spike at a notch (out and straight back, each edge still
 * along its own base edge because the base turns there; its shorter edge counts as the one running
 * back). Each such run, with the coincident points either side of it, is
 * straightened, repeatedly until none is left:
 *   - collapsed to the nearest crossing that closes a loop over the run, when there is one (the small
 *     loop), as the swallowtail rule does;
 *   - else (the Z) its points are laid evenly, in order, on the chord between the points either side of
 *     it, so they stay distinct (each is a wall column on the sculpted board).
 * `folded` is true when a run was left (the whole loop ran back, or the pass ran out of steps). A loop
 * with no reversed edge is returned as is (the same array).
 */
export function removeBacktracking(base: readonly Vec[], loop: Vec[]): { loop: Vec[]; folded: boolean } {
  const n = loop.length;
  if (n < 4 || n !== base.length) return { loop, folded: false };
  const dir: Vec[] = base.map((a, k) => {
    const b = base[(k + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  let out = loop;
  const mod = (k: number): number => ((k % n) + n) % n;
  const at = (k: number): Vec => out[mod(k)];
  /** Edge k's direction, and its length. */
  const edge = (k: number): { x: number; y: number; l: number } => {
    const p = at(k);
    const q = at(k + 1);
    const x = q[0] - p[0];
    const y = q[1] - p[1];
    return { x, y, l: Math.hypot(x, y) };
  };
  /** Edges k and k + 1 turn back on each other at vertex k + 1 where the base does not. */
  const spike = (k: number): boolean => {
    const e = edge(k);
    const f = edge(k + 1);
    if (e.l <= SAME_POINT_MM || f.l <= SAME_POINT_MM) return false;
    const a = dir[mod(k)];
    const b = dir[mod(k + 1)];
    return (e.x * f.x + e.y * f.y) / (e.l * f.l) < SPIKE_TURN_COS && a[0] * b[0] + a[1] * b[1] > BASE_SHARP_TURN_COS;
  };
  const backwards = (k: number): boolean => {
    const e = edge(k);
    const d = dir[mod(k)];
    if (e.x * d[0] + e.y * d[1] < -BACKTRACK_TOLERANCE_MM) return true;
    // A spike: its shorter edge runs back (each edge may still point along its own base edge, where the
    // base turns at a notch).
    return (spike(k) && e.l <= edge(k + 1).l) || (spike(k - 1) && e.l < edge(k - 1).l);
  };
  const same = (p: Vec, q: Vec): boolean => Math.hypot(q[0] - p[0], q[1] - p[1]) <= SAME_POINT_MM;
  const firstBackwards = (): number => {
    for (let k = 0; k < n; k++) if (backwards(k)) return k;
    return -1;
  };

  let k = firstBackwards();
  if (k < 0) return { loop, folded: false };
  out = loop.slice();
  const span = Math.floor(n / 2);
  for (let step = 0; step < n && k >= 0; step++) {
    // The run: edges a..b, the reversed ones and the zero-length ones either side (a collapsed corner
    // moves as one point).
    let a = k;
    let b = k;
    while (b - a < n - 2 && (backwards(a - 1) || same(at(a - 1), at(a)))) a--;
    while (b - a < n - 2 && (backwards(b + 1) || same(at(b + 1), at(b + 2)))) b++;
    if (b - a >= n - 3) break;

    // The nearest crossing of two edges `i < j` whose loop (vertices i + 1 .. j) takes in the run.
    const reach = Math.min(span - 1, b - a + BACKTRACK_SEARCH_EDGES);
    let found: { i: number; j: number; x: Vec } | null = null;
    for (let i = a - reach; i <= b; i++) {
      for (let j = Math.max(i + 2, a); j <= b + reach; j++) {
        if (j - i > span || (found && j - i >= found.j - found.i)) continue;
        // Edges that share a point (through a collapsed corner) touch there; that is no loop.
        if (same(at(i + 1), at(j)) || same(at(i), at(j + 1))) continue;
        const x = segmentCrossing(at(i), at(i + 1), at(j), at(j + 1));
        if (!x) continue;
        let moves = false;
        for (let v = i + 1; v <= j && !moves; v++) moves = !same(at(v), x);
        if (moves) found = { i, j, x };
      }
    }
    if (found) {
      for (let v = found.i + 1; v <= found.j; v++) out[mod(v)] = [found.x[0], found.x[1]];
    } else {
      // The Z: the run's points are laid evenly, in order, on the chord between the points either side.
      const p = at(a - 1);
      const q = at(b + 2);
      const count = b - a + 2;
      const moved: Vec[] = [];
      for (let v = 0; v < count; v++) {
        const u = (v + 1) / (count + 1);
        moved.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]);
      }
      moved.forEach((m, v) => { out[mod(a + v)] = m; });
    }
    k = firstBackwards();
  }
  return { loop: out, folded: firstBackwards() >= 0 };
}

/** The loop with consecutive coincident points merged (a collapsed swallowtail is one corner). */
function compact(loop: readonly Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of loop) {
    const q = out.at(-1);
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) out.push(p);
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-9) {
    out.pop();
  }
  return out;
}

/** True when two non-adjacent edges of the closed loop meet (cross or touch). A uniform grid over the
 * edges' boxes keeps it near linear in the vertex count. */
export function loopSelfCrosses(loop: readonly Vec[]): boolean {
  const pts = compact(loop);
  const m = pts.length;
  if (m < 4) return false;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, total = 0;
  for (let i = 0; i < m; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % m];
    minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]);
    total += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  const cell = Math.max(total / m, 1e-3) * 2;
  const cols = Math.max(1, Math.ceil((maxX - minX) / cell) + 1);
  const grid = new Map<number, number[]>();
  const cellsOf = (i: number): number[] => {
    const p = pts[i];
    const q = pts[(i + 1) % m];
    const x0 = Math.floor((Math.min(p[0], q[0]) - minX) / cell);
    const x1 = Math.floor((Math.max(p[0], q[0]) - minX) / cell);
    const y0 = Math.floor((Math.min(p[1], q[1]) - minY) / cell);
    const y1 = Math.floor((Math.max(p[1], q[1]) - minY) / cell);
    const keys: number[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push(y * cols + x);
    return keys;
  };
  for (let i = 0; i < m; i++) {
    for (const key of cellsOf(i)) {
      const list = grid.get(key);
      if (list) list.push(i);
      else grid.set(key, [i]);
    }
  }
  for (let i = 0; i < m; i++) {
    const seen = new Set<number>();
    for (const key of cellsOf(i)) {
      for (const j of grid.get(key) ?? []) {
        if (j <= i || seen.has(j)) continue;
        seen.add(j);
        if (j === i + 1 || (i === 0 && j === m - 1)) continue;
        if (segmentCrossing(pts[i], pts[(i + 1) % m], pts[j], pts[(j + 1) % m])) return true;
      }
    }
  }
  return false;
}

/** How far the deepest point of `loop` stands inside `derived` (0 when none is inside). */
export function deepestInside(derived: readonly Vec[], loop: readonly Vec[]): number {
  let worst = 0;
  for (const p of loop) {
    if (insideLoop(derived, p)) worst = Math.max(worst, distanceToLoop(derived, p));
  }
  return worst;
}
