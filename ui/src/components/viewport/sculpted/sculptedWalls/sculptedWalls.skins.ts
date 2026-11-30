/**
 * sculptedWalls.skins.ts -- the wall's two skins, column by column: each station's reach (`stationReach`, the
 * shoulder), each column's samples from the foot to its floor end (`sampleSkin`; the ends on the footer loop,
 * `sculptedWalls.footer.ts`), and the inner skin placed under the finished outer one (`holdUnderOuter`,
 * `innerCornerLines`). Both skins have one column per station, index for index.
 *
 * The plan path: an outer column's path in plan is the straight line from its own foot to its own floor end; the
 * profile gives only its height along that line. Every sample is taken onto the line (square to it, its height
 * kept). At a fan, whose columns share one foot, lines from one point to ends ordered along the footer line cannot
 * cross; a straight run's lines are parallel; what still crosses (a reflex fan's, a jog's) goes to the miter.
 *
 * The inner skin is built from the finished outer surface. Each inner column is first drawn in its OUTER column's
 * vertical plane, against that column as built (below), and laid on its own line in plan. Then, after the outer skin's
 * relax and miter, every inner sample but the foot is held at least the wall's thickness under the finished outer
 * surface, along that surface's normal read across its rows and its columns: a sample the drawing already put deeper
 * (the plate's underside along an extended edge, a round shrunk through the foot) stays. So the thickness holds in 3D,
 * whatever the plate does between neighbouring stations; a jog's two columns read the surface's normal on their own
 * run's side, never across the step. Each inner column then ends on its end as drawn, the footer's inner end on the
 * inner line (`sculptedWalls.footer.ts`), from where it first comes down to the end's height, its samples after the
 * underside spread again evenly to there; the end is never moved, so the inner floor ring is the inner line's places in
 * order and cannot step back on itself (where the outer skin meets the floor at a slant, the last piece leans out to
 * it by what the slant would have asked). At a convex corner's fan each run of a
 * row's neighbouring samples within one thickness of the foot in plan, and any run of a row still turning back round
 * the foot, becomes one point of the inner corner line; along every row, a run of held samples that steps back
 * against the row as drawn (a bend tighter than the thickness, where the held samples overtake each other) becomes one
 * point the same way. The inner skin is neither relaxed nor mitered on its own.
 *
 * The reach (the shoulder and the glide): a column's path leaves the plate's
 * edge along the plate top, turns through a ROUND of one radius R for the whole wall until it heads down at the GLIDE
 * angle G off plumb, then runs straight to the floor; its reach past the edge in plan is where that lands,
 * R (sin tilt + cos G) for the round plus the rest of the drop times tan G for the glide. A wall too short for the
 * round takes the largest round that fits its drop and no glide (`stationReach`). Raw: no cap. A station's reach
 * from its top adds a jog's extension where the edge was extended; the footer line places the end by it
 * (`sculptedWalls.footer.ts`), and the
 * profile is then built to that end (`sculptedWalls.profile.ts`).
 *
 * The column (`sculptedWalls.profile.ts`). The outer skin: the foot on the plate edge, out along the plate top to the
 * station's top where the plumb rule pushed it (`sculptedWalls.plumbTops.ts`), across a jog the extended edge's top
 * out to the edge (`extensionSamples`), then the round and the glide to the end, `curveRows` samples spaced by arc
 * length. The inner skin as drawn: the foot on the plate edge's bottom under its outer column, the plate's underside at
 * its own depth (the socket zone's) out in its outer column's direction to the end face's bottom, then the offset of
 * its outer column's profile in that plane (the concentric round, the parallel glide) to the footer line's inner end;
 * each point on its line. The end face is plumb: its bottom is the underside point straight below the edge along the
 * plate's direction
 * (`plumbUnder`), however far out along the underside that is (behind the socket's edge, `u <= 0`, when the tilt is
 * steep enough; nothing stops it, it is listed). A column never runs behind its foot on its line: an underside sample
 * there is skipped, and where the face bottom lands there (a fan's late, narrow-rim columns, whose lines all meet at
 * the shared foot) the inner column starts its profile at its foot. A jog's recessed column is built the same way on
 * its extended rim, the outer rim top on the straight line from the top to its edge. Every column of a skin keeps one
 * row count: a column with fewer rim samples gives the rest to its profile.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2, Vec3 } from 'manifold-3d';
import type { WallSoup } from './sculptedWalls.types';
import type { Feet } from './sculptedWalls.feet';
import { add, cross, dot, len3, nrm, scale, sub, type SocketFrames } from './sculptedWalls.geom';
import { pv } from './sculptedWalls.stitch';
import { plumbUnder } from './sculptedWalls.plumb';
import { innerProfile, outerProfile, samplePieces, type Profile } from './sculptedWalls.profile';
import { extensionSamples, type ColumnParams, type ProfileReport } from './sculptedWalls.columnParams';
import type { RimFrame } from './sculptedWalls.rim';

/** One station's reach past its edge (see the header): the round of `radiusMm` from a leave tilted up by
 * `sinTilt` (the sine; negative: down) to the glide at `glideRad` off plumb, then the glide to the floor `dropMm`
 * below the edge; a drop too short for the round takes the largest round that fits (`fittedMm`) and no glide. */
function shoulderReachMm(radiusMm: number, glideRad: number, dropMm: number, sinTilt: number): { reachMm: number; fittedMm: number } {
  const s = Math.max(-1, Math.min(1, sinTilt)), c = Math.sqrt(1 - s * s);
  const k = c - Math.sin(glideRad);
  const drop = Math.max(0, dropMm);
  const fitted = k > 1e-9 ? Math.min(radiusMm, drop / k) : radiusMm;
  const glide = Math.max(0, drop - fitted * k) * Math.tan(glideRad);
  return { reachMm: Math.max(0, fitted * (s + Math.cos(glideRad)) + glide), fittedMm: fitted };
}

/** Each station's reach (see the header): past its edge by the shoulder of `radiusMm` and the glide of `glideDeg`
 * over its drop to `outerZ` (`pastEdgeMm`), and from its top, the edge's extension added (`fromTopMm`), mm; and the
 * round's radius as fitted to the drop (`fittedMm`). */
export function stationReach(frames: RimFrame[], radiusMm: number, glideDeg: number, outerZ: number): { pastEdgeMm: number[]; fromTopMm: number[]; fittedMm: number[] } {
  const g = (glideDeg * Math.PI) / 180;
  const r = frames.map((f) => shoulderReachMm(radiusMm, g, f.edge[2] - outerZ, f.leave[2] / Math.hypot(...f.leave)));
  const pastEdgeMm = r.map((x) => x.reachMm);
  const fromTopMm = frames.map((f, j) => Math.max(0, (f.edge[0] - f.top[0]) * f.o[0] + (f.edge[1] - f.top[1]) * f.o[1]) + pastEdgeMm[j]);
  return { pastEdgeMm, fromTopMm, fittedMm: r.map((x) => x.fittedMm) };
}

/** An outer column, for its inner column: the outer column's plan frame (its foot and heading, the plane the profile
 * is built in), the round's centre in 3D and its radius as fitted, and its samples as built in that plane (`xz`: x
 * along the line from the foot, z up; row 0 the foot, index for index with the column), before the relax and the
 * miter. */
interface OuterColumn { foot: Vec3; h: Vec3; c: Vec3; r: number; xz: Vec2[] }

/** The finished outer skin the inner skin is built under: its columns (vertex ids, after the relax and the miter) and
 * each column as built (`OuterColumn`). */
interface OuterSkin { S: number[][]; columns: OuterColumn[] }

/** The report's curve part before any column is sampled. */
function profileReportStart(): ProfileReport {
  return { roundMm: [Infinity, -Infinity], faceBottomMm: [Infinity, -Infinity], faceBottomLeast: null, pulledBack: [], behindFoot: [] };
}

/** The finished outer skin's inward unit normal at every sample (`P`, by column then row), read across the rows and the
 * columns: the cross of the row's direction (from the same row in the column before to the one after, round the loop)
 * and the column's (from the nearest sample apart above to the nearest below). The loop runs counter-clockwise and a
 * column runs down from its foot, so the cross points into the wall. The row's direction is read at the sample's own
 * neighbours only: where one of them stands on the sample (a fan's shared foot) the direction runs from the sample to
 * the other; where both do, the column's own square in plan (`heads`) is that direction. A neighbour further round
 * the loop lies past the fan, along the column's own heading at a fan's end, and would turn the normal out of the wall.
 * A jog's two columns read the row on their own run's side only (`steps`, the pieces from a jog's first column, as the
 * miter takes them): the neighbour across the step stands the step's height above or below, and read across it the
 * normal would tilt down the step face, so the hold would push the column's top samples under the plate and back past
 * each other along the column, the deeper the thicker the wall. */
function inwardNormals(P: Vec3[][], heads: Vec3[], steps: ReadonlySet<number>): Vec3[][] {
  const D = P.length;
  return P.map((col, j) => col.map((p, k) => {
    const apart = (q: Vec3): boolean => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > 1e-6;
    const along = (step: (s: number) => Vec3 | undefined): Vec3 => {
      for (let s = 1; ; s++) {
        const q = step(s);
        if (q === undefined) return p;
        if (apart(q)) return q;
      }
    };
    const before = steps.has((j - 1 + D) % D) ? p : P[(j - 1 + D) % D][k], after = steps.has(j) ? p : P[(j + 1) % D][k];
    const up = along((s) => col[k - s]);
    const down = along((s) => col[k + s]);
    const tc = sub(down, up);
    const across = apart(before) || apart(after) ? sub(apart(after) ? after : p, apart(before) ? before : p) : ([-heads[j][1], heads[j][0], 0] as Vec3);
    const n = cross(across, tc);
    return len3(n) > 1e-12 ? nrm(n) : nrm(cross([-heads[j][1], heads[j][0], 0], tc));
  }));
}

/** The inner skin's place for a sample drawn against outer column `j` (`q`, in 3D): its nearest point on the column as
 * built, in the column's plane, gives the row (between two, by the fraction along); the sample is held at least the
 * wall's thickness `thicknessMm` under the finished outer surface there, along that surface's inward normal (`n`, also
 * returned, with the sample's depth under the surface as drawn, `depthMm`, negative outside it): a sample deeper
 * already stays where it is drawn. The thickness so holds in 3D, whatever the plate does between neighbouring
 * stations. */
function underOuter(W: WallSoup, outer: OuterSkin, thicknessMm: number, steps: ReadonlySet<number>): (j: number, q: Vec3) => { q: Vec3; n: Vec3; depthMm: number } {
  const P = outer.S.map((c) => c.map((v) => pv(W, v)));
  const N = inwardNormals(P, outer.columns.map((c) => c.h), steps);
  return (j, q) => {
    const { foot, h, xz } = outer.columns[j];
    const x = (q[0] - foot[0]) * h[0] + (q[1] - foot[1]) * h[1];
    let at = 0, f = 0, best = Infinity;
    for (let i = 0; i + 1 < xz.length; i++) {
      const a = xz[i], ex = xz[i + 1][0] - a[0], ez = xz[i + 1][1] - a[1], l2 = ex * ex + ez * ez;
      const u = l2 > 1e-18 ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (q[2] - a[1]) * ez) / l2)) : 0;
      const d = Math.hypot(a[0] + ex * u - x, a[1] + ez * u - q[2]);
      if (d < best) { at = i; f = u; best = d; }
    }
    const on = add(scale(P[j][at], 1 - f), P[j][at + 1], f);
    const n = nrm(add(scale(N[j][at], 1 - f), N[j][at + 1], f));
    const depthMm = dot(sub(q, on), n);
    const short = thicknessMm - depthMm;
    return { q: short > 0 ? add(q, n, short) : q, n, depthMm };
  };
}

/** An inner column as placed (`pts`, its foot first, then an extended edge's underside, `keep` samples, then the rest) ended
 * on its end as drawn (`end`, on the footer's inner line), from where it first comes down to the end's height: cut
 * there, or, where it never comes so far down, run on along its last piece to it (straight down where that piece does
 * not descend), and that last point taken to the end, which nothing moves. The underside is kept as it is; the samples
 * after it are spread again evenly along the column to the end, as many as there were. Returns the column without its
 * foot. */
function toEndHeight(pts: Vec3[], keep: number, end: Vec3): Vec3[] {
  const z = end[2];
  const at = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, sub(b, a), t);
  let line: Vec3[] | null = null;
  for (let i = keep; i + 1 < pts.length && !line; i++) {
    const a = pts[i], b = pts[i + 1];
    if (b[2] <= z) line = [...pts.slice(0, i + 1), at(a, b, a[2] > b[2] ? Math.max(0, (a[2] - z) / (a[2] - b[2])) : 0)];
  }
  if (!line) {
    const a = pts[pts.length - 2], b = pts[pts.length - 1];
    line = b[2] < a[2] ? [...pts.slice(0, -1), at(a, b, (a[2] - z) / (a[2] - b[2]))] : [...pts, [b[0], b[1], z]];
  }
  line[line.length - 1] = end;
  const run = line.slice(keep);
  const n = pts.length - 1 - keep;
  const cum = [0];
  for (let i = 1; i < run.length; i++) cum.push(cum[i - 1] + len3(sub(run[i], run[i - 1])));
  const total = cum[cum.length - 1];
  const spread: Vec3[] = [];
  for (let k = 1, i = 0; k <= n; k++) {
    if (k === n) { spread.push(run[run.length - 1]); break; }
    const s = (total * k) / n;
    while (i + 2 < run.length && cum[i + 1] < s) i++;
    const l = cum[i + 1] - cum[i];
    spread.push(at(run[i], run[i + 1], l > 1e-12 ? (s - cum[i]) / l : 0));
  }
  return [...pts.slice(1, keep + 1), ...spread];
}

/** The inner skin (`S`, its columns as vertex ids, `rimRows` of each an extended edge's underside after the foot) placed under
 * the finished outer skin `outer`: every sample but the foot held at least the wall's thickness under it
 * (`underOuter`, a jog's columns read on their runs' side, `steps`), each column then ended on its end
 * (`toEndHeight`). Moves the soup's vertices in place. Returns the skin as drawn (`drawn`: each column's samples, the
 * foot first), the order its rows run in, and for every sample the finished outer surface's inward normal where it was
 * held (`facing`, the foot's read where it stands), the way the inner skin must face to stand under the outer, and each
 * foot's depth under the outer surface (`footDepthMm`: the plate's bottom edge, which nothing moves; negative where it
 * stands outside the outer skin, so the inner skin starts outside the wall). */
export function holdUnderOuter(W: WallSoup, S: number[][], rimRows: number[], outer: OuterSkin, thicknessMm: number, steps: ReadonlySet<number>): { drawn: Vec3[][]; facing: Vec3[][]; footDepthMm: number[] } {
  const place = underOuter(W, outer, thicknessMm, steps);
  const facing: Vec3[][] = [];
  const footDepthMm: number[] = [];
  const drawn = S.map((col, j) => {
    const pts = col.map((v) => pv(W, v));
    const placed = pts.map((q) => place(j, q));
    facing.push(placed.map((x) => x.n));
    footDepthMm.push(placed[0].depthMm);
    const held = toEndHeight([pts[0], ...placed.slice(1).map((x) => x.q)], rimRows[j], pts[pts.length - 1]);
    held.forEach((q, i) => { const v = col[i + 1]; W.V[3 * v] = q[0]; W.V[3 * v + 1] = q[1]; W.V[3 * v + 2] = q[2]; });
    return pts;
  });
  return { drawn, facing, footDepthMm };
}

/** An inner cell turned against the outer skin (`innerFolds`). */
export interface InnerFold { j: number; k: number; at: Vec3; cos: number }

/** The inner skin's cells, as finished (after `innerCornerLines`), that face against the outer skin: column `j` to the
 * next, row `k` to the next, whose facing (the cross of its row's direction and its column's, down from the foot, as
 * the outer skin's normal is read) runs against the outer surface's inward normal where its four samples were held
 * (`facing`, `holdUnderOuter`'s). A sound wall's two skins face the same way, sample for sample; a cell turned against
 * it is the inner skin come back through the outer skin, or folded through itself: the wall there is no solid. A cell
 * met to a line or a point has no facing and is passed. One cross product a cell: the build's own figures, read once.
 * Each such cell's first column and row, its middle (`at`) and how far it is turned (`cos`, -1 turned right round). */
export function innerFolds(W: WallSoup, S: number[][], facing: Vec3[][]): InnerFold[] {
  const D = S.length;
  const out: InnerFold[] = [];
  for (let j = 0; j < D; j++) {
    const a = S[j], b = S[(j + 1) % D], fa = facing[j], fb = facing[(j + 1) % D];
    const rows = Math.min(a.length, b.length);
    for (let k = 0; k + 1 < rows; k++) {
      const a0 = pv(W, a[k]), a1 = pv(W, a[k + 1]), b0 = pv(W, b[k]), b1 = pv(W, b[k + 1]);
      const across = sub(add(b0, b1), add(a0, a1)), down = sub(add(a1, b1), add(a0, b0));
      const f = cross(across, down);
      const ref = add(add(fa[k], fa[k + 1]), add(fb[k], fb[k + 1]));
      if (len3(f) < 1e-9 || len3(ref) < 1e-12) continue;
      const cos = dot(f, ref) / (len3(f) * len3(ref));
      if (cos < 0) out.push({ j, k, at: scale(add(add(a0, a1), add(b0, b1)), 0.25), cos });
    }
  }
  return out;
}

/** The inner skin's corner lines, after `holdUnderOuter`: at a convex corner's fan (neighbouring columns on one foot,
 * `footIdx`, no station of it `reflex`) each run of a row's neighbouring samples within the wall's thickness of the
 * foot in plan becomes one point, their mean: the thickness leaves no room there for the row to turn round the foot.
 * Where the samples held under a fan whose rim widens or narrows across it still run back round the foot in a row,
 * that run becomes one point the same way, until the row goes round in order. Then, along every row of the whole
 * skin, a run whose held samples step back against the row as drawn (`drawn`, `holdUnderOuter`'s, each step in plan)
 * becomes one point the same way: held along normals that converge across a bend tighter than the thickness, the
 * samples overtake each other and the row folds onto itself; the point stands where the fold's sheets would meet. Moves
 * the soup's vertices in place; the foot and the end are never moved. */
export function innerCornerLines(W: WallSoup, S: number[][], drawn: Vec3[][], footIdx: number[], reflex: boolean[], thicknessMm: number): void {
  const D = S.length;
  const meet = (vs: number[]): void => {
    const mean = scale(vs.reduce((s, v) => add(s, pv(W, v)), [0, 0, 0] as Vec3), 1 / vs.length);
    for (const v of vs) { W.V[3 * v] = mean[0]; W.V[3 * v + 1] = mean[1]; W.V[3 * v + 2] = mean[2]; }
  };
  const fanFrom = (j: number): boolean => footIdx[(j + 1) % D] === footIdx[j] && !reflex[j] && !reflex[(j + 1) % D];
  for (let j0 = 0; j0 < D; j0++) {
    // A fan's first column: on its next's foot, and not on its previous's.
    if (!fanFrom(j0) || fanFrom((j0 - 1 + D) % D)) continue;
    const fan = [j0];
    while (fan.length < D && fanFrom(fan[fan.length - 1])) fan.push((fan[fan.length - 1] + 1) % D);
    const foot = pv(W, S[j0][0]);
    const rows = Math.min(...fan.map((j) => S[j].length)) - 1;
    // The fan's turn in plan, from its first column's end: a row's samples go round the foot in this sense.
    const first = pv(W, S[j0][S[j0].length - 1]);
    const d0 = [first[0] - foot[0], first[1] - foot[1]];
    const angle = (v: number): number => {
      const x = W.V[3 * v] - foot[0], y = W.V[3 * v + 1] - foot[1];
      return Math.atan2(d0[0] * y - d0[1] * x, d0[0] * x + d0[1] * y);
    };
    for (let k = 1; k < rows; k++) {
      const row = fan.map((j) => S[j][k]);
      // Each run of neighbouring samples within the thickness of the foot meets on its own: a far sample between two
      // near ones stands out from the foot, and one mean of both sides would stand across it.
      const near = row.map((v) => Math.hypot(W.V[3 * v] - foot[0], W.V[3 * v + 1] - foot[1]) < thicknessMm);
      for (let i = 0; i < row.length; i++) {
        if (!near[i]) continue;
        let e = i;
        while (e + 1 < row.length && near[e + 1]) e++;
        if (e > i) meet(row.slice(i, e + 1));
        i = e;
      }
      // A run of the row that turns back round the foot meets too, with the samples either side of it, until the row
      // goes round in order.
      for (let guard = 0; guard < row.length; guard++) {
        const back = row.findIndex((v, i) => i + 1 < row.length && angle(row[i + 1]) < angle(v) - 1e-9);
        if (back < 0) break;
        let e = back + 1;
        while (e + 1 < row.length && angle(row[e + 1]) < angle(row[e]) - 1e-9) e++;
        meet(row.slice(back, e + 1));
      }
    }
  }
  // Every row round the loop: the step from column j to the next, held against the same step as drawn, in plan. A run
  // of steps back meets, with the samples already met at either end of it, until the row runs on in order.
  const rows = Math.min(...S.map((c) => c.length)) - 1;
  for (let k = 1; k < rows; k++) {
    const v = (j: number): number => S[(j + D) % D][k];
    const back = (j: number): boolean => {
      const a = v(j), b = v(j + 1), p = drawn[(j + D) % D][k], q = drawn[(j + 1) % D][k];
      return (W.V[3 * b] - W.V[3 * a]) * (q[0] - p[0]) + (W.V[3 * b + 1] - W.V[3 * a + 1]) * (q[1] - p[1]) < 0;
    };
    const same = (j: number): boolean => len3(sub(pv(W, v(j)), pv(W, v(j + 1)))) < 1e-9;
    for (let guard = 0; guard < D; guard++) {
      let b = -1;
      for (let j = 0; j < D && b < 0; j++) if (back(j)) b = j;
      if (b < 0) break;
      let e = b + 1, n = 2;
      while (n < D && (back(e) || same(e))) { e++; n++; }
      while (n < D && (back(b - 1) || same(b - 1))) { b--; n++; }
      const run: number[] = [];
      for (let j = b; j <= e; j++) run.push(v(j));
      meet(run);
    }
  }
}

/**
 * A skin's columns (see the header), appended to the soup: column j from its foot (`feet`) by the frame at its
 * station (`frames[j]`, the outer skin's) to its end (`ends[j]`), on the line between them in plan. `outer` null builds the
 * outer skin; the inner skin is drawn against the outer columns as built (`outer`, the outer call's `columns`), and is
 * then placed under the finished outer skin (`holdUnderOuter`). Returns the columns as vertex ids (row 0 the foot),
 * each column's plan heading (`heads`, unit, z 0: the miter's tangent round a fan), each column as built (`columns`,
 * the outer skin's), how many of each column's rows after the foot are an extended edge's underside (`rimRows`, the
 * inner skin's), the drop range, and the profiles' report.
 */
export function sampleSkin(
  W: WallSoup,
  feet: Feet,
  frames: RimFrame[],
  ends: Vec3[],
  p: ColumnParams,
  F: SocketFrames,
  outer: OuterColumn[] | null,
): { S: number[][]; heads: Vec3[]; columns: OuterColumn[]; rimRows: number[]; drop: [number, number]; profile: ProfileReport } {
  const { newRim, footIdx } = feet;
  const report = profileReportStart();
  const rows = p.curveRows;
  const pushV = (q: Vec3): number => { W.V.push(q[0], q[1], q[2]); return W.V.length / 3 - 1; };
  const key = (q: Vec3): string => F.sockets[F.nearestSocket(q)].keyId;
  const rims = frames.map((f) => extensionSamples(f.ext));
  // The outer skin's rows: the profile's, plus the slots an extended edge's top would take, spaced evenly over both.
  const topSlots = Math.max(0, ...rims.map((r) => r.top.length));
  const underSlots = Math.max(0, ...rims.map((r) => r.under.length));
  const S: number[][] = [];
  const heads: Vec3[] = [];
  const columns: OuterColumn[] = [];
  const rimRows: number[] = [];
  let dropMin = Infinity, dropMax = -Infinity;
  for (let j = 0; j < frames.length; j++) {
    const { n, dTop, leave, edge } = frames[j];
    const end = ends[j];
    const rim = rims[j];
    const foot = newRim[footIdx[j]];
    const footAt: Vec3 = [W.V[3 * foot], W.V[3 * foot + 1], W.V[3 * foot + 2]];
    // The column's plan path: the line from its own foot to its own end, heading `h`; a sample is taken onto it, its
    // height kept. The profile is drawn in the OUTER column's plane (`frame`: the outer foot and heading); an inner
    // sample is placed on the inner line by its distance along that plane from the inner foot's own place in it, and
    // later held under the finished outer skin (`holdUnderOuter`). At a fan every outer column leaves its one foot in
    // its own direction and no sample sits behind the foot, so nothing crosses.
    const lx = end[0] - footAt[0], ly = end[1] - footAt[1], ll = Math.hypot(lx, ly);
    const h: Vec3 = ll > 1e-9 ? [lx / ll, ly / ll, 0] : frames[j].o;
    const frame = outer ? outer[j] : { foot: footAt, h };
    const onLine = (q: Vec3): Vec3 => {
      const t = (q[0] - footAt[0]) * h[0] + (q[1] - footAt[1]) * h[1];
      return [footAt[0] + h[0] * t, footAt[1] + h[1] * t, q[2]];
    };
    const to2 = (q: Vec3): Vec2 => [(q[0] - frame.foot[0]) * frame.h[0] + (q[1] - frame.foot[1]) * frame.h[1], q[2]];
    // The inner skin's underside along an extended edge, on its line as the plate's bottom runs on.
    const rimPts: Vec3[] = [];
    let start = onLine(edge);
    let tail: number;
    if (!outer) {
      // An extended edge's top is the profile's first piece, the straight line from the top to the edge (`dTop`, unless
      // a leaning jog moved the edge), sampled with the rest so a fan's columns keep their rows abreast.
      tail = rows + topSlots;
    } else {
      // The underside hangs from the foot lifted by the socket zone, along the plate's own direction (the outer's), at
      // the plate's own depth: the socket zone's.
      const top = add(footAt, n, p.zoneMm);
      const under = (u: number): { q: Vec3; depth: number } => ({ q: sub(add(top, dTop, u), scale(n, p.zoneMm)), depth: p.zoneMm });
      // The tilt's slope along the plate: its rise over the up's vertical part.
      const uB = plumbUnder(dot(sub(edge, top), dTop), dTop[2] / n[2], () => p.zoneMm);
      const b = under(uB);
      if (uB < report.faceBottomMm[0]) report.faceBottomLeast = { keyId: key(edge), at: edge };
      report.faceBottomMm = [Math.min(report.faceBottomMm[0], uB), Math.max(report.faceBottomMm[1], uB)];
      if (uB <= 0) report.pulledBack.push({ j, keyId: key(edge), uMm: uB, at: edge });
      // Never behind the foot on the line: an underside sample there is skipped, and a face bottom there starts the
      // curve at the foot instead, its row given to the curve.
      const ahead = (q: Vec3): boolean => (q[0] - footAt[0]) * h[0] + (q[1] - footAt[1]) * h[1] > 0;
      const path: { q: Vec3; depth: number }[] = [];
      for (const u of rim.under) {
        if (!(u < uB - 0.05)) continue;
        const d = under(u);
        if (ahead(d.q)) path.push({ ...d, q: onLine(d.q) });
      }
      // An edge that is the top itself has no end face: the inner skin leaves the plate's bottom vertex itself (the
      // face bottom would be the top's own plan point at a depth that differs by the tilt, a spread of starts round a
      // fan's one foot).
      const rimless = !(frames[j].ext > 1e-6);
      if (!rimless && ahead(b.q)) path.push({ ...b, q: onLine(b.q) }); else if (!rimless) report.behindFoot.push({ j, keyId: key(edge), at: footAt });
      // The underside ends where it meets the inner round (the offset of the outer column as built): past that point
      // it would run on inside the cavity as a fin. The inner profile starts there; an extension no deeper than the
      // wall never reaches the round and the profile starts at the end face's bottom.
      const ro = outer[j];
      const rr = Math.max(0, ro.r - p.thicknessMm);
      const cx = (ro.c[0] - frame.foot[0]) * h[0] + (ro.c[1] - frame.foot[1]) * h[1], cz = ro.c[2];
      const inRound = (q: Vec3): boolean => rr > 1e-9 && Math.hypot((q[0] - frame.foot[0]) * h[0] + (q[1] - frame.foot[1]) * h[1] - cx, q[2] - cz) < rr - 1e-9;
      // The samples drawn: the underside up to the round, then the start (the crossing, or the path's last point);
      // a path that never leaves the foot (behind it, or the foot already in the round) starts the profile at the foot.
      let prev: Vec3 = footAt;
      start = footAt;
      for (const d of path) {
        if (inRound(d.q)) {
          // The segment from `prev` into the round: its crossing with the circle, by bisection on the segment.
          let lo = 0, hi = 1;
          for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2; if (inRound(add(prev, sub(d.q, prev), m))) hi = m; else lo = m; }
          start = add(prev, sub(d.q, prev), lo);
          if (lo > 1e-6) rimPts.push(start); else start = prev;
          break;
        }
        rimPts.push(d.q);
        prev = d.q;
        start = d.q;
      }
      tail = rows + underSlots - rimPts.length;
    }
    // The profile in the outer column's vertical plane: x along its line from its foot, z up. The outer round leaves
    // along the line with the leave's tilt; the inner is its offset in the same plane, the end kept as placed.
    if (!outer) {
      const lp = Math.hypot(leave[0], leave[1]), ll2 = Math.hypot(lp, leave[2]);
      const o = outerProfile(to2(start), [lp / ll2, leave[2] / ll2], to2(end), p.shoulderRadiusMm);
      // The lead: from the foot to the station's top (apart where the plumb rule pushed the top), then an extended
      // edge's top to its edge, each a straight piece along the plate top.
      const fp = to2(footAt), tp = to2(onLine(frames[j].top)), ed = to2(start);
      const leads = ([[fp, tp], [tp, ed]] as const).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9);
      const prof: Profile = {
        pieces: [...leads.map(([a, b]) => ({ kind: 'line' as const, a, b })), ...o.profile.pieces],
        lengthMm: o.profile.lengthMm + leads.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0),
      };
      report.roundMm = [Math.min(report.roundMm[0], o.r), Math.max(report.roundMm[1], o.r)];
      const samples = samplePieces(prof, tail);
      const to3 = (q: Vec2): Vec3 => [footAt[0] + h[0] * q[0], footAt[1] + h[1] * q[0], q[1]];
      columns.push({ foot: footAt, h, c: to3(o.c), r: o.r, xz: [to2(footAt), ...samples] });
      S.push([foot, ...samples.map((q, i) => pushV(i === samples.length - 1 ? end : to3(q)))]);
    } else {
      const ro = outer[j];
      const prof = innerProfile(to2(start), to2(ro.c), Math.max(0, ro.r - p.thicknessMm), to2(end));
      // The profile's samples on the inner line, by their distance along the outer column's plane from the inner foot's
      // own place in it, the end as placed.
      const xFoot = to2(footAt)[0];
      const to3 = (q: Vec2): Vec3 => [footAt[0] + h[0] * (q[0] - xFoot), footAt[1] + h[1] * (q[0] - xFoot), q[1]];
      const samples = samplePieces(prof, tail);
      S.push([foot, ...rimPts.map(pushV), ...samples.map((q, i) => pushV(i === samples.length - 1 ? end : to3(q)))]);
      rimRows.push(rimPts.length);
    }
    const drop = start[2] - end[2];
    dropMin = Math.min(dropMin, drop);
    dropMax = Math.max(dropMax, drop);
    heads.push(h);
  }
  return { S, heads, columns, rimRows, drop: [dropMin, dropMax], profile: report };
}
