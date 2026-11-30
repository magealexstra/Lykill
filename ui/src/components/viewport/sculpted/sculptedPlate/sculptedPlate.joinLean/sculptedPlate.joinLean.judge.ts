/**
 * sculptedPlate.joinLean.judge.ts -- the join lean itself (`judgeJoins`): the joins read off the drawn plan's web, each
 * side's end, the corner pushes, their caps, the one L and the search, and the rounds the joins lean in turn until they
 * settle. The method is told in `index.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { CTri, P2, Participant, Plan, PlateSocket, Soup } from '../sculptedPlate.types';
import * as THREE from 'three';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { SOCKET_WEB_MIN_MM } from '../../../shell/socketSolid/socketSolid.webMin';
import { webReadsShort } from '../../../validation/clearanceReading';
import { near } from '../sculptedPlate.soup';
import {
  TOP_CORNERS, axisOf, bandRoomMm, capRoomMm, cornerIndex, halfOf, leanFor, leanedAt, planRoomMm, sideCornerVerts,
  type SidePush,
} from '../sculptedPlate.lean';
import { SEARCH_AIM_MM, stepOf, hullWebMm, firstBad } from '../sculptedPlate.joinLean.step';
import {
  FOOT_PAST_TOP_MM, FOOT_ROUNDS_MAX, JOIN_ROUNDS_MAX, JOIN_SETTLED_MM, LIFTED_GAIN_MM, SEARCH_ROOM_MAX_MM, SEARCH_STEPS_MAX,
  SEARCH_STEP_MIN_MM, SEARCH_STEP_MM, SLOPE_STEP_MM,
  type CapKind, type CornerPush, type FaceSide, type JoinLean, type JoinPiece, type PointHome, type WebSide,
} from './sculptedPlate.joinLean.types';

const sideName = (f: FaceSide): string => `side${f.sign > 0 ? '+' : '-'}${'xy'[f.axis]}`;

const sideKey = (f: FaceSide): string => `${f.body}|${f.axis}|${f.sign}`;

/** A side of a piece's body, by its piece (an index into the pieces, the plan's participant order), body, axis and
 * sign: how a join's push names the side it pushes, and how the build names a kept notch's sides. */
export const joinSideKey = (piece: number, f: Pick<SidePush, 'body' | 'axis' | 'sign'>): string => `${piece}|${sideKey(f)}`;

const at3 = (S: Soup, v: number): THREE.Vector3 => new THREE.Vector3(S.V[3 * v], S.V[3 * v + 1], S.V[3 * v + 2]);

/**
 * The join lean, read on the plan drawn on the pieces placed with their own pairs and no join lean (`plan`, `parts` its
 * participants, which are the pieces in order; `corners` the pieces' own corner pushes). A CROSS-PIECE HULL is a kept
 * web triangle with corners on two pieces (or three: it counts in each pair's join). Each of its corners on a body
 * leans that body's sides it lies on (both sides at a box corner, the one side at a point along a side) whose outward
 * normal, in plan, points toward the hull's corners on the other piece: a side pushed out away from the other piece
 * would carry its corner out from under the web. A side inside its piece never leans (`JoinPiece.inner`), so nothing
 * changes inside a piece; nor does a side the notch walk keeps as a kept notch's face (`posed`, by `joinSideKey`). A
 * side's stretch the hulls meet (`WebSide.ends`) takes a push at each of its corners, at the head and at the foot
 * (`CornerPush`): out along its side's normal, or, where two of the join's leaning sides share the corner at that end,
 * along the plan line from it toward the other piece's hull corners it meets. A hull corner with no side that leans is
 * counted on the log. Each hull's web is `hullWebMm`, each hull corner where its box leaned by every push has it.
 *
 * Each join is judged with every other join's pushes held, in two stages. THE ONE L: each side leans the end, head or
 * foot, whose push thickens its thinnest hull the more at no push (`WebSide.head`), every such corner by ONE L, the
 * least that brings every hull of the join to `SOCKET_WEB_MIN_MM`, up to the least of those heads' caps and the widest
 * of their sockets' halves (`leanFor`). THE SEARCH, for a join the one L leaves short: every corner's push its own,
 * head and foot, each between 0 and its cap (`searchJoin`), from no push and from the one L's pushes, the thickest
 * thinnest hull of the three kept. The caps: a head's, the least of its sides' caps (its room before its top edge comes
 * over a lower socket it meets past that socket's switch flange, over its band or into its cap box, the rules of
 * `sculptedPlate.lean.ts`, read across the lower socket's side the head stands outside of) and its sides' room in plan
 * over every other body's top (`planRoomMm`, read without the join's own pushes as they stood: `capsOf`); a foot's,
 * its socket's widest half, and, for a foot whose top stands on the drawn plan's perimeter walk, the push at which it
 * would pass the perimeter's top edges at its top by more than `FOOT_PAST_TOP_MM` (each stage is run again with that
 * foot held there). The joins lean in turn, round after round, until a round moves no push (`JOIN_ROUNDS_MAX` rounds at most, then logged as unsettled, and the round whose thinnest
 * hull over every join is thickest kept). A join left short of the
 * web minimum is searched once more with every cap lifted (each push up to its box's width, no perimeter bound): what
 * that reaches, and the pushes it took past their caps, are what the bar names (`joinShortLines`).
 */
export function judgeJoins(
  pieces: JoinPiece[], plan: Plan, parts: Participant[], corners: Map<string, Vec3[]>, posed: Set<string>,
): JoinLean {
  const homes: PointHome[] = parts.flatMap((p, pi) => p.where.map((w) => ({ pi, body: w.body, local: w.local })));
  if (homes.length !== plan.pts.length || parts.length !== pieces.length) throw new Error(`join lean: ${homes.length} participant points for ${plan.pts.length} plan points, ${parts.length} participants for ${pieces.length} pieces`);
  const sockOf = (h: PointHome): PlateSocket => pieces[h.pi].socks[h.body];
  /** The sides of its body a point lies on that may lean: not inside its piece. */
  const sidesAt = (h: PointHome): FaceSide[] => {
    const tpl = sockOf(h).tpl;
    return ([0, 1] as const).flatMap((axis) => [-1, 1].filter((sign) => near(h.local[axis], sign * (axis === 0 ? tpl.halfX : tpl.halfY)))
      .map((sign): FaceSide => ({ body: h.body, axis, sign })))
      .filter((f) => !pieces[h.pi].inner.has(sideKey(f)));
  };
  const normal = (P: JoinPiece, f: FaceSide) => axisOf(P.socks[f.body], f.axis).multiplyScalar(f.sign);
  const nameOf = (i: number): string => {
    const h = homes[i];
    return `${sockOf(h).keyId} (${h.local[0].toFixed(2)}, ${h.local[1].toFixed(2)})`;
  };

  /** A body corner's key: its piece, body and x and y signs. */
  const cornerKey = (pi: number, body: number, sx: number, sy: number): string => `${pi}|${body}|${sx}|${sy}`;
  // ---- the joins: each pair of pieces the cross-piece hulls tie, its hulls, the sides they meet, and each corner of
  //      those sides' stretches with the other piece's hull corners it meets (`far`, in plan)
  interface Join { pi: number; qi: number; tris: CTri[]; sides: Map<string, WebSide>; loose: Set<number>; far: Map<string, P2[]> }
  const byPair = new Map<string, Join>();
  const asPosed = new Set<string>();
  for (const t of plan.webTris) {
    const ps = [...new Set(t.map((i) => homes[i].pi))].sort((a, b) => a - b);
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
      const pi = ps[a], qi = ps[b], key = `${pi}|${qi}`;
      if (!byPair.has(key)) byPair.set(key, { pi, qi, tris: [], sides: new Map(), loose: new Set(), far: new Map() });
      const jn = byPair.get(key)!;
      jn.tris.push(t);
      for (const i of t) {
        const h = homes[i];
        if (h.pi !== pi && h.pi !== qi) continue;
        const other = h.pi === pi ? qi : pi;
        // toward the other piece: a side whose outward normal, in plan, points to the hull's corners on the other piece;
        // a kept notch's face stands as posed
        const far = t.filter((j) => homes[j].pi === other).map((j) => plan.pts[j]);
        const to: P2 = [far.reduce((m, q) => m + q[0], 0) / far.length - plan.pts[i][0], far.reduce((m, q) => m + q[1], 0) / far.length - plan.pts[i][1]];
        const fs = sidesAt(h).filter((f) => {
          const n = normal(pieces[h.pi], f);
          return n.x * to[0] + n.y * to[1] > 0;
        }).filter((f) => {
          const k = joinSideKey(h.pi, f);
          if (posed.has(k)) asPosed.add(k);
          return !posed.has(k);
        });
        if (!fs.length) jn.loose.add(i);
        for (const f of fs) {
          const k = joinSideKey(h.pi, f);
          if (!jn.sides.has(k)) jn.sides.set(k, { pi: h.pi, f, meets: new Set(), ends: new Set(), tris: new Set(), head: null, slopes: [0, 0] });
          const ws = jn.sides.get(k)!;
          ws.tris.add(t);
          for (const j of t) if (homes[j].pi === other) ws.meets.add(homes[j].body);
          // the stretch: the corner the point stands at, or both where it stands between them (a side's face is one
          // quad, its corners its only vertices); each corner of it meets the hull's corners on the other piece
          const o = 1 - f.axis, tpl = sockOf(h).tpl;
          const ends = near(Math.abs(h.local[o]), o === 0 ? tpl.halfX : tpl.halfY) ? [Math.sign(h.local[o])] : [-1, 1];
          for (const e of ends) {
            ws.ends.add(e);
            const sg: [number, number] = [0, 0];
            sg[f.axis] = f.sign;
            sg[o] = e;
            const ck = cornerKey(h.pi, h.body, sg[0], sg[1]);
            if (!jn.far.has(ck)) jn.far.set(ck, []);
            jn.far.get(ck)!.push(...far);
          }
        }
      }
    }
  }
  const joined = [...byPair.values()];

  /** The join corner pushes on each body (by piece and body), and every corner push's L as the joins stand; both
   * filled once each side's end is read, below. */
  const pushesOn = new Map<string, CornerPush[]>();
  const Lc = new Map<CornerPush, number>();
  type Lof = (cp: CornerPush) => number;
  const current: Lof = (cp) => Lc.get(cp) ?? 0;
  /** Body `body` of piece `ri`'s eight corner pushes (`cornerIndex`) with every join corner pushed by `L` (and the
   * `extra` pushes, which are no join's): its own push, and each pushed corner taking, on each axis, the larger of that
   * push and its join push's part there (its L along its direction). */
  const cornersAt = (ri: number, body: number, L: Lof, extra: CornerPush[] = []): Vec3[] => {
    const c = (corners.get(pieces[ri].socks[body].keyId) ?? Array.from({ length: 8 }, (): Vec3 => [0, 0, 0])).map((p): Vec3 => [p[0], p[1], p[2]]);
    for (const cp of [...(pushesOn.get(`${ri}|${body}`) ?? []), ...extra.filter((x) => x.pi === ri && x.body === body)]) {
      const l = L(cp);
      if (!(l > 0)) continue;
      const p = c[cornerIndex(cp.sx, cp.sy, cp.head)];
      for (const a of [0, 1] as const) if (cp.u[a] !== 0) p[a] = Math.sign(cp.u[a]) * Math.max(Math.abs(p[a]), l * Math.abs(cp.u[a]));
    }
    return c;
  };
  /** Plan point `i`'s top (or the bottom corner under it), its box leaned by its corners `c`. */
  const pointAt = (i: number, top: boolean, c: Vec3[]): THREE.Vector3 => {
    const h = homes[i], s = sockOf(h);
    const q = leanedAt(s.tpl, c, [h.local[0], h.local[1], top ? 0 : -s.tpl.depth]);
    return new THREE.Vector3(q[0], q[1], q[2]).applyMatrix4(s.worldMatrix);
  };
  /** Hull `t`'s web with every join corner pushed by `L` (and the `extra` pushes). */
  const webAt = (t: CTri, L: Lof, extra: CornerPush[] = []): number => {
    const cs = t.map((i) => cornersAt(homes[i].pi, homes[i].body, L, extra));
    return hullWebMm(t.map((i, j) => pointAt(i, true, cs[j])), t.map((i, j) => pointAt(i, false, cs[j])));
  };
  const none: Lof = () => 0;
  /** `L` with join `k`'s pushes at 0. */
  const without = (k: number, L: Lof): Lof => (cp) => (cp.k === k ? 0 : L(cp));
  /** A side's stretch corners at its head or foot, each pushed along the side's own normal, for join `k`. */
  const stretchOf = (ws: WebSide, head: boolean, k: number): CornerPush[] => [...ws.ends].map((e) => {
    const sg: [number, number] = [0, 0], u: [number, number] = [0, 0];
    sg[ws.f.axis] = ws.f.sign;
    sg[1 - ws.f.axis] = e;
    u[ws.f.axis] = ws.f.sign;
    return { k, pi: ws.pi, body: ws.f.body, sx: sg[0], sy: sg[1], head, u, sides: [ws], one: ws.head === head };
  });

  // ---- the end by effect: each side's one-L end is the one (head or foot) whose push thickens its thinnest hull the
  //      more, read off that hull's thickness per mm of push at no push; a side neither end thickens takes none
  for (const jn of joined) for (const ws of jn.sides.values()) {
    const t0 = [...ws.tris].reduce((m, t) => {
      const w = webAt(t, none);
      return w < m.w ? { w, t } : m;
    }, { w: Infinity, t: [...ws.tris][0] });
    const slope = (head: boolean) => (webAt(t0.t, (cp) => (cp.k < 0 ? SLOPE_STEP_MM : 0), stretchOf(ws, head, -1)) - t0.w) / SLOPE_STEP_MM;
    ws.slopes = [slope(true), slope(false)];
    ws.head = Math.max(...ws.slopes) > 0 ? ws.slopes[0] >= ws.slopes[1] : null;
  }

  // ---- one push per corner and end: each leaning side's stretch corners at its head and at its foot; the corners of
  //      the ends the one L leans (`CornerPush.one`) and the others apart, and a corner two leaning sides of one join
  //      share at one end takes one push, along the plan line from the corner toward the centre of the other piece's
  //      hull corners it meets, read in the body's frame and kept on the sides' outward sides (where the line points
  //      into the body on one axis, the push takes nothing on that axis)
  const cornerPushes: CornerPush[] = [];
  const sharedOf: string[][] = joined.map(() => []);
  joined.forEach((jn, k) => {
    const byCorner = new Map<string, CornerPush[]>();
    for (const ws of jn.sides.values()) for (const head of [true, false]) for (const cp of stretchOf(ws, head, k)) {
      const key = `${cornerKey(cp.pi, cp.body, cp.sx, cp.sy)}|${head}|${cp.one}`;
      if (!byCorner.has(key)) byCorner.set(key, []);
      byCorner.get(key)!.push(cp);
    }
    for (const cps of byCorner.values()) {
      const cp = cps[0];
      if (cps.length === 1) { cornerPushes.push(cp); continue; }
      const s = pieces[cp.pi].socks[cp.body], tpl = s.tpl;
      const at = leanedAt(tpl, cornersAt(cp.pi, cp.body, none), [cp.sx * tpl.halfX, cp.sy * tpl.halfY, cp.head ? 0 : -tpl.depth]);
      const from = new THREE.Vector3(at[0], at[1], at[2]).applyMatrix4(s.worldMatrix);
      const far = jn.far.get(cornerKey(cp.pi, cp.body, cp.sx, cp.sy)) ?? [];
      const d: P2 = [far.reduce((m, q) => m + q[0], 0) / far.length - from.x, far.reduce((m, q) => m + q[1], 0) / far.length - from.y];
      // the plan line in the body's frame: the push (a, b) on its x and y moves the corner a X + b Y, read in plan
      const X = axisOf(s, 0), Y = axisOf(s, 1), det = X.x * Y.y - X.y * Y.x;
      const a = cp.sx * Math.max(0, cp.sx * (d[0] * Y.y - d[1] * Y.x) / det), b = cp.sy * Math.max(0, cp.sy * (X.x * d[1] - X.y * d[0]) / det);
      const l = Math.hypot(a, b);
      const u: [number, number] = l > 0 ? [a / l, b / l] : [cp.sx * Math.SQRT1_2, cp.sy * Math.SQRT1_2];
      cornerPushes.push({ ...cp, u, sides: cps.flatMap((c) => c.sides) });
      sharedOf[k].push(`${s.keyId} (${(cp.sx * tpl.halfX).toFixed(2)}, ${(cp.sy * tpl.halfY).toFixed(2)}) ${cp.head ? 'head' : 'foot'} along (${u[0].toFixed(2)}, ${u[1].toFixed(2)})${l > 0 ? '' : ', the line points into the body: along the diagonal'}`);
    }
  });
  for (const cp of cornerPushes) {
    const key = `${cp.pi}|${cp.body}`;
    if (!pushesOn.has(key)) pushesOn.set(key, []);
    pushesOn.get(key)!.push(cp);
    Lc.set(cp, 0);
  }

  /** A head side's caps but the plan's: against each lower socket it meets, read across the lower's side the head's
   * top edge (the template's) stands furthest outside of, as a pair's are (`sculptedPlate.lean.ts` rules 4). */
  const sideCapOf = (jn: Join, ws: WebSide): number => {
    const H = pieces[ws.pi].socks[ws.f.body];
    const Q = pieces[ws.pi === jn.pi ? jn.qi : jn.pi];
    const hh = halfOf(H);
    const edge = [-1, 1].map((e) => {
      const l = new THREE.Vector3();
      l.setComponent(ws.f.axis, ws.f.sign * (ws.f.axis === 0 ? hh.x : hh.y));
      l.setComponent(1 - ws.f.axis, e * (ws.f.axis === 0 ? hh.y : hh.x));
      return l.applyMatrix4(H.worldMatrix);
    });
    let cap = Infinity;
    for (const b of ws.meets) {
      const lower = Q.socks[b];
      const inv = new THREE.Matrix4().copy(lower.worldMatrix).invert();
      const m = edge[0].clone().add(edge[1]).multiplyScalar(0.5).applyMatrix4(inv);
      const hl = halfOf(lower);
      let il: 0 | 1 = 0, sl = 1, gap = -Infinity;
      for (const i of [0, 1] as const) for (const sg of [-1, 1]) {
        const out = sg * m.getComponent(i) - (i === 0 ? hl.x : hl.y);
        if (out > gap) { gap = out; il = i; sl = sg; }
      }
      gap = Math.max(0, gap);
      const half = il === 0 ? hl.x : hl.y;
      const spec = switchGeometrySpecOf(lower.switchType);
      cap = Math.min(cap, lower.blank ? gap + half : Math.min(
        gap + Math.max(0, half - (il === 0 ? spec.flangeWidthXMm : spec.flangeLengthYMm) / 2),
        bandRoomMm(lower, il, sl, H, ws.f.axis, ws.f.sign, hh),
        capRoomMm(lower, il, sl, H, ws.f.axis, ws.f.sign, hh),
      ));
    }
    return cap;
  };
  /** Body `body` of piece `ri`'s four top corners in plan, in `TOP_CORNERS` order, as its soup holds them with every
   * join head pushed by `L` on top of the push the corner already carries, but for axis `skip`'s. */
  const pushedTop = (ri: number, body: number, L: Lof, skip: 0 | 1 | null): P2[] => {
    const P = pieces[ri];
    const xm = sideCornerVerts(P.S, P.socks, body, 0, -1, true), xp = sideCornerVerts(P.S, P.socks, body, 0, 1, true);
    return [xm[0], xp[0], xp[1], xm[1]].map((v, k): P2 => {
      const p = at3(P.S, v);
      const heads = (pushesOn.get(`${ri}|${body}`) ?? []).filter((cp) => cp.head && cp.sx === TOP_CORNERS[k][0] && cp.sy === TOP_CORNERS[k][1]);
      for (const axis of [0, 1] as const) {
        if (axis === skip) continue;
        const l = Math.max(0, ...heads.map((cp) => L(cp) * Math.abs(cp.u[axis]))), had = Math.abs(P.S.lean?.get(v)?.[axis] ?? 0);
        if (l > had) p.addScaledVector(normal(P, { body, axis, sign: TOP_CORNERS[k][axis] }), l - had);
      }
      return [p.x, p.y];
    });
  };

  // ---- the foot bound: a foot whose top stands on the drawn plan's perimeter never passes in plan beyond the
  //      perimeter's top edges it hangs under (the lines from its top to the perimeter tops either side of it, read with
  //      every push in; past either at a convex corner of the walk, past both at a reflex one) by more than
  //      `FOOT_PAST_TOP_MM`, or than it stood past them with no push of its join
  const topOf = new Map<string, number>();
  homes.forEach((h, i) => {
    const tpl = sockOf(h).tpl;
    if (near(Math.abs(h.local[0]), tpl.halfX) && near(Math.abs(h.local[1]), tpl.halfY)) topOf.set(cornerKey(h.pi, h.body, Math.sign(h.local[0]), Math.sign(h.local[1])), i);
  });
  const onLoop = new Map(plan.loop.map((i, at) => [i, at] as const));
  /** How far plan point `i`'s foot stands past the perimeter's top edges at its top, mm (negative inside), every join
   * corner pushed by `L`. */
  const pastTop = (i: number, L: Lof): number => {
    const n = plan.loop.length, at = onLoop.get(i)!;
    const T = [plan.loop[(at + n - 1) % n], i, plan.loop[(at + 1) % n]].map((j) => pointAt(j, true, cornersAt(homes[j].pi, homes[j].body, L)));
    const foot = pointAt(i, false, cornersAt(homes[i].pi, homes[i].body, L));
    // the walk runs counter-clockwise: the plate is on each edge's left
    const past = (a: THREE.Vector3, b: THREE.Vector3): number => {
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
      return l > 0 ? -(dx * (foot.y - a.y) - dy * (foot.x - a.x)) / l : -Infinity;
    };
    const convex = (T[1].x - T[0].x) * (T[2].y - T[1].y) - (T[1].y - T[0].y) * (T[2].x - T[1].x) > 0;
    const e0 = past(T[0], T[1]), e1 = past(T[1], T[2]);
    return convex ? Math.max(e0, e1) : Math.min(e0, e1);
  };
  /** The plan point at a foot push's top where that top stands on the perimeter walk. */
  const loopTopOf = (cp: CornerPush): number | undefined => {
    const i = topOf.get(cornerKey(cp.pi, cp.body, cp.sx, cp.sy));
    return i !== undefined && onLoop.has(i) ? i : undefined;
  };

  /**
   * Join `k`'s pushes searched (every other push held as `Lc` has it), each in [0, `cap`], written into `Lc`. Each step:
   * every hull's web read as a line in the pushes (its slope along each push the hull moves, read forward where the push
   * has room and back at its cap), and the step within `room` of each push that raises the least of those lines the
   * most, up to the aim, with the least pushing (`stepOf`), or where that thins the thinnest hull, the best of its
   * pushes' parts alone; taken where the thinnest hull itself thickens, the room doubled, else the room halved, until
   * every hull reaches the aim or the room is under `SEARCH_STEP_MIN_MM`. Then each push is trimmed back to the least
   * that keeps the thinnest where the search brought it.
   */
  const searchJoin = (jn: Join, k: number, cap: (cp: CornerPush) => number): void => {
    const vars = cornerPushes.filter((cp) => cp.k === k);
    if (!vars.length) return;
    const on = vars.map((cp) => jn.tris.flatMap((t, h) => (t.some((i) => homes[i].pi === cp.pi && homes[i].body === cp.body) ? [h] : [])));
    const p = vars.map((cp) => Math.min(current(cp), cap(cp)));
    const lof = (q: number[]): Lof => {
      const m = new Map(vars.map((cp, i) => [cp, q[i]]));
      return (cp) => m.get(cp) ?? current(cp);
    };
    const websAt = (q: number[]) => jn.tris.map((t) => webAt(t, lof(q)));
    /** Hull webs `w` read again where push `i` takes `x`. */
    const moved = (w: number[], q: number[], i: number, x: number): number[] => {
      const r = q.slice();
      r[i] = x;
      const L = lof(r), out = w.slice();
      for (const h of on[i]) out[h] = webAt(jn.tris[h], L);
      return out;
    };
    let w = websAt(p);
    // a step is taken where it thickens the thinnest hull itself (read up to the aim), so a search run again from where
    // it stopped takes no step; a join at the web minimum already is not searched
    const least = (ws: number[]) => Math.min(SEARCH_AIM_MM, ...ws);
    let room = SEARCH_STEP_MM;
    for (let it = 0; it < SEARCH_STEPS_MAX && room >= SEARCH_STEP_MIN_MM && Math.min(...w) < (it === 0 ? SOCKET_WEB_MIN_MM : SEARCH_AIM_MM); it++) {
      const G = jn.tris.map(() => vars.map(() => 0));
      vars.forEach((cp, i) => {
        const x = p[i] + SLOPE_STEP_MM <= cap(cp) ? p[i] + SLOPE_STEP_MM : p[i] - SLOPE_STEP_MM;
        if (x < 0) return;
        const wx = moved(w, p, i, x);
        for (const h of on[i]) G[h][i] = (wx[h] - w[h]) / (x - p[i]);
      });
      const lo = p.map((x) => Math.max(-room, -x)), hi = p.map((x, i) => Math.min(room, cap(vars[i]) - x));
      const d = stepOf(w, G, lo, hi);
      const q = p.map((x, i) => Math.min(cap(vars[i]), Math.max(0, x + d[i])));
      let next = { q, w: websAt(q) };
      // a hull's web is not a line across every push: it falls off a cliff where a head nearing another top turns its
      // triangle over, so where the step as a whole does not thicken the thinnest hull, each push's part of it is tried
      // alone and the best taken, so one push into the cliff does not hold back the push that would thicken it
      if (!(least(next.w) > least(w) + 1e-7)) {
        q.forEach((x, i) => {
          if (x === p[i]) return;
          const wx = moved(w, p, i, x);
          if (least(wx) > least(next.w) + 1e-7) {
            const r = p.slice();
            r[i] = x;
            next = { q: r, w: wx };
          }
        });
      }
      if (least(next.w) > least(w) + 1e-7) {
        p.splice(0, p.length, ...next.q);
        w = next.w;
        room = Math.min(2 * room, SEARCH_ROOM_MAX_MM);
      } else room /= 2;
    }
    // the trim: the largest push first, each back down its own stretch of pushes that keep every hull it moves at the
    // thinnest the search reached (or the aim), to the least of that stretch (read down from the push, then bisected)
    const keep = Math.min(SEARCH_AIM_MM, Math.min(...w));
    for (const i of p.map((_, i) => i).sort((a, b) => p[b] - p[a])) {
      if (!(p[i] > 0)) continue;
      const pi = p[i];
      const short = (x: number) => on[i].some((h) => moved(w, p, i, x)[h] < keep);
      const s = firstBad((x) => short(pi - x), pi);
      const up = Number.isFinite(s) ? pi - s : 0;
      w = moved(w, p, i, up);
      p[i] = up;
    }
    vars.forEach((cp, i) => Lc.set(cp, p[i]));
  };

  // ---- the caps of a join's pushes: a head's, its sides' own and their room in plan over every other body's top; a
  //      foot's, its socket's widest half, and the perimeter's top edge. A join's caps never read its own pushes, so a
  //      round's pushes cannot shrink the next round's caps: a head's side is read where the join's pushes start (none of
  //      its own), and the other bodies' tops with every other join's heads pushed as they stand, so two heads of two
  //      joins pushed toward each other stop at touching. Within one join, its bodies with heads are read in turn (the
  //      bodies of the heads the one L leans first, then by piece and body), each over the tops of the join's bodies
  //      read before it pushed to their caps and of those after it as posed, so two heads of one join that lean toward
  //      each other share the room between them and cannot pass each other either
  const sideCaps = new Map(joined.flatMap((jn) => [...jn.sides.values()].map((ws) => [ws, sideCapOf(jn, ws)] as const)));
  const footBound = new Map<CornerPush, number>();
  const capsOf = (k: number): Map<CornerPush, { mm: number; kind: CapKind }> => {
    const out = new Map<CornerPush, { mm: number; kind: CapKind }>();
    const others = without(k, current);
    for (const cp of cornerPushes) {
      if (cp.k !== k || cp.head) continue;
      const h = halfOf(pieces[cp.pi].socks[cp.body]), reach = Math.max(h.x, h.y), bound = footBound.get(cp) ?? Infinity;
      out.set(cp, bound < reach ? { mm: bound, kind: 'perimeter' } : { mm: reach, kind: 'reach' });
    }
    const heads = cornerPushes.filter((cp) => cp.k === k && cp.head);
    const bodies = [...new Map(heads.map((cp) => [`${cp.pi}|${cp.body}`, { pi: cp.pi, body: cp.body, one: heads.some((c) => c.one && c.pi === cp.pi && c.body === cp.body) }])).values()]
      .sort((a, b) => Number(b.one) - Number(a.one) || a.pi - b.pi || a.body - b.body);
    /** The join's heads on the bodies read so far at their caps, each no further than its box's width (the most a
     * push takes, `lifted`). */
    const atCap = new Map<CornerPush, number>();
    const read: Lof = (cp) => (cp.k === k ? atCap.get(cp) ?? 0 : current(cp));
    for (const { pi, body } of bodies) {
      const tops = pieces.map((P, ri) => P.bodies.map((b) => pushedTop(ri, b, read, null)));
      const room = new Map<WebSide, number>();
      const here = heads.filter((cp) => cp.pi === pi && cp.body === body);
      for (const cp of here) {
        let mm = Infinity;
        for (const ws of cp.sides) {
          if (!room.has(ws)) {
            const P = pieces[ws.pi];
            const mine = pushedTop(ws.pi, ws.f.body, others, ws.f.axis);
            const head = TOP_CORNERS.flatMap((c, j) => (c[ws.f.axis] === ws.f.sign ? [mine[j]] : []));
            const rest = tops.flatMap((fp, ri) => fp.filter((_, j) => !(ri === ws.pi && P.bodies[j] === ws.f.body)));
            room.set(ws, Math.min(sideCaps.get(ws)!, planRoomMm(head[0], head[1], normal(P, ws.f), rest)));
          }
          mm = Math.min(mm, room.get(ws)!);
        }
        out.set(cp, { mm, kind: 'room' });
      }
      const h = halfOf(pieces[pi].socks[body]), width = 2 * Math.max(h.x, h.y);
      for (const cp of here) atCap.set(cp, Math.min(out.get(cp)!.mm, width));
    }
    return out;
  };

  /**
   * Join `k` judged with every other join's pushes held: searched up to its caps, then, while a foot on the perimeter
   * walk passes its top edges further than `FOOT_PAST_TOP_MM` (or than it stood with no push of the join), that foot
   * held at the push where it does not and the join searched again. Returns each foot the bound held, and each foot
   * left past its bound with no push of its own.
   */
  const judgeOne = (jn: Join, k: number): { stops: string[]; past: string[]; caps: Map<CornerPush, { mm: number; kind: CapKind }> } => {
    const feet = cornerPushes.flatMap((cp) => {
      const i = cp.k === k && !cp.head ? loopTopOf(cp) : undefined;
      return i === undefined ? [] : [{ cp, i }];
    });
    for (const { cp } of feet) footBound.delete(cp);
    const allowed = feet.map(({ i }) => Math.max(FOOT_PAST_TOP_MM, pastTop(i, without(k, current))));
    /** Each foot past its bound held at the push where it is not (`footBound`); whether one was. */
    const holdFeet = (): boolean => {
      let held = false;
      feet.forEach(({ cp, i }, f) => {
        if (!(pastTop(i, current) > allowed[f] + 1e-6)) return;
        const L = current(cp);
        const s = firstBad((x) => pastTop(i, (c) => (c === cp ? x : current(c))) > allowed[f], L);
        const at = Number.isFinite(s) ? s : L;
        if (at < L - JOIN_SETTLED_MM) { footBound.set(cp, at); Lc.set(cp, at); held = true; }
      });
      return held;
    };
    const mine = cornerPushes.filter((cp) => cp.k === k);
    const webNow = () => Math.min(...jn.tris.map((t) => webAt(t, current)));
    // the first stage: each side's end that thickens its thinnest hull (`WebSide.head`), every one by ONE L, the least
    // that brings the join's hulls to the web minimum, up to the least of those heads' caps and the widest of their
    // sockets' halves (each foot no further than its bound)
    const chosen = new Set(mine.filter((cp) => cp.one));
    let caps = capsOf(k);
    for (let round = 0; round < FOOT_ROUNDS_MAX; round++) {
      const cap = Math.min(...[...chosen].filter((cp) => cp.head).map((cp) => caps.get(cp)!.mm),
        Math.max(0, ...[...chosen].map((cp) => { const h = halfOf(pieces[cp.pi].socks[cp.body]); return Math.max(h.x, h.y); })));
      const set = (x: number) => { for (const cp of mine) Lc.set(cp, chosen.has(cp) ? Math.min(x, footBound.get(cp) ?? Infinity) : 0); };
      const web = (x: number) => { set(x); return webNow(); };
      set(!chosen.size || web(0) >= SOCKET_WEB_MIN_MM ? 0 : leanFor(web, cap, SOCKET_WEB_MIN_MM));
      if (!holdFeet()) break;
      caps = capsOf(k);
    }
    // the second stage, for a join the one L leaves short: every push its own (`searchJoin`), searched from no push and
    // from the one L's pushes (a search keeps to the pushes near its start, and the one L's head on a lower side can
    // thin the next hull); the thickest thinnest hull of the three kept, the one L's unless another passes it
    if (mine.length && webNow() < SOCKET_WEB_MIN_MM) {
      const state = () => ({ L: new Map(mine.map((cp) => [cp, current(cp)])), bound: new Map(feet.flatMap(({ cp }) => (footBound.has(cp) ? [[cp, footBound.get(cp)!] as const] : []))), mm: webNow() });
      const put = (s: ReturnType<typeof state>) => {
        for (const [cp, L] of s.L) Lc.set(cp, L);
        for (const { cp } of feet) footBound.delete(cp);
        for (const [cp, b] of s.bound) footBound.set(cp, b);
      };
      const one = state();
      let best = one;
      for (const from of [null, one]) {
        put(from ?? { L: new Map(mine.map((cp) => [cp, 0])), bound: new Map(), mm: 0 });
        caps = capsOf(k);
        for (let round = 0; round < FOOT_ROUNDS_MAX; round++) {
          searchJoin(jn, k, (cp) => caps.get(cp)!.mm);
          if (!holdFeet()) break;
          caps = capsOf(k);
        }
        const s = state();
        if (s.mm > best.mm + (best === one ? LIFTED_GAIN_MM : 0)) best = s;
      }
      put(best);
      caps = capsOf(k);
    }
    const stops = feet.flatMap(({ cp, i }) => (footBound.has(cp) ? [`${nameOf(i)} foot stopped at ${footBound.get(cp)!.toFixed(3)} mm`] : []));
    const past = feet.flatMap(({ i }, f) => (pastTop(i, current) > allowed[f] + 1e-6 ? [nameOf(i)] : []));
    return { stops, past, caps };
  };

  // ---- the joins lean in turn, each judged with every other join's pushes in, round after round until no push moves.
  //      Rounds that never settle can swing between push sets, so the round kept then is the one whose thinnest hull
  //      over every join is thickest (the first such), with its pushes, its feet's bounds and its verdicts: the
  //      outcome does not hang on which round the count stops on
  let verdict = joined.map((): ReturnType<typeof judgeOne> => ({ stops: [], past: [], caps: new Map() }));
  const leastWeb = (): number => Math.min(...joined.map((jn) => Math.min(...jn.tris.map((t) => webAt(t, current)))));
  let best: { round: number; mm: number; L: Map<CornerPush, number>; bound: Map<CornerPush, number>; verdict: typeof verdict } | null = null;
  let rounds = 0, settled = false;
  while (!settled && rounds < JOIN_ROUNDS_MAX) {
    rounds++;
    settled = true;
    joined.forEach((jn, k) => {
      const mine = cornerPushes.filter((cp) => cp.k === k), before = mine.map(current);
      verdict[k] = judgeOne(jn, k);
      if (mine.some((cp, i) => Math.abs(current(cp) - before[i]) > JOIN_SETTLED_MM)) settled = false;
    });
    const mm = leastWeb();
    if (!best || mm > best.mm) best = { round: rounds, mm, L: new Map(Lc), bound: new Map(footBound), verdict: [...verdict] };
  }
  const kept = !settled && best ? { round: best.round, mm: best.mm } : null;
  if (!settled && best) {
    Lc.clear();
    for (const [cp, L] of best.L) Lc.set(cp, L);
    footBound.clear();
    for (const [cp, b] of best.bound) footBound.set(cp, b);
    verdict = best.verdict;
  }

  const thinnest = (jn: Join, L: Lof) => jn.tris.reduce((m, t) => {
    const w = webAt(t, L);
    return w < m.w ? { w, t } : m;
  }, { w: Infinity, t: jn.tris[0] });
  /** A join left short of the web minimum searched once more with every cap lifted (each push up to its box's width, no
   * perimeter bound), from where it stands and from no push, the better kept: the thinnest hull that reaches, and each
   * push it took past its cap where it reaches further than the capped pushes. `Lc` is left as it was. */
  const lifted = (jn: Join, k: number): { freeMm: number; held: string[]; heldKeyIds: string[] } => {
    const kept = new Map(Lc);
    const width = (cp: CornerPush) => { const h = halfOf(pieces[cp.pi].socks[cp.body]); return 2 * Math.max(h.x, h.y); };
    searchJoin(jn, k, width);
    const warm = new Map(Lc), warmMm = thinnest(jn, current).w;
    for (const cp of cornerPushes) if (cp.k === k) Lc.set(cp, 0);
    searchJoin(jn, k, width);
    if (warmMm > thinnest(jn, current).w) for (const [cp, L] of warm) Lc.set(cp, L);
    const freeMm = thinnest(jn, current).w;
    const caps = verdict[k].caps;
    const heldPushes = freeMm > thinnest(jn, (cp) => kept.get(cp) ?? 0).w + LIFTED_GAIN_MM ? cornerPushes.flatMap((cp) => {
      const c = caps.get(cp);
      if (cp.k !== k || !c || !(current(cp) > c.mm + LIFTED_GAIN_MM)) return [];
      const s = pieces[cp.pi].socks[cp.body], what = c.kind === 'room' ? 'its room' : c.kind === 'reach' ? 'its reach' : 'the perimeter\'s top edge';
      return [{ keyId: s.keyId, text: `${s.keyId} (${(cp.sx * s.tpl.halfX).toFixed(0)}, ${(cp.sy * s.tpl.halfY).toFixed(0)}) ${cp.head ? 'head' : 'foot'} at ${c.mm.toFixed(2)} mm (${what})` }];
    }) : [];
    for (const [cp, L] of kept) Lc.set(cp, L);
    return { freeMm, held: heldPushes.map((push) => push.text), heldKeyIds: [...new Set(heldPushes.map((push) => push.keyId))] };
  };

  // each corner's push as the soups take it: one side push a pushed axis, by its part of L, on that corner alone
  const out: JoinLean = { pushes: pieces.map(() => []), joins: [], leaned: false, asPosed: [...asPosed], rounds, settled, kept };
  for (const cp of cornerPushes) {
    const L = current(cp);
    if (!(L > 0)) continue;
    out.leaned = true;
    for (const axis of [0, 1] as const) {
      if (cp.u[axis] === 0) continue;
      out.pushes[cp.pi].push({ body: cp.body, axis, sign: Math.sign(cp.u[axis]), head: cp.head, L: L * Math.abs(cp.u[axis]), end: axis === 0 ? cp.sy : cp.sx });
    }
  }
  joined.forEach((jn, k) => {
    const { stops, past } = verdict[k];
    const others = thinnest(jn, without(k, current));
    const leaned = thinnest(jn, current);
    const mine = cornerPushes.filter((cp) => cp.k === k);
    out.joins.push({
      p: pieces[jn.pi].name, q: pieces[jn.qi].name, hulls: jn.tris.length,
      sides: [...jn.sides.values()].map((ws) => {
        const o = 'xy'[1 - ws.f.axis], end = ws.ends.size === 1 ? ` (its ${[...ws.ends][0] > 0 ? '+' : '-'}${o} corner)` : '';
        const of = (head: boolean) => Math.max(0, ...mine.filter((cp) => cp.head === head && cp.sides.includes(ws)).map(current));
        const which = ws.head === null ? 'neither' : ws.head ? 'head' : 'foot';
        return `${pieces[ws.pi].socks[ws.f.body].keyId} ${sideName(ws.f)} ${which} (slopes ${ws.slopes[0].toFixed(2)}, ${ws.slopes[1].toFixed(2)} a mm; pushed head ${of(true).toFixed(3)}, foot ${of(false).toFixed(3)})${end}`;
      }),
      shared: sharedOf[k], stops, past,
      loose: jn.loose.size, unleanedMm: thinnest(jn, none).w, othersMm: others.w, thinnest: others.t.map(nameOf).join(', '),
      leanMm: Math.max(0, ...mine.map(current)), leanedMm: leaned.w, leanedThinnest: leaned.t.map(nameOf).join(', '),
      leanedKeyIds: [...new Set(leaned.t.map((i) => sockOf(homes[i]).keyId))],
      short: webReadsShort(leaned.w) ? lifted(jn, k) : null,
    });
  });
  return out;
}
