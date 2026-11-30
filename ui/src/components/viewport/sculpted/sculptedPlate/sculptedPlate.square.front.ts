/**
 * sculptedPlate.square.front.ts -- THE BAR TAKES THE GROUP'S FRONT FACE (Square the Top, `sculptedPlate.square.ts`).
 *
 * Seen from the bar, a group's front face is a run of vertices in order: each top socket's far top corners (the top
 * chain) over its far bottom corners (the bottom chain), a step's open side running between two of them. The bar's near
 * face takes the same vertices, one for one: each chain vertex's PLACE on the bar's near top edge and on its near bottom
 * edge (the footer's mapping, `skinToTheBar`). Each vertex and its place are a PAIR, and the lean runs on each pair by its
 * own rule (`sculptedPlate.lean.ts`): the higher of the two (the vertex's top corner or its place on the bar's top edge,
 * along the two ups averaged) pushes its head, the lower its foot, both by one L along each one's own normal (a top
 * socket's far side out, the bar's near side in), L the least that brings the pair's web to the web minimum
 * (`SOCKET_WEB_MIN_MM`) under the caps the higher's head reads over the lower, as the lean reads them: over a top
 * socket the pair's gap and its band edge to its switch flange, its band footprint, its swept cap box and every body's
 * top in plan; over the bar (no cap) its whole half and every other body's top in
 * plan, so the bar's foot leans as far as the skin needs.
 *
 * THE PAIR'S WEB is read on the skin itself, not on a flat section: the true gap (`triGapUnder`) between the top sheet's
 * triangles at the pair and the bottom sheet's around them, and the bottom sheet's at the pair and the top sheet's around
 * them, the skin laid as it is built (`build`, the pushes in). A step's thinness runs across the pair, where a section
 * along it reads the full depth.
 *
 * The pairs lean in turn, each on the others' pushes, until none needs more (the pushes only grow); a pair its caps stop
 * short of the web minimum keeps the push of its thickest web, and the caller names it.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import * as THREE from 'three';
import { SOCKET_WEB_MIN_MM } from '../../shell/socketSolid/socketSolid.webMin';
import { webReadsShort } from '../../validation/clearanceReading';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { capStrikeBoxOf } from '../../shell/shellChecks/shellChecks.capStrike';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { dot, sub } from './sculptedPlate.soup';
import { triGapUnder, type Tri3 } from './sculptedPlate.square.measure';
import type { P2, PlateSocket } from './sculptedPlate.types';

/** The skin's four rows as laid: the top and bottom chains and their places on the bar's near top and bottom edges. */
export interface FrontRows { top: Vec3[]; bot: Vec3[]; P: Vec3[]; Q: Vec3[] }

/** One pair's lean: its L, whether the bar is the higher (its head and the vertex's foot pushed) or the vertex is (its
 * head and the bar's foot), whether it stands short of the web minimum as the bar reads it (`webReadsShort`: the caps
 * stopped it), and its web before and after. */
export interface FrontPair { L: number; barHigher: boolean; capped: boolean; unleanedMm: number; webMm: number }

/** The passes the pairs lean in before the pushes stand (each pass only adds where a pair still needs it). */
const FRONT_PASSES = 4;

/** The pair's search: its first step past its floor, mm, doubled until the web minimum is reached or the cap; then the
 * bracket closed (the secant, Illinois) until the web stands within `FRONT_WEB_TOL_MM` over the minimum or the bracket
 * is `FRONT_L_TOL_MM` wide, in at most `FRONT_CLOSINGS` reads (numerical precisions). */
const FRONT_FIRST_STEP_MM = 0.25, FRONT_WEB_TOL_MM = 1e-4, FRONT_L_TOL_MM = 1e-4, FRONT_CLOSINGS = 20;

/** The least L in [`from`, `cap`] at which `web(L)` reaches the web minimum, and whether it fell short (then the L of
 * the thickest web read). The skin's web is read on its triangles, dearer than the lean's section (`leanFor`), so the
 * search steps out from its floor by doubling steps, then closes the bracket by the secant (the web is smooth in L). */
export function leastL(web: (L: number) => number, from: number, cap: number): { L: number; capped: boolean } {
  if (!(cap > from)) return { L: from, capped: true };
  const t = SOCKET_WEB_MIN_MM;
  let best = from, bestWeb = web(from), prev = from, prevWeb = bestWeb;
  for (let step = FRONT_FIRST_STEP_MM; ; step *= 2) {
    const L = Math.min(cap, from + step);
    const w = web(L);
    if (w >= t) {
      // Illinois: f(lo) < 0 <= f(up), the end kept twice running has its value halved
      let lo = prev, fLo = prevWeb - t, up = L, fUp = w - t, overUp = fUp, kept = 0;
      for (let it = 0; it < FRONT_CLOSINGS && overUp > FRONT_WEB_TOL_MM && up - lo > FRONT_L_TOL_MM; it++) {
        let mid = up - (fUp * (up - lo)) / (fUp - fLo);
        if (!(mid > lo && mid < up)) mid = (lo + up) / 2;
        const fm = web(mid) - t;
        if (fm < 0) { lo = mid; fLo = fm; if (kept === -1) fUp /= 2; kept = -1; } else { up = mid; fUp = fm; overUp = fm; if (kept === 1) fLo /= 2; kept = 1; }
      }
      return { L: up, capped: false };
    }
    if (w > bestWeb) { best = L; bestWeb = w; }
    prev = L;
    prevWeb = w;
    if (L >= cap) return { L: best, capped: true };
  }
}

/** The two triangles of the quad `t0 t1 q1 q0` split on its shorter diagonal, as the skin splits it. */
function quadTris(t0: Vec3, t1: Vec3, q1: Vec3, q0: Vec3): Tri3[] {
  const d = (u: Vec3, w: Vec3): number => Math.hypot(u[0] - w[0], u[1] - w[1], u[2] - w[2]);
  return d(t0, q1) <= d(t1, q0) ? [[t0, t1, q1], [t0, q1, q0]] : [[t0, t1, q0], [t1, q1, q0]];
}

/** A pair's web is read up to this, mm: past it the pair is sound many times over. */
const WEB_READ_MM = 10;

/** The web at chain vertex `i` of the rows `r`: the true gap between one sheet's triangles at it (the segments either
 * side) and the other sheet's around it (two segments either side), both ways; `WEB_READ_MM` at the most. */
function webAt(r: FrontRows, i: number): number {
  const n = r.top.length;
  const segs = (lo: number, hi: number): number[] => { const out: number[] = []; for (let k = Math.max(0, lo); k <= Math.min(n - 2, hi); k++) out.push(k); return out; };
  const sheet = (chain: Vec3[], row: Vec3[], ks: number[]): Tri3[] => ks.flatMap((k) => quadTris(chain[k], chain[k + 1], row[k + 1], row[k]));
  const near = segs(i - 1, i), round = segs(i - 2, i + 1), outer = round.filter((k) => !near.includes(k));
  let mm = WEB_READ_MM;
  // the near segments of each sheet against the round of the other, the near against the near read once
  for (const [a, b] of [[sheet(r.top, r.P, near), sheet(r.bot, r.Q, round)], [sheet(r.bot, r.Q, near), sheet(r.top, r.P, outer)]] as const) {
    for (const s of a) for (const t of b) { const g = triGapUnder(s, t, mm); if (g) mm = Math.min(mm, g.mm); }
  }
  return mm;
}

/**
 * The pairs of a group's rows leaned (see the header; a band is one more row, `sculptedPlate.square.rows.ts`).
 * `build(L, barHigher)` lays the skin's rows with each pair's push `L[i]` in (the lower vertex's head or foot along its
 * own side, its place's along the upper's near side; `barHigher` whether the upper, the bar or a band, is the higher);
 * `at(rows, i)` is pair `i`'s row and its index there; `capOf(i, barHigher, rows)` is the most the pair's higher head
 * may move, read on the unpushed rows. Returns each pair and the rows as finally laid.
 */
export function leanTheFront<R>(
  n: number, build: (L: number[], barHigher: boolean[]) => R, at: (rows: R, i: number) => { r: FrontRows; j: number },
  up: (i: number) => Vec3, capOf: (i: number, barHigher: boolean, rows: R) => number,
): { pairs: FrontPair[]; rows: R } {
  const zero = new Array<number>(n).fill(0);
  const base = build(zero, new Array<boolean>(n).fill(false));
  const pairWeb = (rows: R, i: number): number => { const { r, j } = at(rows, i); return webAt(r, j); };
  const barHigher = zero.map((_, i) => { const { r, j } = at(base, i); return dot(sub(r.P[j], r.top[j]), up(i)) > 0; });
  const unleaned = zero.map((_, i) => pairWeb(base, i));
  const caps = new Map<number, number>();
  const capAt = (i: number): number => caps.get(i) ?? caps.set(i, capOf(i, barHigher[i], base)).get(i)!;
  const L = [...zero];
  // a pair its caps stopped short is not searched again
  const stopped = new Set<number>();
  for (let pass = 0; pass < FRONT_PASSES; pass++) {
    let more = false;
    for (let i = 0; i < n; i++) {
      if (stopped.has(i)) continue;
      const web = (x: number): number => { const t = [...L]; t[i] = x; return pairWeb(build(t, barHigher), i); };
      if ((pass === 0 ? unleaned[i] : web(L[i])) >= SOCKET_WEB_MIN_MM) continue;
      const need = leastL(web, L[i], capAt(i));
      if (need.capped) stopped.add(i);
      if (need.L > L[i] + 1e-6) { L[i] = need.L; more = true; }
    }
    if (!more) break;
  }
  // with no pair leaned the rows are the unpushed ones, their webs read already
  const none = L.every((x) => x === 0);
  const rows = none ? base : build(L, barHigher);
  return {
    pairs: L.map((x, i) => { const webMm = none ? unleaned[i] : pairWeb(rows, i); return { L: x, barHigher: barHigher[i], capped: webReadsShort(webMm), unleanedMm: unleaned[i], webMm }; }),
    rows,
  };
}

/** The most a point `p` moving along `d` (world) goes before it enters the box of `lower` (half widths `hw` on its x and
 * y, from `floorZ` up, read in its own frame): 0 when inside already, Infinity when it never enters. */
function boxRoomMm(p: Vec3, d: Vec3, lower: PlateSocket, hw: [number, number], floorZ: number): number {
  const inv = new THREE.Matrix4().copy(lower.worldMatrix).invert();
  const q = new THREE.Vector3(...p).applyMatrix4(inv), e = new THREE.Vector3(...d).transformDirection(inv);
  const lo = [-hw[0], -hw[1], floorZ], hi = [hw[0], hw[1], Infinity];
  let t0 = -Infinity, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    const o = q.getComponent(k), v = e.getComponent(k);
    if (Math.abs(v) < 1e-12) { if (o < lo[k] || o > hi[k]) return Infinity; continue; }
    const a = (lo[k] - o) / v, b = (hi[k] - o) / v;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  if (t0 > t1 || t1 < 0) return Infinity;
  return Math.max(0, t0);
}

/** The most a point `p` moving along `d` goes in plan before it enters one of the convex tops `others` (a top it stands
 * in already does not bind). */
function planRoomPointMm(p: Vec3, d: Vec3, others: readonly P2[][]): number {
  const e: P2 = [d[0], d[1]];
  if (Math.hypot(e[0], e[1]) < 1e-9) return Infinity;
  const cr = (u: P2, v: P2): number => u[0] * v[1] - u[1] * v[0];
  const inside = (q: P2[]): boolean => { const s = q.map((c, k) => { const f = q[(k + 1) % q.length]; return cr([f[0] - c[0], f[1] - c[1]], [p[0] - c[0], p[1] - c[1]]); }); return s.every((x) => x > 0) || s.every((x) => x < 0); };
  let room = Infinity;
  for (const q of others) {
    if (inside(q)) continue;
    q.forEach((c, k) => {
      const f = q[(k + 1) % q.length], g: P2 = [f[0] - c[0], f[1] - c[1]], den = cr(e, g);
      if (Math.abs(den) < 1e-12) return;
      const w: P2 = [c[0] - p[0], c[1] - p[1]], t = cr(w, g) / den, s = cr(w, e) / den;
      if (t >= 0 && s >= 0 && s <= 1) room = Math.min(room, t);
    });
  }
  return room;
}

/** The pair's higher head's room (see the header): over a socket `lower` (a top socket or a band: the pair's gap and its
 * band edge to its switch flange, its band footprint, its swept cap box, every top in plan), or over the bar (`lower` its
 * half depth: its half past the pair's gap in plan, every other top in plan). `head` is the moving top point, `dir` its
 * push, `gap` the pair's plan gap, `others` the tops in plan it may not be carried over. */
export function frontCapMm(head: Vec3, dir: Vec3, lower: PlateSocket | { halfY: number }, gap: number, others: readonly P2[][]): number {
  const plan = planRoomPointMm(head, dir, others);
  if (!('tpl' in lower)) return Math.min(plan, gap + lower.halfY);
  const box = capStrikeBoxOf(lower, lower.switchType, lower.keycapProfile ?? defaultKeycapProfileOf(lower.switchType));
  return Math.min(plan, gap + Math.max(0, lower.tpl.halfY - switchGeometrySpecOf(lower.switchType).flangeLengthYMm / 2),
    boxRoomMm(head, dir, lower, [box.width / 2, box.length / 2], box.floorZ),
    boxRoomMm(head, dir, lower, [lower.tpl.halfX, lower.tpl.halfY], 0));
}

/** The pairs for a bar's log line, each named by `names` (its vertex, and its place's row: the bar's or a band's). */
export function frontLine(pairs: readonly FrontPair[], names: readonly string[]): string {
  const f2 = (x: number): string => x.toFixed(2);
  const leaned = pairs.map((p, i) => ({ p, n: names[i] })).filter(({ p }) => p.L > 0 || p.capped);
  return `the rows' ${pairs.length} pairs, the least web ${f2(Math.min(...pairs.map((p) => p.unleanedMm)))} mm unleaned and ${f2(Math.min(...pairs.map((p) => p.webMm)))} mm leaned, `
    + `${leaned.length ? `leaned: ${leaned.map(({ p, n }) => `${n} ${p.barHigher ? 'the vertex\'s foot and the place\'s head' : 'the vertex\'s head and the place\'s foot'} ${f2(p.L)} mm (web ${f2(p.unleanedMm)} to ${f2(p.webMm)}${p.capped ? ', CAPPED short of the web minimum' : ''})`).join(', ')}` : 'none leaned'}`;
}
