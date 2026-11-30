/**
 * sculptedPlate.joinLean.step.ts -- the join lean's measure and search steps (`sculptedPlate.joinLean/`): a web
 * hull's thickness (`hullWebMm`), the step of the search that finds a join's pushes together (`stepOf`, a small linear
 * programme solved by `simplexMax`), and the sampled bisection the trim and the foot bound read (`firstBad`). Pure.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import { SOCKET_WEB_MIN_MM } from '../../shell/socketSolid/socketSolid.webMin';

/** What a mm of push costs the search's step against a mm of web: small, so it only chooses between steps that thicken
 * the web alike. */
const PUSH_COST = 1e-3;

/** The most pivots the step's programme takes. */
const SIMPLEX_PIVOTS_MAX = 500;

/** What the search aims every hull at: the web minimum and a float's margin, so the trim's bisection leaves each hull
 * at the minimum or over it, never a hair under. */
export const SEARCH_AIM_MM = SOCKET_WEB_MIN_MM + 1e-4;

/**
 * max `c . x` subject to `A x <= b` and `x >= 0`, with every `b` at 0 or more (so no push is a solution): the dense
 * tableau simplex, the first improving column entering (Bland's rule, which never cycles). Null where the objective
 * has no bound.
 */
function simplexMax(A: number[][], b: number[], c: number[]): number[] | null {
  const m = A.length, n = c.length, w = n + m;
  const T = A.map((row, i) => [...row, ...Array.from({ length: m }, (_, j) => (i === j ? 1 : 0)), b[i]]);
  const z = [...c.map((x) => -x), ...Array.from({ length: m + 1 }, () => 0)];
  const basis = Array.from({ length: m }, (_, i) => n + i);
  for (let it = 0; it < SIMPLEX_PIVOTS_MAX; it++) {
    const e = z.slice(0, w).findIndex((x) => x < -1e-12);
    if (e < 0) break;
    let r = -1;
    for (let i = 0; i < m; i++) {
      if (!(T[i][e] > 1e-12)) continue;
      const q = T[i][w] / T[i][e], qr = r < 0 ? Infinity : T[r][w] / T[r][e];
      if (q < qr - 1e-12 || (q <= qr + 1e-12 && basis[i] < basis[r])) r = i;
    }
    if (r < 0) return null;
    const pr = T[r][e];
    for (let j = 0; j <= w; j++) T[r][j] /= pr;
    for (const row of [...T.filter((_, i) => i !== r), z]) {
      const f = row[e];
      if (f !== 0) for (let j = 0; j <= w; j++) row[j] -= f * T[r][j];
    }
    basis[r] = e;
  }
  const x = Array.from({ length: n }, () => 0);
  basis.forEach((v, i) => { if (v < n) x[v] = T[i][w]; });
  return x;
}

/**
 * The search's step (`judgeJoins`'s `searchJoin`): each hull's web read as the line `w[h] + G[h] . d` in the pushes'
 * steps `d`, each step within [`lo`, `hi`], the step that raises the least of those lines the most, up to
 * `SEARCH_AIM_MM`, at a cost of `PUSH_COST` a mm of push, so of two steps that raise it alike the one pushing less is
 * taken. No step where the programme finds none.
 */
export function stepOf(w: number[], G: number[][], lo: number[], hi: number[]): number[] {
  // the variables: s (the least line, shifted up by M so it is never negative) and y = d - lo, each in [0, hi - lo]
  const n = lo.length;
  const lift = G.map((g, h) => w[h] + g.reduce((s, x, i) => s + x * lo[i], 0));
  const M = 1 + Math.max(0, ...lift.map((x) => -x));
  const A: number[][] = [], b: number[] = [];
  G.forEach((g, h) => { A.push([1, ...g.map((x) => -x)]); b.push(lift[h] + M); });
  A.push([1, ...lo.map(() => 0)]);
  b.push(SEARCH_AIM_MM + M);
  lo.forEach((l, i) => { A.push([0, ...lo.map((_, j) => (i === j ? 1 : 0))]); b.push(Math.max(0, hi[i] - l)); });
  const x = simplexMax(A, b, [1, ...lo.map(() => -PUSH_COST)]);
  return x ? lo.map((l, i) => l + x[1 + i]) : Array.from({ length: n }, () => 0);
}

/** Samples of a push the foot bound and the trim read before they bisect. */
const FOOT_SEARCH_SAMPLES = 48;

/**
 * A web hull's thickness, top face to bottom face: each of its three bottom corners' depth under the plane of its top
 * face (the triangle of its tops, its normal turned up), the least. Below zero where a bottom corner stands over the top
 * face: the plate's top then runs down the body's side to that corner, where top and bottom meet in an edge.
 */
export function hullWebMm(T: THREE.Vector3[], B: THREE.Vector3[]): number {
  const n = T[1].clone().sub(T[0]).cross(T[2].clone().sub(T[0])).normalize();
  if (n.z < 0) n.negate();
  return Math.min(...B.map((q) => T[0].clone().sub(q).dot(n)));
}

/** The last push in [0, `upTo`] before `bad` first holds (sampled, then bisected to where it starts), or Infinity where
 * it never holds. */
export function firstBad(bad: (s: number) => boolean, upTo: number): number {
  if (!(upTo > 0) || !Number.isFinite(upTo)) return Infinity;
  let prev = 0;
  for (let n = 1; n <= FOOT_SEARCH_SAMPLES; n++) {
    const x = (upTo * n) / FOOT_SEARCH_SAMPLES;
    if (!bad(x)) { prev = x; continue; }
    let lo = prev, up = x;
    for (let it = 0; it < 40; it++) {
      const mid = (lo + up) / 2;
      if (bad(mid)) up = mid; else lo = mid;
    }
    return lo;
  }
  return Infinity;
}
