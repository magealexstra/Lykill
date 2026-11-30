/**
 * sculptedPlate.square.rows.ts -- Square the Top's rows (`sculptedPlate.square.ts`): A BAND IS ONE MORE ROW between a
 * group's top sockets and its bar.
 *
 * THE ROWS (`planRows`): the group's front face is the top chain, each top socket's two far corners in column order. A
 * band taken in stands over a run of it: from the chain's last vertex at or before the band's first near corner to its
 * first at or past the band's last near corner (along the bar). THE UNDER ROW: that run pairs with the band's near face,
 * vertex for vertex, each vertex with its place on the band's near edge by the footer's mapping (`placesOn`), the run's
 * two ends with the band's two near corners. THE BAR ROW: seen from the bar the front face is the chain with the band's
 * outline toward the bar standing for each band's run (its first near corner, its two far corners, its last near corner),
 * each vertex paired with its place on the bar: the band's far face pairs with the bar, and so does each side of the
 * band no top stands before. The band's far corners take their places straight beyond them (`farBandCorners`), so each
 * side running toward the bar has the room on the bar between its far corner's place and the vertex before it. A BAND AT A GROUP'S END (its first near corner before the end's column corner, or its last
 * past it): the under row starts (or ends) at the column corner, paired with the band's near corner, and the bar row
 * starts (or ends) at that near corner, paired with the bar's end, so the skin's end runs from the column corner to the
 * band's near corner to the bar's end; at a free end the bar reaches past the band's furthest corner by the footer's
 * reach, and a band past an end stitched to the next group's bar is not taken (the caller). Every stretch of the skin
 * is a quad of one row, between two pairs.
 *
 * THE PAIRS (`rowPairs`): every vertex of a row and its place, top and bottom (a top corner with the other's top edge,
 * a bottom corner with its bottom edge), leaned by the lean's rule (`leanTheFront`): the higher pushes its head, the
 * lower its foot, each along its own side's normal (`RowPushes`): a top socket's far side out; a band's near side toward
 * the tops (its near corners and its places in an under row); in the bar row each side of it facing the bar's row (a
 * far corner its far side and the side it closes, a near corner the side it closes: a band rolled or pitched stands its
 * side's foot out past its top, and the side's head leans out over it); the bar's near side toward the tops. No push
 * carries a foot past its pair's other foot in plan (the caller's cap).
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec2, Vec3 } from 'manifold-3d';
import { insideLoop } from '../../shell/outline2d';
import type { SidePush } from './sculptedPlate.lean';
import type { PlateSocket } from './sculptedPlate.types';
import type { FrontRows } from './sculptedPlate.square.front';
import { placesOn } from './sculptedPlate.square.chain';
import { simpleLoop } from './sculptedPlate.square.parts';

/** A band's corner: near or far, first or last along the bar. */
export type BandCorner = 'nl' | 'fl' | 'fr' | 'nr';
/** A vertex of a row: a chain vertex (`top`, its index in the chain) or a band's corner (`band`, its index in the
 * group's bands). */
export type RowNode = { top: number } | { band: number; c: BandCorner };

/** A band's sides as the rows read them: `across` its local axis running from the tops toward the bar (0 x, 1 y),
 * `near` the sign of its near side on that axis, `first` the sign on its other axis of its corners first along the bar. */
export interface BandSides { across: 0 | 1; near: number; first: number }

/** An under row: band `band` and the chain's run `from` to `to` that stands before it. */
interface UnderRow { band: number; from: number; to: number }

/** A group's rows: the bar row's vertices in order, the under rows, each band's sides. */
export interface RowsPlan { F: RowNode[]; unders: UnderRow[]; sides: BandSides[] }

/** A pair: row `row` (-1 the bar row, else the under row's index), its index `j` in that row, its vertex `node`. */
export interface RowPair { row: number; j: number; node: RowNode }

/** A push at a head and a foot. */
interface HeadFoot { head: number; foot: number }

/** The pushes the pairs put on the rows (see the header): per chain vertex along its socket's far side; per band
 * corner and head or foot (`${band}|${corner}|h` or `|f`) its local push on x and y; per bar row place in along the bar's
 * near side; per under row and place out along its band's near side (the run's two ends are band corners: `band`). */
export interface RowPushes { top: HeadFoot[]; band: Map<string, [number, number]>; bar: HeadFoot[]; under: HeadFoot[][] }

/** A band's sides in the group's frame, `sgn` the sign of beyond on y, `dir` the bar's run on x. */
export function bandSidesOf(s: PlateSocket, sgn: number, dir: number): BandSides {
  const ax = [0, 1].map((k) => new THREE.Vector3().setFromMatrixColumn(s.worldMatrix, k));
  const across: 0 | 1 = Math.abs(ax[1].y) >= Math.abs(ax[0].y) ? 1 : 0;
  return { across, near: -Math.sign(ax[across].y * sgn) || -1, first: -Math.sign(ax[1 - across].x * dir) || -1 };
}

/** A band corner's local point, its top (`top`) or its foot. */
export function bandLocal(s: PlateSocket, sd: BandSides, c: BandCorner, top: boolean): Vec3 {
  const half = [s.tpl.halfX, s.tpl.halfY];
  const l: Vec3 = [0, 0, top ? 0 : -s.tpl.depth];
  l[sd.across] = (c[0] === 'n' ? sd.near : -sd.near) * half[sd.across];
  l[1 - sd.across] = (c[1] === 'l' ? sd.first : -sd.first) * half[1 - sd.across];
  return l;
}

/** The sides a band corner pushes along in its pair, each as its local axis and that side's sign: in an under row
 * (`under`) its near side; in the bar row every side of it that faces the bar's row: the side it closes (its x side
 * for a corner first or last along the bar), and a far corner its far side too (a corner of two leaning sides takes
 * both pushes). */
function bandSides(sd: BandSides, c: BandCorner, under: boolean): { axis: 0 | 1; sign: number }[] {
  if (under) return [{ axis: sd.across, sign: sd.near }];
  const side = { axis: (1 - sd.across) as 0 | 1, sign: c[1] === 'l' ? sd.first : -sd.first };
  return c[0] === 'f' ? [{ axis: sd.across, sign: -sd.near }, side] : [side];
}

/** A band side's outward normal in the frame. */
export function bandNormal(s: PlateSocket, axis: 0 | 1, sign: number): Vec3 {
  const v = new THREE.Vector3().setFromMatrixColumn(s.worldMatrix, axis).normalize().multiplyScalar(sign);
  return [v.x, v.y, v.z];
}

/** A pair's lower vertex's move in the frame per unit of its push (`chainOut` a chain vertex's socket's far side
 * normal; a band corner its sides' normals summed). */
export function lowerDir(p: RowPair, plan: RowsPlan, bands: readonly PlateSocket[], chainOut: (i: number) => Vec3): Vec3 {
  if ('top' in p.node) return chainOut(p.node.top);
  const s = bands[p.node.band];
  return bandSides(plan.sides[p.node.band], p.node.c, false).map((d) => bandNormal(s, d.axis, d.sign))
    .reduce((a, b): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
}

/** A pair's upper place's push direction in the frame: the bar's near side inward (`barIn`), or its band's near side
 * outward. */
export function upperDir(p: RowPair, plan: RowsPlan, bands: readonly PlateSocket[], barIn: Vec3): Vec3 {
  if (p.row < 0) return barIn;
  const k = plan.unders[p.row].band;
  return bandNormal(bands[k], plan.sides[k].across, plan.sides[k].near);
}

/**
 * THE ROWS (see the header): `us` the chain's vertices' places along the bar, `near` each band's two near corners'
 * (first, last), `keys` the bands' names. Null `plan` with the reason when a band stands before no top or meets another
 * band's run.
 */
export function planRows(us: readonly number[], near: readonly [number, number][], keys: readonly string[], sides: BandSides[]): { plan: RowsPlan } | { why: string } {
  const n = us.length;
  const order = near.map((_, k) => k).sort((a, b) => near[a][0] - near[b][0]);
  const F: RowNode[] = [];
  const unders: UnderRow[] = [];
  let next = 0, prev = '';
  for (const band of order) {
    const [uA, uB] = near[band];
    let i0 = -1, i1 = n;
    for (let i = 0; i < n; i++) if (us[i] <= uA) i0 = i;
    for (let i = n - 1; i >= 0; i--) if (us[i] >= uB) i1 = i;
    const from = Math.max(i0, 0), to = Math.min(i1, n - 1);
    if (to <= from) return { why: `${keys[band]}'s band stands before no top: its near corners and the tops' far corners do not overlap along the bar` };
    if (i0 < next && !(i0 < 0 && next === 0)) return { why: `${keys[band]}'s band stands before the tops ${prev}'s band stands before` };
    for (let i = next; i <= i0; i++) F.push({ top: i });
    F.push({ band, c: 'nl' }, { band, c: 'fl' }, { band, c: 'fr' }, { band, c: 'nr' });
    unders.push({ band, from, to });
    next = i1;
    prev = keys[band];
  }
  for (let i = next; i < n; i++) F.push({ top: i });
  return { plan: { F, unders, sides } };
}

/** Every pair of the rows, the bar row's first, then each under row's. */
export function rowPairs(plan: RowsPlan): RowPair[] {
  return [
    ...plan.F.map((node, j): RowPair => ({ row: -1, j, node })),
    ...plan.unders.flatMap((u, row) => Array.from({ length: u.to - u.from + 1 }, (_, j): RowPair => ({ row, j, node: { top: u.from + j } }))),
  ];
}

/** The pushes of the pairs `pairs` leaned by `L`, each where its upper (the bar or the band) is the higher
 * (`upperHigher`: its head and the lower's foot) or not (the lower's head and its foot). */
export function pushesOf(plan: RowsPlan, pairs: readonly RowPair[], L: readonly number[], upperHigher: readonly boolean[], n: number): RowPushes {
  const hf = (): HeadFoot => ({ head: 0, foot: 0 });
  const out: RowPushes = { top: Array.from({ length: n }, hf), band: new Map(), bar: plan.F.map(hf), under: plan.unders.map((u) => Array.from({ length: u.to - u.from + 1 }, hf)) };
  const add = (h: HeadFoot, head: boolean, x: number): void => { if (head) h.head = Math.max(h.head, x); else h.foot = Math.max(h.foot, x); };
  const addBand = (band: number, c: BandCorner, head: boolean, under: boolean, x: number): void => {
    const key = `${band}|${c}|${head ? 'h' : 'f'}`;
    const v = out.band.get(key) ?? [0, 0];
    for (const { axis, sign } of bandSides(plan.sides[band], c, under)) v[axis] = sign * Math.max(Math.abs(v[axis]), x);
    out.band.set(key, v);
  };
  pairs.forEach((p, i) => {
    const x = L[i];
    if (!(x > 0)) return;
    const up = upperHigher[i];
    if ('top' in p.node) add(out.top[p.node.top], !up, x);
    else addBand(p.node.band, p.node.c, !up, false, x);
    if (p.row < 0) { add(out.bar[p.j], up, x); return; }
    const u = plan.unders[p.row], last = u.to - u.from;
    if (p.j === 0 || p.j === last) addBand(u.band, p.j === 0 ? 'nl' : 'nr', up, true, x);
    else add(out.under[p.row][p.j], up, x);
  });
  return out;
}

/** The lean's side pushes of the rows' vertices: each chain vertex's (its socket `chainBody(i)`, its far corner's x sign
 * `chainSx(i)`), each band corner's (the band's body `bandBody(k)`), and the bar row's two end places', which are the
 * bar's near end corners (the bar `bar`, its local x sign at its first and last end `barEnds`), in along its near side.
 * The other places take theirs in the skin. */
export function rowSidePushes(
  plan: RowsPlan, pushes: RowPushes, bands: readonly PlateSocket[], chainBody: (i: number) => number, chainSx: (i: number) => number, bandBody: (k: number) => number,
  bar: number, barEnds: [number, number],
): SidePush[] {
  const out: SidePush[] = [];
  ([0, pushes.bar.length - 1] as const).forEach((j, e) => {
    for (const head of [true, false]) { const L = head ? pushes.bar[j].head : pushes.bar[j].foot; if (L > 0) out.push({ body: bar, axis: 1, sign: -1, head, L, end: barEnds[e] }); }
  });
  pushes.top.forEach((h, i) => {
    for (const head of [true, false]) { const L = head ? h.head : h.foot; if (L > 0) out.push({ body: chainBody(i), axis: 1, sign: 1, head, L, end: chainSx(i) }); }
  });
  for (const [key, v] of pushes.band) {
    const [k, c, hf] = key.split('|');
    const band = Number(k), l = bandLocal(bands[band], plan.sides[band], c as BandCorner, true);
    ([0, 1] as const).forEach((axis) => { if (v[axis] !== 0) out.push({ body: bandBody(band), axis, sign: Math.sign(v[axis]), head: hf === 'h', L: Math.abs(v[axis]), end: Math.sign(l[1 - axis]) }); });
  }
  return out;
}

/** What the rows are laid from (the placement's reading): a chain vertex's top or bottom corner pushed along its far side
 * (`chainAt`), the bands, the bar's near side inward (`barIn`), the bar's near top and bottom edges' ends for the bar row's
 * end vertices (`barEdges`, the bottom's slid as the skin slides them), beyond (`sgn`) and the footer's reach. */
export interface RowsGeom {
  chainAt: (i: number, top: boolean, push: number) => Vec3;
  bands: readonly PlateSocket[];
  barIn: Vec3;
  barEdges: (top: [Vec3, Vec3], bot: [Vec3, Vec3]) => { nt: [Vec3, Vec3]; nb: [Vec3, Vec3] };
  sgn: number;
  reach: number;
}

const plus = (p: Vec3, d: Vec3, x: number): Vec3 => [p[0] + d[0] * x, p[1] + d[1] * x, p[2] + d[2] * x];

/** The bar row's vertices mapped straight beyond themselves onto the bar (`barPlaces`): each band's two far corners. */
export const farBandCorners = (F: readonly RowNode[]): boolean[] => F.map((nd) => 'band' in nd && nd.c[0] === 'f');

/** The rows laid with the pushes in: the bar row first, then each under row, each as its chain (the lower row) over its
 * places (the upper). */
export function layRows(plan: RowsPlan, g: RowsGeom, pushes: RowPushes): FrontRows[] {
  const bandAt = (band: number, c: BandCorner, top: boolean): Vec3 => {
    const s = g.bands[band], l = bandLocal(s, plan.sides[band], c, top), v = pushes.band.get(`${band}|${c}|${top ? 'h' : 'f'}`);
    const p = new THREE.Vector3(l[0] + (v?.[0] ?? 0), l[1] + (v?.[1] ?? 0), l[2]).applyMatrix4(s.worldMatrix);
    return [p.x, p.y, p.z];
  };
  const at = (node: RowNode, top: boolean): Vec3 => ('top' in node
    ? g.chainAt(node.top, top, top ? pushes.top[node.top].head : pushes.top[node.top].foot) : bandAt(node.band, node.c, top));
  const top = plan.F.map((nd) => at(nd, true)), bot = plan.F.map((nd) => at(nd, false));
  const { nt, nb } = g.barEdges([top[0], top[top.length - 1]], [bot[0], bot[bot.length - 1]]);
  const straight = farBandCorners(plan.F);
  const rows: FrontRows[] = [{
    top, bot,
    P: placesOn(top, nt[0], nt[1], g.sgn, g.reach, straight).pts.map((p, j) => plus(p, g.barIn, pushes.bar[j].head)),
    Q: placesOn(bot, nb[0], nb[1], g.sgn, g.reach, straight).pts.map((p, j) => plus(p, g.barIn, pushes.bar[j].foot)),
  }];
  plan.unders.forEach((u, r) => {
    const sd = plan.sides[u.band], out = bandNormal(g.bands[u.band], sd.across, sd.near);
    const run = Array.from({ length: u.to - u.from + 1 }, (_, j): RowNode => ({ top: u.from + j }));
    const t = run.map((nd) => at(nd, true)), b = run.map((nd) => at(nd, false));
    const on = (chain: Vec3[], head: boolean): Vec3[] => placesOn(chain, bandAt(u.band, 'nl', head), bandAt(u.band, 'nr', head), g.sgn, g.reach).pts
      .map((p, j) => (j === 0 || j === chain.length - 1 ? p : plus(p, out, head ? pushes.under[r][j].head : pushes.under[r][j].foot)));
    rows.push({ top: t, bot: b, P: on(t, true), Q: on(b, false) });
  });
  return rows;
}

/** Whether the rows lie in plan as one skin: each row's top and bottom spans (its chain, then its places back) simple
 * loops, and no row's vertex inside another row's span (a vertex the two share stands on both). Null when they do,
 * else why not. */
export function rowsFit(rows: readonly FrontRows[], names: readonly string[]): string | null {
  const loops = rows.flatMap((r) => [[...r.top, ...[...r.P].reverse()], [...r.bot, ...[...r.Q].reverse()]].map((l) => l.map((p): Vec2 => [p[0], p[1]])));
  const bad = loops.findIndex((l) => !simpleLoop(l));
  if (bad >= 0) return `the ${names[bad >> 1]}'s ${bad % 2 ? 'bottom' : 'top'} span folds over itself in plan`;
  for (let a = 0; a < loops.length; a++) {
    for (let b = 0; b < loops.length; b++) {
      if (a === b || a % 2 !== b % 2) continue;
      const shared = (p: Vec2): boolean => loops[b].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6);
      if (loops[a].some((p) => !shared(p) && insideLoop(loops[b], p))) return `the ${names[a >> 1]} and the ${names[b >> 1]} overlap in plan`;
    }
  }
  return null;
}
