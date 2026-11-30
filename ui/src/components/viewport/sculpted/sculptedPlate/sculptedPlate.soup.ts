/**
 * sculptedPlate.soup.ts -- the working triangle soup the lofts, joins and caps edit, and the small
 * vector helpers every sculptedPlate module shares.
 *
 * The arithmetic is kept operation for operation so the floats stay as first proven. `hullWidth` (the least width of a point
 * set's hull) is the web's and the fills' fin guard. `inColumnFrame` is a matrix socket as the plate reads it, in its
 * column's frame.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec2, Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { signedArea } from '../../shell/outline2d';
import { boxTemplate } from './sculptedPlate.band';
import type { CTri, PlateSocket, SocketTemplate, Soup } from './sculptedPlate.types';

// =============================================================================
// Vector helpers
// =============================================================================

export const v3 = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];
export const edgeKey = (a: number, b: number): string => (a < b ? `${a}_${b}` : `${b}_${a}`);
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const nrm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const len3 = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const near = (a: number, b: number, tol = 1e-3): boolean => Math.abs(a - b) < tol;

/** A world point in a socket's local frame. */
export const localOf = (s: SocketCriticalPoints3D, p: THREE.Vector3): THREE.Vector3 =>
  p.clone().applyMatrix4(new THREE.Matrix4().copy(s.worldMatrix).invert());

const QUARTER_TURN = Math.PI / 2;

/** Each template with its half widths swapped: the box a socket turned an odd number of quarter turns reads. */
const SWAPPED = new WeakMap<SocketTemplate, SocketTemplate>();

/**
 * `s` as the plate reads a matrix socket: in its column's frame, the whole quarter turns of its turn about its own
 * normal taken out (its frame's Euler `'XYZ'` z, the turn about the normal the innermost, to the nearest quarter turn).
 * A key spun by 90 or 180 still presents square faces to its column, so every stage (the lean, the lofts, the zippers,
 * the bars) reads it as a key at 0: its faces match its neighbours' by their signs. The box is the same box in place:
 * the frame's x and y columns are swapped or negated (exact, no rounding), and on an odd count the half widths, the
 * collar corners and the key's size are read on the swapped axes. A thumb, a "neither" socket and a socket with no
 * whole quarter turn are returned as they are.
 */
export function inColumnFrame(s: PlateSocket): PlateSocket {
  if (!s.matrixCell) return s;
  const z = new THREE.Euler().setFromRotationMatrix(s.worldMatrix, 'XYZ').z;
  const q = (((Math.round(z / QUARTER_TURN) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  if (q === 0) return s;
  const e = s.worldMatrix.elements;
  const x = [e[0], e[1], e[2]], y = [e[4], e[5], e[6]];
  const neg = (v: number[]) => v.map((c) => -c);
  // the column's x and y in the key's frame: R Rz(-q quarter turns)
  const [cx, cy] = q === 1 ? [neg(y), x] : q === 2 ? [neg(x), neg(y)] : [y, neg(x)];
  const worldMatrix = s.worldMatrix.clone();
  for (let r = 0; r < 3; r++) {
    worldMatrix.elements[r] = cx[r];
    worldMatrix.elements[4 + r] = cy[r];
  }
  // collar corner k (by its local signs, from (-x, -y) round) is the key's corner k - q
  const corners = (c: PlateSocket['topCollar']): PlateSocket['topCollar'] => [0, 1, 2, 3].map((k) => c[(k - q + 4) % 4]) as PlateSocket['topCollar'];
  const odd = q % 2 === 1;
  let tpl = s.tpl;
  if (odd && tpl.halfX !== tpl.halfY) {
    if (!SWAPPED.has(tpl)) SWAPPED.set(tpl, boxTemplate(tpl.halfY, tpl.halfX, tpl.depth, tpl.name));
    tpl = SWAPPED.get(tpl)!;
  }
  const turned: PlateSocket = {
    ...s,
    worldMatrix,
    worldRotation: new THREE.Euler().setFromRotationMatrix(worldMatrix, s.worldRotation.order),
    topCollar: corners(s.topCollar),
    botCollar: corners(s.botCollar),
    tpl,
  };
  if (odd) {
    delete turned.unitWidth;
    delete turned.unitHeight;
    if (s.unitHeight !== undefined) turned.unitWidth = s.unitHeight;
    if (s.unitWidth !== undefined) turned.unitHeight = s.unitWidth;
  }
  return turned;
}

/** Soup vertex `i` as a Vec3. */
export const sv = (S: Soup, i: number): Vec3 => [S.V[i * 3], S.V[i * 3 + 1], S.V[i * 3 + 2]];

// =============================================================================
// Building the soup
// =============================================================================

/** The reference's `faceTagOf` on the template's own `getMesh()` order (the loader's tags are in
 * its pre-Manifold order, so they are recomputed here with the same rule). */
function faceTagOf(local: Vec3[], t: CTri, halfX: number, halfY: number, depth: number): string {
  const p = t.map((i) => local[i]);
  if (p.every((q) => near(q[0], halfX))) return 'side+x';
  if (p.every((q) => near(q[0], -halfX))) return 'side-x';
  if (p.every((q) => near(q[1], halfY))) return 'side+y';
  if (p.every((q) => near(q[1], -halfY))) return 'side-y';
  if (p.every((q) => near(q[2], 0))) return 'top';
  if (p.every((q) => near(q[2], -depth))) return 'bottom';
  return 'inner';
}

/** One copy of each socket's own template (`PlateSocket.tpl`), placed by its `worldMatrix`, every triangle tagged. */
export function placeBodies(sockets: PlateSocket[]): Soup {
  const S: Soup = { base: [], V: [], T: [], tag: [], triBody: [], vBody: [], vLocal: [] };
  const tagsOf = new Map<SocketTemplate, string[]>();
  sockets.forEach((s, b) => {
    const tpl = s.tpl;
    if (!tagsOf.has(tpl)) tagsOf.set(tpl, tpl.localT.map((t) => faceTagOf(tpl.localV, t, tpl.halfX, tpl.halfY, tpl.depth)));
    const tags = tagsOf.get(tpl)!;
    const base = S.V.length / 3;
    S.base.push(base);
    for (const l of tpl.localV) {
      const w = new THREE.Vector3(l[0], l[1], l[2]).applyMatrix4(s.worldMatrix);
      S.V.push(w.x, w.y, w.z);
      S.vBody.push(b);
      S.vLocal.push(l);
    }
    tpl.localT.forEach((t, k) => {
      S.T.push([t[0] + base, t[1] + base, t[2] + base]);
      S.tag.push(tags[k]);
      S.triBody.push(b);
    });
  });
  return S;
}

// =============================================================================
// Live and removed triangles
// =============================================================================

export const isLive = (S: Soup, ti: number): boolean => !S.tag[ti].startsWith('removed|');

export function removeTris(S: Soup, pred: (ti: number) => boolean): number {
  let n = 0;
  for (let ti = 0; ti < S.T.length; ti++) {
    if (isLive(S, ti) && pred(ti)) { S.tag[ti] = `removed|${S.tag[ti]}`; n++; }
  }
  return n;
}

export function restoreTris(S: Soup, pred: (ti: number) => boolean): number {
  let n = 0;
  for (let ti = 0; ti < S.T.length; ti++) {
    if (!isLive(S, ti) && pred(ti)) { S.tag[ti] = S.tag[ti].slice(8); n++; }
  }
  return n;
}

export function liveTris(S: Soup, pred: (ti: number) => boolean): number[] {
  const out: number[] = [];
  for (let ti = 0; ti < S.T.length; ti++) if (isLive(S, ti) && pred(ti)) out.push(ti);
  return out;
}

/** Directed edges of `tris` whose reverse is not in the set: the opening's boundary. */
export function boundaryDirected(S: Soup, tris: number[]): Map<string, [number, number]> {
  const dir = new Set<string>();
  for (const ti of tris) {
    const t = S.T[ti];
    for (let e = 0; e < 3; e++) dir.add(`${t[e]}>${t[(e + 1) % 3]}`);
  }
  const out = new Map<string, [number, number]>();
  for (const k of dir) {
    const [u, v] = k.split('>').map(Number);
    if (!dir.has(`${v}>${u}`)) out.set(k, [u, v]);
  }
  return out;
}

/** Winds `t` against the boundary it closes (a new triangle runs each boundary edge in the opposite direction). */
export function orientAgainst(t: CTri, bd: Map<string, [number, number]>): CTri {
  for (let e = 0; e < 3; e++) {
    const a = t[e], b = t[(e + 1) % 3];
    if (bd.has(`${a}>${b}`)) return [t[0], t[2], t[1]];
    if (bd.has(`${b}>${a}`)) return t;
  }
  return t;
}

/** The single boundary loop of `tris`; throws on a pinch or on more than one loop. */
export function boundaryLoop(S: Soup, tris: number[]): number[] {
  const bd = boundaryDirected(S, tris);
  const next = new Map<number, number>();
  for (const [, [u, v]] of bd) {
    if (next.has(u)) throw new Error(`boundary pinch at vertex ${u}`);
    next.set(u, v);
  }
  if (next.size === 0) throw new Error('no boundary');
  const start = next.keys().next().value as number;
  const loop = [start];
  let cur = next.get(start)!;
  while (cur !== start) {
    loop.push(cur);
    cur = next.get(cur)!;
    if (loop.length > next.size) throw new Error('boundary does not close');
  }
  if (loop.length !== next.size) throw new Error(`boundary has ${next.size - loop.length} edges outside the first loop (more than one loop)`);
  return loop;
}

/** Splits every live triangle on the edge u-v at the new vertex m (no T-junction is left). */
export function splitEdge(S: Soup, u: number, v: number, m: number): number {
  let n = 0;
  const nt = S.T.length;
  for (let ti = 0; ti < nt; ti++) {
    if (!isLive(S, ti)) continue;
    const t = S.T[ti];
    for (let e = 0; e < 3; e++) {
      const p = t[e], q = t[(e + 1) % 3], r = t[(e + 2) % 3];
      if ((p === u && q === v) || (p === v && q === u)) {
        S.T[ti] = [p, m, r];
        S.T.push([m, q, r]);
        S.tag.push(S.tag[ti]);
        S.triBody.push(S.triBody[ti]);
        n++;
        break;
      }
    }
  }
  return n;
}

/** The live triangles as a Manifold-ready mesh, with the parallel tag of each triangle. */
export function soupToMesh(S: Soup): { vertProperties: Float32Array; triVerts: Uint32Array; tags: string[] } {
  const tv: number[] = [];
  const tags: string[] = [];
  for (let ti = 0; ti < S.T.length; ti++) {
    if (!isLive(S, ti)) continue;
    tv.push(...S.T[ti]);
    tags.push(S.tag[ti]);
  }
  return { vertProperties: Float32Array.from(S.V), triVerts: Uint32Array.from(tv), tags };
}

/** The outer loop of the top surface (socket tops, loft tops, join tops) by face tag, with the
 * true bottom corner under each outline vertex (at its own socket's depth) and where each vertex is (its body, in that
 * body's frame). */
export function soupTopOutline(S: Soup, sockets: PlateSocket[]): { loop: Vec3[]; bots: Vec3[]; where: { body: number; local: Vec3 }[]; loops: number; pinches: number } {
  const isTop = (ti: number) => S.tag[ti] === 'top' || S.tag[ti] === 'loftTop' || S.tag[ti] === 'joinTop';
  const cnt = new Map<string, number>();
  const ends = new Map<string, [number, number]>();
  for (let ti = 0; ti < S.T.length; ti++) {
    if (!isTop(ti)) continue;
    const t = S.T[ti];
    for (let e = 0; e < 3; e++) {
      const k = edgeKey(t[e], t[(e + 1) % 3]);
      cnt.set(k, (cnt.get(k) ?? 0) + 1);
      ends.set(k, [t[e], t[(e + 1) % 3]]);
    }
  }
  const adj = new Map<number, number[]>();
  for (const [k, c] of cnt) {
    if (c !== 1) continue;
    const [u, v] = ends.get(k)!;
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u)!.push(v);
    adj.get(v)!.push(u);
  }
  let pinches = 0;
  for (const [, n] of adj) if (n.length !== 2) pinches++;
  const seen = new Set<number>();
  const loops: number[][] = [];
  for (const [s0] of adj) {
    if (seen.has(s0)) continue;
    const loop = [s0];
    seen.add(s0);
    let prev = s0;
    let cur = adj.get(s0)![0];
    while (cur !== s0) {
      loop.push(cur);
      seen.add(cur);
      const nb = adj.get(cur)!;
      const nx = nb[0] === prev ? nb[1] : nb[0];
      prev = cur;
      cur = nx;
      if (loop.length > adj.size) break;
    }
    loops.push(loop);
  }
  let best = -1;
  let outer: number[] = [];
  for (const lp of loops) {
    const area = Math.abs(signedArea(lp.map((i): Vec2 => { const p = sv(S, i); return [p[0], p[1]]; })));
    if (area > best) { best = area; outer = lp; }
  }
  const bots = outer.map((i) => {
    const l = S.vLocal[i];
    const b = S.vBody[i];
    const depth = sockets[b].tpl.depth;
    for (let j = 0; j < S.vLocal.length; j++) {
      if (S.vBody[j] === b && near(S.vLocal[j][0], l[0]) && near(S.vLocal[j][1], l[1]) && near(S.vLocal[j][2], -depth)) return sv(S, j);
    }
    throw new Error(`no bottom corner under outline vertex ${i}`);
  });
  return { loop: outer.map((i) => sv(S, i)), bots, where: outer.map((i) => ({ body: S.vBody[i], local: S.vLocal[i] })), loops: loops.length, pinches };
}

/** The least width of the convex hull of `pts`: the smallest extent along any direction, which is
 * reached along a face normal or across two edges, so those directions are the candidates. */
export function hullWidth(pts: Vec3[]): number {
  const dirs: Vec3[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) dirs.push(cross(sub(pts[j], pts[i]), sub(pts[k], pts[i])));
  const edges: Vec3[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push(sub(pts[j], pts[i]));
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) dirs.push(cross(edges[i], edges[j]));
  let best = Infinity;
  for (const d of dirs) {
    const l = Math.hypot(d[0], d[1], d[2]);
    if (l < 1e-9) continue;
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { const x = dot(p, d) / l; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    best = Math.min(best, hi - lo);
  }
  return best;
}

/** A point as the float32 mesh of a body holds it. */
export const f32 = (p: Vec3): Vec3 => [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])];
