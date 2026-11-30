/**
 * sculptedWalls.miter.ts -- the miter (no height test), the outer skin's last stage before the stitch, in plan only:
 * whatever of the relaxed outer skin still runs back or crosses is cut back (`miterSkin`), every row from the rim's top
 * row down to and including the floor row (the inner skin is built under the mitered outer one,
 * `sculptedWalls.skins.ts`), one rule for every place whatever its angle or height jump. A row of a skin is its columns' samples at one
 * index, a closed line round the wall; a ribbon's piece of it runs between two neighbouring columns. Where a piece runs
 * against its ribbon's own direction along the plate (the plate segment under it; round a fan, the fan's tangent) the
 * ribbon has turned over: the run of turned pieces goes, every column on it moved to where the pieces either side
 * meet (their lines' crossing in plan, the two heights there averaged); a side whose own piece the crossing lies
 * behind is swallowed too and the run grows, so a short edge into a reflex corner goes whole. A jog's step is no
 * corner: its two columns carry the runs' direction and the piece between them takes the runs'
 * direction too, never the step's, so the facet between a high column and a low one, whose rows sit at different
 * distances out, never reads as turned. Two pieces that cross in plan with no turned piece between are cut back to
 * their crossing the same way. A fan's columns never cross (lines from one foot, ordered by angle), and a reflex fan's ends spread along the footer line's inside round (`sculptedWalls.footer.ts`), so the miter
 * is what is left over, not a corner's construction. No fill, no round of the skin: the ribbons end on the miter line
 * and the columns away from it are not touched. A piece that passes over another in plan at a different height is cut
 * as a crossing; no guard: a build that shows one names it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2, Vec3 } from 'manifold-3d';
import type { WallSoup } from './sculptedWalls.types';
import { pv } from './sculptedWalls.stitch';

/** What the miter did on one skin: the column samples it moved, the largest move in plan (mm) and where from. */
export interface MiterReport { moved: number; maxMoveMm: number; maxAt: Vec3 | null }

/** Each ribbon's direction along the plate (plan, from column j to column j + 1): the plate segment under it, from
 * column j's foot to the next's (`feet`); round a fan (the two feet one point) the tangent square to the two columns'
 * plan paths (`heads`), and across a jog's step (`steps`, the pieces from a jog's first column) the
 * tangent square to the two stations' outward directions (`out`), the runs'; counter-clockwise loop: the outward side
 * is the right of the way along. */
export function ribbonDirections(feet: Vec3[], out: Vec3[], heads: Vec3[], steps: ReadonlySet<number>): Vec2[] {
  const D = feet.length;
  return feet.map((a, j) => {
    const b = feet[(j + 1) % D];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const step = steps.has(j);
    if (!step && Math.hypot(dx, dy) > 1e-6) return [dx, dy];
    const o = step ? out[j] : heads[j], on = step ? out[(j + 1) % D] : heads[(j + 1) % D];
    return [-(o[1] + on[1]), o[0] + on[0]];
  });
}

/** The skin's columns (`S`, vertex ids, row 0 the foot) mitered row by row (see the header), the foot never; `dir`
 * each ribbon's direction along the plate (`ribbonDirections`). Moves the soup's vertices in place. */
export function miterSkin(W: WallSoup, S: number[][], dir: Vec2[]): MiterReport {
  const D = S.length;
  const report: MiterReport = { moved: 0, maxMoveMm: 0, maxAt: null };
  if (D < 4) return report;
  const R = Math.min(...S.map((c) => c.length));
  for (let r = 1; r < R; r++) {
    const was = S.map((c) => pv(W, c[r]));
    const q = cutRow(was, dir);
    q?.forEach((p, j) => {
      const o = was[j];
      if (p === o) return;
      const v = S[j][r];
      W.V[3 * v] = p[0]; W.V[3 * v + 1] = p[1]; W.V[3 * v + 2] = p[2];
      const d = Math.hypot(p[0] - o[0], p[1] - o[1]);
      report.moved++;
      if (d > report.maxMoveMm) { report.maxMoveMm = d; report.maxAt = o; }
    });
  }
  return report;
}

/** A row (`row`, closed round the loop; `dir[j]` the ribbon direction of its piece from column j to j + 1) cut where
 * its ribbons turn over or cross, as often as it takes: the new row, or `null` when nothing moved. */
function cutRow(row: Vec3[], dir: Vec2[]): Vec3[] | null {
  const q = row.slice();
  const D = q.length;
  const turned = (j: number): boolean => {
    const a = q[j], b = q[(j + 1) % D];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return Math.hypot(dx, dy) > 1e-9 && dx * dir[j][0] + dy * dir[j][1] < 0;
  };
  let moved = false;
  for (let guard = 0; guard < D; guard++) {
    const c = turnedRun(q, turned) ?? nearestCrossing(q);
    if (!c) break;
    for (let j = c.s; ; j = (j + 1) % D) { q[j] = c.X; if (j === (c.e + 1) % D) break; }
    moved = true;
  }
  return moved ? q : null;
}

/** Where the plan lines of the pieces `a0 a1` and `b0 b1` cross: the parameters along each, or `null` when parallel. */
function lineCross(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): { tA: number; tB: number } | null {
  const ax = a1[0] - a0[0], ay = a1[1] - a0[1], bx = b1[0] - b0[0], by = b1[1] - b0[1];
  const den = ax * by - ay * bx;
  if (Math.abs(den) < 1e-12) return null;
  const wx = b0[0] - a0[0], wy = b0[1] - a0[1];
  return { tA: (wx * by - wy * bx) / den, tB: (wx * ay - wy * ax) / den };
}

/** The meeting point of two pieces at their parameters: the plan point on the first, the two heights there averaged. */
const meet = (a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3, tA: number, tB: number): Vec3 =>
  [a0[0] + (a1[0] - a0[0]) * tA, a0[1] + (a1[1] - a0[1]) * tA, (a0[2] + (a1[2] - a0[2]) * tA + b0[2] + (b1[2] - b0[2]) * tB) / 2];

/** A run of turned pieces of the row `q` (pieces s to e, columns s to e + 1) and where the pieces either side meet: A
 * before (ending at column s) and B after (starting at column e + 1), where their lines cross; A goes too when the
 * crossing is behind its start, B when it is past its end. Lines near parallel cross far off: a crossing further from
 * the run than the run is long is no meeting, and the run's two ends meet halfway. `null`: no piece turned. */
function turnedRun(q: Vec3[], turned: (j: number) => boolean): { s: number; e: number; X: Vec3 } | null {
  const D = q.length;
  const w = (j: number): number => ((j % D) + D) % D;
  let s = -1;
  for (let j = 0; j < D; j++) if (turned(j)) { s = j; break; }
  if (s < 0) return null;
  let e = s;
  while (turned(w(s - 1)) && w(s - 1) !== e) s = w(s - 1);
  while (turned(w(e + 1)) && w(e + 1) !== s) e = w(e + 1);
  for (let n = w(e - s) + 1; n < D - 2; n++) {
    const a0 = q[w(s - 1)], a1 = q[s], b0 = q[w(e + 1)], b1 = q[w(e + 2)];
    const mid: Vec3 = [(a1[0] + b0[0]) / 2, (a1[1] + b0[1]) / 2, (a1[2] + b0[2]) / 2];
    let len = Math.hypot(a1[0] - b0[0], a1[1] - b0[1]);
    for (let j = s; j !== w(e + 1); j = w(j + 1)) len += Math.hypot(q[w(j + 1)][0] - q[j][0], q[w(j + 1)][1] - q[j][1]);
    const c = lineCross(a0, a1, b0, b1);
    if (!c) return { s, e, X: mid };
    const X = meet(a0, a1, b0, b1, c.tA, c.tB);
    if (Math.hypot(X[0] - mid[0], X[1] - mid[1]) > len) return { s, e, X: mid };
    if (c.tA < 0) { s = w(s - 1); continue; }
    if (c.tB > 1) { e = w(e + 1); continue; }
    return { s, e, X };
  }
  return null;
}

/** The row's two pieces that cross in plan with the fewest columns between them (the shorter way round), those
 * columns' run (pieces s to e: the columns between the crossing pieces' outer ends) and the crossing. */
function nearestCrossing(q: Vec3[]): { s: number; e: number; X: Vec3 } | null {
  const D = q.length;
  let best: { s: number; e: number; X: Vec3; gap: number } | null = null;
  for (let i = 0; i < D; i++) {
    const a0 = q[i], a1 = q[(i + 1) % D];
    if (a0[0] === a1[0] && a0[1] === a1[1]) continue;
    for (let g = 2; 2 * g <= D && (!best || g < best.gap); g++) {
      const k = (i + g) % D;
      const b0 = q[k], b1 = q[(k + 1) % D];
      if (b0[0] === b1[0] && b0[1] === b1[1]) continue;
      const c = lineCross(a0, a1, b0, b1);
      if (!c || !(c.tA > 1e-9 && c.tA < 1 - 1e-9 && c.tB > 1e-9 && c.tB < 1 - 1e-9)) continue;
      best = { s: (i + 1) % D, e: (k - 1 + D) % D, X: meet(a0, a1, b0, b1, c.tA, c.tB), gap: g };
    }
  }
  return best;
}
