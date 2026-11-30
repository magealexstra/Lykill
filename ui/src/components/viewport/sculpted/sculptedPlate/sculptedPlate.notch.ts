/**
 * sculptedPlate.notch.ts -- the notch fill on the joined plate, after the union.
 *
 * It runs on the union's output, never
 * on the matrix or the block (plan-and-lift attaches to the faces a fill would remove). The faces
 * along the run are found by plane and bounds in the socket frame, or for a quad between two sockets
 * by its four corner positions; they are taken out, the one opening split at its outer verticals into
 * a top and a bottom chain, each fanned (the top from the lower end, the bottom from the higher end,
 * the other end or an ear clip where a fan would lay a triangle flat along a straight run), and the
 * wall between the outer verticals closed with one quad. Per-face kind tags are carried through:
 * removed faces drop their tag, added faces are `notchFill`, re-added socket faces keep theirs.
 *
 * The arm policy is the notch's mode (`notchPolicyOf`): `full-face` spans the run as the walk found
 * it; `to-next-corner` carries each end on across the loop's straight vertices; `equal` cuts the
 * longer of the two bounding faces at the step's chord from its corner (a new vertex on the socket's
 * top and bottom edges, the cut-off part of the face re-added as a strip), so both arms match.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec2, Vec3 } from 'manifold-3d';
import { signedArea } from '../../shell/outline2d';
import { cross, dot, len3, sub } from './sculptedPlate.soup';
import { leanedLocal, unleanedLocal, type PlateLean } from './sculptedPlate.lean';
import { notchPolicyOf, type CTri, type Notch, type Plan, type PlateFaceKind, type PlateSocket } from './sculptedPlate.types';
import { KeyNamedError } from '../../validation/keyNamedError';

/** A point a fill put on the perimeter: where an `equal` arm cuts a bounding face. */
interface FillPoint {
  top: Vec3;
  bot: Vec3;
}

/** One filled notch: its wall runs from loop position `a` (or `pointA`, just past it) to `b` (or
 * `pointB`, just before it); every loop vertex strictly between leaves the perimeter. */
interface FillRecord {
  name: string;
  a: number;
  b: number;
  pointA: FillPoint | null;
  pointB: FillPoint | null;
}

interface FillResult {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  kinds: PlateFaceKind[];
  fills: FillRecord[];
  log: string[];
  /** What the fill was built with that is not as asked, one line each, for the bar. */
  warnings: string[];
}

const EPS_AREA = 1e-6;

/** Fills every notch whose verdict is a fill mode on the plate mesh (numProp 3). */
export function fillNotches(
  vertProperties: Float32Array,
  triVerts: Uint32Array,
  kinds: PlateFaceKind[],
  plan: Plan,
  notches: Notch[],
  /** Each socket with its own box: every box read here is the socket's own. */
  sockets: PlateSocket[],
  capSnapMm: number,
  /** The sockets' leaned boxes (`sculptedPlate.lean.ts`): a socket's frame here is its template box, which `loc`
   * and `world` carry to and from the leaned one. */
  lean: PlateLean,
): FillResult {
  const V = Array.from(vertProperties);
  const T: CTri[] = [];
  for (let t = 0; t < triVerts.length / 3; t++) T.push([triVerts[3 * t], triVerts[3 * t + 1], triVerts[3 * t + 2]]);
  const K: PlateFaceKind[] = [...kinds];
  const live = T.map(() => true);
  const pv = (i: number): Vec3 => [V[3 * i], V[3 * i + 1], V[3 * i + 2]];
  const addV = (p: Vec3): number => { V.push(Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])); return V.length / 3 - 1; };
  const half = (k: number) => [sockets[k].tpl.halfX, sockets[k].tpl.halfY] as const;
  const depthOf = (k: number) => sockets[k].tpl.depth;
  const invs = sockets.map((s) => new THREE.Matrix4().copy(s.worldMatrix).invert());
  const loc = (p: Vec3, k: number): Vec3 => {
    const q = new THREE.Vector3(...p).applyMatrix4(invs[k]);
    return unleanedLocal(lean, sockets[k].keyId, [q.x, q.y, q.z]);
  };
  const world = (l: Vec3, k: number): Vec3 => {
    const q = new THREE.Vector3(...leanedLocal(lean, sockets[k].keyId, l)).applyMatrix4(sockets[k].worldMatrix);
    return [q.x, q.y, q.z];
  };
  const inBox = (p: Vec3, k: number, tol: number) => {
    const l = loc(p, k);
    return Math.abs(l[0]) <= half(k)[0] + tol && Math.abs(l[1]) <= half(k)[1] + tol && l[2] <= tol && l[2] >= -depthOf(k) - tol;
  };
  const nearestV = (p: Vec3, tol: number) => {
    let b = -1, bd = tol;
    for (let i = 0; i < V.length / 3; i++) {
      const d = len3(sub(pv(i), p));
      if (d < bd) { bd = d; b = i; }
    }
    return b;
  };
  const socketOfV = (i: number) => sockets.findIndex((_, k) => inBox(pv(i), k, 0.01));
  // a plan top point to the socket corner or split vertex it stands for, and that corner's mesh vertex (its head, or
  // its foot at the socket's own depth)
  const cornerV = (p: Vec3, head: boolean, name: string): number => {
    const k = sockets.findIndex((_, i) => inBox(p, i, 0.1));
    if (k < 0) throw new Error(`notch ${name}: loop point (${p.map((x) => x.toFixed(2)).join(', ')}) is on no socket`);
    const l = loc(p, k);
    const z = head ? 0 : -depthOf(k);
    const snap = (x: number, h: number) => (Math.abs(x) > h - 0.2 ? Math.sign(x) * h : x);
    const sx = snap(l[0], half(k)[0]), sy = snap(l[1], half(k)[1]);
    const vi = nearestV(world([sx, sy, z], k), 0.06);
    if (vi < 0) throw new KeyNamedError(`notch ${name}: no mesh vertex at ${sockets[k].keyId} local (${sx.toFixed(2)}, ${sy.toFixed(2)}, ${z})`, [sockets[k].keyId]);
    return vi;
  };
  const boundary = () => {
    const dir = new Set<string>();
    for (let t = 0; t < T.length; t++) if (live[t]) for (let e = 0; e < 3; e++) dir.add(`${T[t][e]}>${T[t][(e + 1) % 3]}`);
    const bd = new Set<string>();
    for (const key of dir) { const [u, v] = key.split('>'); if (!dir.has(`${v}>${u}`)) bd.add(key); }
    return bd;
  };
  const orient = (t: CTri, bd: Set<string>): CTri => {
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3];
      if (bd.has(`${a}>${b}`)) return [t[0], t[2], t[1]];
      if (bd.has(`${b}>${a}`)) return t;
    }
    return t;
  };
  const areaOf = (t: CTri) => len3(cross(sub(pv(t[1]), pv(t[0])), sub(pv(t[2]), pv(t[0])))) / 2;

  const n = plan.loop.length;
  const LT = (k: number) => plan.top[plan.loop[((k % n) + n) % n]];
  const log: string[] = [];
  const warnings: string[] = [];
  const fills: FillRecord[] = [];
  for (const nt of notches) {
    const policy = notchPolicyOf(nt.verdict);
    if (!policy) continue;
    let a = nt.a, b = nt.b;
    if (policy === 'to-next-corner') { a = nt.reachA; b = nt.reachB; }
    if (b - a >= n) throw new Error(`notch ${nt.name}: the run to the next corners covers the whole loop`);
    const run: number[] = [];
    const below: number[] = [];
    for (let k = a; k <= b; k++) { run.push(cornerV(LT(k), true, nt.name)); below.push(cornerV(LT(k), false, nt.name)); }

    // `equal`: an arm as long as the step's chord (a notch's chord, or for a step, one corner and no chord, its jog),
    // capped by the shorter face; where it cuts the bounding face from the corner `run[cornerIdx]` toward the far end
    const arm = Math.min(nt.lenA, nt.lenB, nt.spanMm > 0 ? nt.spanMm : Infinity);
    const armPoint = (farIdx: number, cornerIdx: number, len: number): FillPoint | null => {
      if (len - arm <= capSnapMm) return null;
      const k = socketOfV(run[farIdx]);
      if (k < 0 || k !== socketOfV(run[cornerIdx])) { log.push(`notch ${nt.name}: the face to cut spans two sockets; its arm is kept whole`); return null; }
      const lf = loc(pv(run[farIdx]), k), lc = loc(pv(run[cornerIdx]), k);
      const f = arm / len;
      const at = (z: number): Vec3 => world([lc[0] + (lf[0] - lc[0]) * f, lc[1] + (lf[1] - lc[1]) * f, z], k);
      return { top: at(0), bot: at(-depthOf(k)) };
    };

    const owner = run.map(socketOfV);

    // ---- the faces along the run
    const removed = new Set<number>();
    for (let e = 0; e + 1 < run.length; e++) {
      const t0 = run[e], t1 = run[e + 1];
      const k0 = owner[e], k1 = owner[e + 1];
      if (k0 === k1 && k0 >= 0) {
        const l0 = loc(pv(t0), k0), l1 = loc(pv(t1), k0);
        const [hx] = half(k0), dk = depthOf(k0);
        const onX = Math.abs(Math.abs(l0[0]) - hx) < 0.02 && Math.abs(Math.abs(l1[0]) - hx) < 0.02 && Math.sign(l0[0]) === Math.sign(l1[0]);
        const ax = onX ? 0 : 1, ot = 1 - ax;
        const s = Math.sign(l0[ax]);
        const lo = Math.min(l0[ot], l1[ot]) - 0.02, hi = Math.max(l0[ot], l1[ot]) + 0.02;
        for (let t = 0; t < T.length; t++) {
          if (!live[t]) continue;
          if (T[t].every((v) => {
            const l = loc(pv(v), k0);
            return Math.abs(l[ax] - s * half(k0)[ax]) < 0.02 && l[ot] >= lo && l[ot] <= hi && l[2] <= 0.02 && l[2] >= -dk - 0.02;
          })) removed.add(t);
        }
      } else {
        const corners = [t0, t1, below[e], below[e + 1]];
        for (let t = 0; t < T.length; t++) {
          if (!live[t]) continue;
          if (T[t].every((v) => corners.some((c) => len3(sub(pv(v), pv(c))) < 0.02))) removed.add(t);
        }
      }
    }
    if (removed.size === 0) throw new Error(`notch ${nt.name}: no face found to remove`);
    for (const t of removed) live[t] = false;

    // ---- `equal`: cut the longer bounding face at the chord's length from its corner
    let startTop = run[0], startBot = below[0], endTop = run[run.length - 1], endBot = below[below.length - 1];
    let pointA: FillPoint | null = null, pointB: FillPoint | null = null;
    if (policy === 'equal') {
      const cut = (farIdx: number, cornerIdx: number, len: number): FillPoint & { t: number; b: number } | null => {
        const p = armPoint(farIdx, cornerIdx, len);
        if (!p) return null;
        const { top, bot } = p;
        const bd = boundary();
        const tv = splitBoundaryAt(top, run[farIdx], run[cornerIdx], bd);
        const bv = splitBoundaryAt(bot, below[farIdx], below[cornerIdx], bd);
        // the cut-off part of the face goes back as a strip between the far vertical and the cut
        const bd2 = boundary();
        const chainOf = (p0: number, p1: number) => onSegment(p0, p1, bd2);
        const faceTri = [...removed].find((t) => T[t].includes(run[farIdx]));
        if (faceTri === undefined) throw new Error(`notch ${nt.name}: no removed face at the cut's far end`);
        const unread = stripBetween(chainOf(run[farIdx], tv), chainOf(below[farIdx], bv), K[faceTri], bd2);
        if (unread) {
          const keys = [run[farIdx], run[cornerIdx]].map(socketOfV).filter((q) => q >= 0).map((q) => sockets[q].keyId);
          const line = `the notch ${nt.name}${keys.length ? ` at the keys ${[...new Set(keys)].join(' and ')}` : ''}: the cut's strip had ${unread} point${unread === 1 ? '' : 's'} with no position and was stitched across; the plate's web is pinched there`;
          warnings.push(line);
          log.push(line);
        }
        return { top: pv(tv), bot: pv(bv), t: tv, b: bv };
      };
      const ca = cut(0, 1, nt.lenA);
      if (ca) { pointA = { top: ca.top, bot: ca.bot }; startTop = ca.t; startBot = ca.b; }
      const cb = cut(run.length - 1, run.length - 2, nt.lenB);
      if (cb) { pointB = { top: cb.top, bot: cb.bot }; endTop = cb.t; endBot = cb.b; }
    }

    // ---- the opening, its two chains, the fans and the wall
    const bd = boundary();
    const next = new Map<number, number>();
    for (const key of bd) {
      const [u, v] = key.split('>').map(Number);
      if (next.has(u)) throw new Error(`notch ${nt.name}: the opening pinches at vertex ${u}`);
      next.set(u, v);
    }
    if (!next.has(startTop)) throw new Error(`notch ${nt.name}: the outer corner is not on the opening`);
    const loop = [startTop];
    for (let cur = next.get(startTop)!; cur !== startTop; cur = next.get(cur)!) {
      loop.push(cur);
      if (loop.length > next.size) throw new Error(`notch ${nt.name}: the opening does not close`);
    }
    if (loop.length !== next.size) throw new Error(`notch ${nt.name}: more than one opening (${next.size - loop.length} edges outside it)`);
    const isTop = (v: number) => {
      const k = socketOfV(v);
      return k >= 0 && loc(pv(v), k)[2] > -depthOf(k) / 2;
    };
    let k0 = -1;
    for (let k = 0; k < loop.length; k++) if (!isTop(loop[k]) && isTop(loop[(k + 1) % loop.length])) { k0 = k + 1; break; }
    const rot = [...loop.slice(k0), ...loop.slice(0, k0)];
    const top: number[] = [];
    const bot: number[] = [];
    for (const v of rot) (isTop(v) ? top : bot).push(v);
    bot.reverse();
    if (top.length < 3 || bot.length < 3) throw new Error(`notch ${nt.name}: chains ${top.length} top / ${bot.length} bottom`);
    const ends = new Set([top[0], top[top.length - 1]]);
    if (!ends.has(startTop) || !ends.has(endTop) || ![bot[0], bot[bot.length - 1]].includes(startBot) || ![bot[0], bot[bot.length - 1]].includes(endBot)) {
      throw new Error(`notch ${nt.name}: the opening's chains do not end at the run's verticals`);
    }
    let added = 0;
    const push = (t: CTri) => { T.push(orient(t, bd)); K.push('notchFill'); live.push(true); added++; };
    // the fans' apexes: the top from the lower end, the bottom from the higher end, so the triangle
    // along the wall's edge lies in the low column's plane and meets the wall obtusely
    const tn = top[top.length - 1], bn = bot[bot.length - 1];
    const lowFirst = pv(top[0])[2] <= pv(tn)[2];
    const topCap = capChain(top, !lowFirst);
    for (const t of topCap) push(t);
    for (const t of bottomCap(bot, lowFirst, orient([top[0], bot[0], bn], bd), bd)) push(t);
    push([top[0], bot[0], bn]);
    push([top[0], bn, tn]);
    fills.push({ name: nt.name, a, b, pointA, pointB });
    log.push(`filled ${nt.kind} ${nt.name} (${policy}): ${removed.size} face triangles removed, opening ${loop.length} vertices (top ${top.length}, bottom ${bot.length}), ${added} triangles added${[pointA ? 'A' : '', pointB ? 'B' : ''].filter(Boolean).map((f) => `, face ${f} cut to the arm`).join('')}`);
  }

  /** Puts a vertex at `p` on the opening's boundary edge on the segment p0-p1 that holds it (the live
   * triangle across that edge split in two), or returns the boundary vertex already there. */
  function splitBoundaryAt(p: Vec3, p0: number, p1: number, bd: Set<string>): number {
    for (const key of bd) {
      const [u, v] = key.split('>').map(Number);
      if (!onLine(u, p0, p1) || !onLine(v, p0, p1)) continue;
      const d = sub(pv(v), pv(u));
      const l2 = dot(d, d);
      const s = dot(sub(p, pv(u)), d) / (l2 || 1);
      if (s < -1e-6 || s > 1 + 1e-6) continue;
      if (s * Math.sqrt(l2) < 0.02) return u;
      if ((1 - s) * Math.sqrt(l2) < 0.02) return v;
      const m = addV(p);
      const ti = T.findIndex((t, i) => live[i] && [0, 1, 2].some((e) => t[e] === u && t[(e + 1) % 3] === v));
      if (ti < 0) throw new Error('notch: no live triangle on the edge to cut');
      const t = T[ti];
      const e = [0, 1, 2].find((q) => t[q] === u && t[(q + 1) % 3] === v)!;
      const w = t[(e + 2) % 3];
      T[ti] = [u, m, w];
      T.push([m, v, w]);
      K.push(K[ti]);
      live.push(true);
      return m;
    }
    throw new Error('notch: the cut is on no boundary edge of the opening');
  }
  function onLine(v: number, p0: number, p1: number): boolean {
    const d = sub(pv(p1), pv(p0));
    const c = cross(d, sub(pv(v), pv(p0)));
    return len3(c) / (len3(d) || 1) < 1e-3;
  }
  /** The boundary vertices on the segment p0-p1, in order from p0. */
  function onSegment(p0: number, p1: number, bd: Set<string>): number[] {
    const d = sub(pv(p1), pv(p0));
    const l2 = dot(d, d);
    const vs = new Set<number>();
    for (const key of bd) for (const v of key.split('>').map(Number)) {
      if (!onLine(v, p0, p1)) continue;
      const s = dot(sub(pv(v), pv(p0)), d) / (l2 || 1);
      if (s >= -1e-6 && s <= 1 + 1e-6) vs.add(v);
    }
    return [...vs].sort((x, y) => dot(sub(pv(x), pv(p0)), d) - dot(sub(pv(y), pv(p0)), d));
  }
  /** Stitches two chains running the same way with the shortest cross edge, facing out. A spent chain never decides and a
   * distance that is not a number (a point with no position) advances the other chain, so the walk always ends;
   * returns how many steps met such a distance. */
  function stripBetween(P: number[], Q: number[], kind: PlateFaceKind, bd: Set<string>): number {
    let i = 0, j = 0, unread = 0;
    while (i < P.length - 1 || j < Q.length - 1) {
      let advanceP: boolean;
      if (j >= Q.length - 1) advanceP = true;
      else if (i >= P.length - 1) advanceP = false;
      else {
        const dP = len3(sub(pv(P[i + 1]), pv(Q[j])));
        const dQ = len3(sub(pv(P[i]), pv(Q[j + 1])));
        if (Number.isNaN(dP) || Number.isNaN(dQ)) unread++;
        advanceP = dP <= dQ;
      }
      const t: CTri = advanceP ? [P[i], P[i + 1], Q[j]] : [P[i], Q[j + 1], Q[j]];
      if (advanceP) i++; else j++;
      T.push(orient(t, bd));
      K.push(kind);
      live.push(true);
    }
    return unread;
  }
  /** A chain closed by its chord, as triangles: a fan from the named end, else from the other end,
   * else an ear clip in plan; never a triangle lying flat along a straight run. */
  function capChain(ch: number[], fromEnd: boolean): CTri[] {
    const m = ch.length;
    const fan = (end: boolean): CTri[] => {
      const out: CTri[] = [];
      if (end) for (let i = 0; i + 2 < m; i++) out.push([ch[m - 1], ch[i], ch[i + 1]]);
      else for (let i = 1; i + 1 < m; i++) out.push([ch[0], ch[i], ch[i + 1]]);
      return out;
    };
    for (const end of [fromEnd, !fromEnd]) {
      const f = fan(end);
      if (f.every((t) => areaOf(t) > EPS_AREA)) return f;
    }
    return earClip(ch);
  }
  /**
   * The bottom cap, following the bottom: of the fans from
   * every vertex of the bottom polygon, the one whose triangle on the wall's bottom edge meets the
   * wall most openly (the reference's fan from the higher end left a 20-degree ridge there across
   * columns of different height). Degenerate or folded fans are not candidates; with none, the chain
   * is capped as the top is.
   */
  function bottomCap(ch: number[], fromEnd: boolean, wall: CTri, bd: Set<string>): CTri[] {
    const m = ch.length;
    const nrmOf = (t: CTri): Vec3 => { const c = cross(sub(pv(t[1]), pv(t[0])), sub(pv(t[2]), pv(t[0]))); const l = len3(c) || 1; return [c[0] / l, c[1] / l, c[2] / l]; };
    const nWall = nrmOf(wall);
    const e0 = ch[0], e1 = ch[m - 1];
    let best: CTri[] | null = null, bestDot = -Infinity;
    for (let i = 0; i < m; i++) {
      const fan: CTri[] = [];
      for (let j = 1; j + 1 < m; j++) fan.push([ch[i], ch[(i + j) % m], ch[(i + j + 1) % m]]);
      if (!fan.every((t) => areaOf(t) > EPS_AREA)) continue;
      const oriented = fan.map((t) => orient(t, bd));
      const ns = oriented.map(nrmOf);
      if (ns.some((q) => dot(q, ns[0]) < 0)) continue;
      const k = oriented.findIndex((t) => t.includes(e0) && t.includes(e1));
      if (k < 0) continue;
      const d = dot(nWall, ns[k]);
      if (d > bestDot + 1e-9) { bestDot = d; best = fan; }
    }
    return best ?? capChain(ch, fromEnd);
  }
  function earClip(ch: number[]): CTri[] {
    const idx = [...ch];
    const xy = (v: number): Vec2 => [V[3 * v], V[3 * v + 1]];
    const sgn = Math.sign(signedArea(idx.map(xy))) || 1;
    const cr = (o: number, a: number, b: number) => { const O = xy(o), A = xy(a), B = xy(b); return ((A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0])) * sgn; };
    const out: CTri[] = [];
    while (idx.length > 3) {
      let cut = -1;
      for (let i = 0; i < idx.length && cut < 0; i++) {
        const a = idx[(i - 1 + idx.length) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (cr(a, b, c) <= 1e-9) continue;
        const inside = idx.some((v) => v !== a && v !== b && v !== c && cr(a, b, v) >= 0 && cr(b, c, v) >= 0 && cr(c, a, v) >= 0);
        if (!inside) cut = i;
      }
      if (cut < 0) throw new Error('notch: the fill\'s cap cannot be triangulated');
      out.push([idx[(cut - 1 + idx.length) % idx.length], idx[cut], idx[(cut + 1) % idx.length]]);
      idx.splice(cut, 1);
    }
    out.push([idx[0], idx[1], idx[2]]);
    return out;
  }

  const tv: number[] = [];
  const outKinds: PlateFaceKind[] = [];
  for (let t = 0; t < T.length; t++) {
    if (!live[t]) continue;
    tv.push(...T[t]);
    outKinds.push(K[t]);
  }
  return { vertProperties: Float32Array.from(V), triVerts: Uint32Array.from(tv), kinds: outKinds, fills, log, warnings };
}

/**
 * The plan and the notches as the filled plate stands: each fill's cut points put on the loop (a new
 * plan point just past `a` or just before `b`, owned as its neighbour), and each filled notch's run
 * set to the wall it built (`a`, `b`) with every vertex between dropped (`first`, `last`), so the
 * walls read the perimeter the plate has.
 */
export function planAfterFill(plan: Plan, notches: Notch[], fills: FillRecord[]): { plan: Plan; notches: Notch[] } {
  const n = plan.loop.length;
  const w = (k: number) => ((k % n) + n) % n;
  const pts = [...plan.pts], top = [...plan.top], bot = [...plan.bot], grip = [...plan.grip], ownerOf = [...plan.ownerOf];
  // insertions after loop position p (wrapped), in the order they sit on the loop
  const after = new Map<number, number[]>();
  const put = (p: number, pt: FillPoint, like: number): number => {
    const i = pts.length;
    pts.push([pt.top[0], pt.top[1]]);
    top.push(pt.top);
    bot.push(pt.bot);
    grip.push(plan.grip[plan.loop[w(like)]]);
    ownerOf.push(plan.ownerOf[plan.loop[w(like)]]);
    after.set(w(p), [...(after.get(w(p)) ?? []), i]);
    return i;
  };
  const planIndexOf = new Map<string, number>();
  for (const f of fills) {
    if (f.pointA) planIndexOf.set(`${f.name}|A`, put(f.a, f.pointA, f.a));
    if (f.pointB) planIndexOf.set(`${f.name}|B`, put(f.b - 1, f.pointB, f.b));
  }
  const loop: number[] = [];
  const posOf = new Map<number, number>();
  for (let k = 0; k < n; k++) {
    posOf.set(plan.loop[k], loop.length);
    loop.push(plan.loop[k]);
    for (const i of after.get(k) ?? []) { posOf.set(i, loop.length); loop.push(i); }
  }
  const m = loop.length;
  const out = notches.map((nt) => {
    const f = fills.find((x) => x.name === nt.name);
    if (!f) {
      const a = posOf.get(plan.loop[w(nt.a)])!;
      const shift = (k: number) => a + ((posOf.get(plan.loop[w(k)])! - a) % m + m) % m;
      return { ...nt, a, first: shift(nt.first), last: shift(nt.last), b: shift(nt.b) };
    }
    const a = f.pointA ? posOf.get(planIndexOf.get(`${f.name}|A`)!)! : posOf.get(plan.loop[w(f.a)])!;
    const bRaw = f.pointB ? posOf.get(planIndexOf.get(`${f.name}|B`)!)! : posOf.get(plan.loop[w(f.b)])!;
    const b = a + ((bRaw - a) % m + m) % m;
    return { ...nt, a, first: a + 1, last: b - 1, b };
  });
  return { plan: { ...plan, pts, top, bot, grip, ownerOf, loop }, notches: out };
}
