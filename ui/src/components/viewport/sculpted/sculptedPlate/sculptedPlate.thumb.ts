/**
 * sculptedPlate.thumb.ts -- the thumb: the block lofted from the map's `loft` keys, plan-and-lift
 * with the block, the `web` keys and the matrix as participants, and the one union on the board.
 *
 * The triangle rule: a triangle between participants is a web triangle; a same-owner triangle inside its
 * owner's outline is a hole; outside it (in a dent of the outline) it is a fill, let in while a web
 * triangle is beside it, directly or through other fills. Boundary web edges over `maxSpanMm` are
 * peeled wherever they run, the thumb's join included (a thumb cluster with no side facing the matrix within the limit
 * is named for the bar, `sculptedPlate.thumb.join.ts`), and a boundary web triangle hanging behind the body side it stands on, and a sliver,
 * web or fill, lying along one outer side of one run (a matrix column, a thumb row, a lone piece; `runSliverMm`,
 * `sculptedPlate.planMend.ts`); and flaps hanging from a pinched vertex are peeled. THE PEEL READS THE PLAN: a side is the line between two tops, a corner is
 * its top, and no bottom corner enters any of its tests. A hull whose bottom corners stand out past a side (a leaned
 * foot, a tilted part's) is the walls' business after the union, the plumb's, never the plan's. A boundary still not one simple loop after that (a pinch no flap hangs from,
 * a hole, a piece apart) is mended with triangles that hold the same rules, the long-span limit among them while
 * anything within it closes the plan (`sculptedPlate.planMend.ts`): the plan names each mend, and each web triangle
 * left past the limit.
 *
 * Each plan point carries its top, the bottom corner under it and the grip its hull reads (`sculptedPlate.webHull.ts`
 * builds the hulls), and a boundary web triangle whose hull would be thinner than `webMinWidthMm` is peeled as a fin,
 * as is one whose corners (its tops and bottoms) would stand over the top of a socket it joins, inside its footprint
 * or in its cap's sweep (`standsOverSocket`). A grip that alone would bring a hull over a top is held under it or not
 * taken by the hull (`sculptedPlate.webHull.ts`), so the plan reads the corners only; but a boundary web triangle
 * rising from a socket's own side steeper than its grips reach is a fin over the top's edge, closing to nothing at the
 * side's end on the outline, and is peeled (`finOverTop`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import cdt2d from 'cdt2d';
import type { Manifold, ManifoldToplevel, Vec2, Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { insideLoop, signedArea } from '../../shell/outline2d';
import { cross, dot, edgeKey, near, nrm, placeBodies, soupTopOutline, sub, sv, v3, hullWidth, f32 } from './sculptedPlate.soup';
import { loftPair } from './sculptedPlate.loft';
import { leanSockets, thumbLeanPairs, type LeanPairRecord, type SidePush } from './sculptedPlate.lean';
import { chainSides, joinColumns } from './sculptedPlate.zipper';
import { capStrikeBoxOf } from '../../shell/shellChecks/shellChecks.capStrike';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { boundaryLoops, runSliverMm, RUN_SLIVER_MM, indexCdt, loopArea, loopFill, pinchGap, pinchLines, type CdtIndex } from './sculptedPlate.planMend';
import type {
  CTri,
  P2,
  Participant,
  Plan,
  PlateSocket,
  SculptedPlateParams,
  Soup,
  ThumbPlan,
} from './sculptedPlate.types';
import { thumbReach } from './sculptedPlate.thumb.join';
import { KeyNamedError } from '../../validation/keyNamedError';

// =============================================================================
// The block
// =============================================================================

/** The thumb block's soup placed and leaned, not lofted: the map's loft keys placed and leaned by the block's own
 * pairs and by the block's sides the join lean pushes (`joins`, from `judgeJoins`). `socks` are the block's own
 * sockets (the thumb plan's `loftKeys` order); `inner` the sides inside the block (`body|axis|sign`): its pairs' facing
 * sides and the sides each zipper joins its rows' facing stretches by (`joinRuns`, `chainSides`). */
export function placeBlockSoup(
  thumbs: PlateSocket[],
  tm: ThumbPlan,
  joins: SidePush[] = [],
): { S: Soup; socks: PlateSocket[]; corners: Map<string, Vec3[]>; inner: Set<string>; leanPairs: LeanPairRecord[]; log: string[] } {
  const socks = tm.loftKeys.map((i) => thumbs[i]);
  const li = new Map(tm.loftKeys.map((gi, k) => [gi, k]));
  const S = placeBodies(socks);
  const lean = leanSockets(S, socks, thumbLeanPairs(tm, li, socks), joins);
  const inner = new Set(lean.paired);
  const i = tm.joinAxis === 'x' ? 0 : 1;
  for (const [runA, runB] of tm.joinRuns) {
    const A = runA.map((g) => li.get(g)!), B = runB.map((g) => li.get(g)!);
    const { sA, sB } = chainSides(socks, A, B, tm.joinAxis);
    for (const a of A) inner.add(`${a}|${i}|${sA}`);
    for (const b of B) inner.add(`${b}|${i}|${sB}`);
  }
  return { S, socks, corners: lean.corners, inner, leanPairs: lean.pairs, log: lean.log.map((l) => l.replace(/^lean/, 'lean (thumb)')) };
}

/** The placed block (`placeBlockSoup`) lofted: each row lofted on the row axis with the shorter-diagonal split, each
 * zipper joining its two rows' facing stretches (`joinRuns`) on the other axis. Returns the log and the lines for the
 * bar. */
export function loftBlockSoup(
  S: Soup,
  socks: PlateSocket[],
  tm: ThumbPlan,
  params: Pick<SculptedPlateParams, 'thumbZipper' | 'capEndClosure' | 'capSnapMm'>,
): { log: string[]; warnings: string[] } {
  const li = new Map(tm.loftKeys.map((gi, k) => [gi, k]));
  const log: string[] = [];
  const warnings: string[] = [];
  for (const ch of tm.chains) {
    for (let k = 0; k + 1 < ch.length; k++) {
      const r = loftPair(S, socks, li.get(ch[k])!, li.get(ch[k + 1])!, tm.chainAxis, 'shorter');
      log.push(`row loft ${socks[li.get(ch[k])!].keyId} ${r.faceA} <-> ${socks[li.get(ch[k + 1])!].keyId} ${r.faceB} (shorter-diagonal split); corner matching ${r.matches}`);
    }
  }
  tm.joinRuns.forEach(([runA, runB], k) => {
    // The piece the zipper attaches is run B's whole row, not the facing stretch alone: a row longer than its run
    // (redox: three keys under two) keeps its own loft to the key past the run, which is no part of the opening.
    const rowB = tm.chains.find((ch) => runB.every((i) => ch.includes(i))) ?? runB;
    const r = joinColumns(S, socks, runA.map((i) => li.get(i)!), runB.map((i) => li.get(i)!), {
      label: `thumb ${k}`, axis: tm.joinAxis, rule: params.thumbZipper, cap: params.capEndClosure, capSnapMm: params.capSnapMm,
      piece: rowB.map((i) => li.get(i)!),
    });
    log.push(r.log);
    warnings.push(...r.warnings);
  });
  return { log, warnings };
}

// =============================================================================
// Participants
// =============================================================================

const centreOf = (pts: P2[]): P2 => [
  pts.reduce((a, p) => a + p[0], 0) / pts.length,
  pts.reduce((a, p) => a + p[1], 0) / pts.length,
];

/** A loop of top points as plan points, CCW: each vertex exactly as the body holds it (float32, the
 * precision the body's mesh was built in), its bottom from `bots`, its grip from `grips`, its owner
 * the nearest socket. The hulls stand exactly on the bodies they join, so the union leaves no
 * seam slivers (a loop inset or dropped by a hair has the union cut every hull face against the body
 * face it nearly touches). */
function planFromLoop(loopPts: Vec3[], bots: Vec3[], grips: Vec3[], sockets: SocketCriticalPoints3D[]): Plan {
  const area = planAreaOf(loopPts);
  const ccw = <T>(xs: T[]): T[] => (area < 0 ? [...xs].reverse() : [...xs]);
  const top = ccw(loopPts).map(f32);
  const bot = ccw(bots).map(f32);
  const grip = ccw(grips);
  const ownerOf = top.map((p) => nearestSocket(p, sockets));
  const pts = top.map((t): P2 => [t[0], t[1]]);
  return { pts, top, bot, grip, ownerOf, webTris: [], holeTris: [], loop: Array.from({ length: top.length }, (_, i) => i), peeled: 0, maxWebEdgeMm: 0, notchFills: 0 };
}

/** A loop's signed area in plan (positive CCW). */
const planAreaOf = (loopPts: Vec3[]): number => signedArea(loopPts.map((p): Vec2 => [p[0], p[1]]));

/** The index of the socket whose world position is nearest `c`. */
function nearestSocket(c: Vec3, sockets: SocketCriticalPoints3D[]): number {
  let b = 0;
  let bd = Infinity;
  for (let i = 0; i < sockets.length; i++) {
    const w = sockets[i].worldPosition;
    const d = (c[0] - w.x) ** 2 + (c[1] - w.y) ** 2 + (c[2] - w.z) ** 2;
    if (d < bd) { bd = d; b = i; }
  }
  return b;
}

/** The grip under a point on a socket's box (local x at +-`halfX` or y at +-`halfY`, z 0): `d` in from each box
 * face it is on, at half the depth (`z`, local, where given: 0 is the grip's place on the top face), inside the
 * socket's ring; `slide` pulls it that much further in along local x and y (`heldGrip`, `sculptedPlate.webHull.ts`). */
export function gripOf(s: PlateSocket, local: Vec3, d: number, slide: readonly [number, number] = [0, 0], z = -s.tpl.depth / 2): Vec3 {
  const tpl = s.tpl;
  const pull = (x: number, k: 0 | 1) => (Math.abs(Math.abs(x) - (k === 0 ? tpl.halfX : tpl.halfY)) <= 1e-3 ? x - Math.sign(x) * (d + slide[k]) : x);
  return v3(new THREE.Vector3(pull(local[0], 0), pull(local[1], 1), z).applyMatrix4(s.worldMatrix));
}

/** The outline with each vertex that stands on its predecessor's plan point dropped: two bodies' corners
 * that meet (two Square the Top bars the lean closed to no gap) are two soup vertices at one point, and a plan point
 * given twice leaves the triangulation a slit from that point into the plate. The first of the run is kept. */
function oneVertexPerPlace<T extends { loop: Vec3[]; bots: Vec3[]; where: { body: number; local: Vec3 }[] }>(tl: T): T {
  const n = tl.loop.length;
  const same = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1]) < SAME_PLAN_POINT_MM;
  const keep = tl.loop.map((p, k) => k === 0 || !same(p, tl.loop[k - 1]));
  if (n > 1 && keep[n - 1] && same(tl.loop[n - 1], tl.loop[0])) keep[n - 1] = false;
  if (keep.every(Boolean)) return tl;
  return { ...tl, loop: tl.loop.filter((_, k) => keep[k]), bots: tl.bots.filter((_, k) => keep[k]), where: tl.where.filter((_, k) => keep[k]) };
}

/** A lofted body (matrix or block) as a participant: its tag-based top outline with the true bottom
 * corners, exactly as its mesh holds them. */
export function soupParticipant(
  S: Soup,
  socks: PlateSocket[],
  keyId: string,
  isThumb: boolean,
  params: Pick<SculptedPlateParams, 'webGripMm'>,
): { part: Participant; loops: number; pinches: number } {
  const tl = oneVertexPerPlace(soupTopOutline(S, socks));
  const grips = tl.where.map((w) => gripOf(socks[w.body], w.local, params.webGripMm));
  const mp = planFromLoop(tl.loop, tl.bots, grips, socks);
  const where = planAreaOf(tl.loop) < 0 ? [...tl.where].reverse() : tl.where;
  return { part: { keyId, isThumb, pts2d: mp.pts, top: mp.top, bot: mp.bot, grip: mp.grip, where, bodies: socks, centre: centreOf(mp.pts) }, loops: tl.loops, pinches: tl.pinches };
}

/** The lone web pieces as participants (the thumb rule's web keys and the "neither" sockets, a part as a key), off
 * their placed and leaned bodies `W` (`placeBodies(web)`, body `k` is `web[k]`): each body's four top corners as the
 * soup holds them, each over the bottom corner under it, so its hulls sit exactly on the body. The plan reads top
 * vertices only: no bottom corner is ever a plan point. */
export function webParticipants(W: Soup, web: PlateSocket[], params: Pick<SculptedPlateParams, 'webGripMm'>): Participant[] {
  const box: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return web.map((s, k) => {
    const tpl = s.tpl;
    const corner = (x: number, y: number, z: number): number => {
      const li = tpl.localV.findIndex((l) => near(l[0], x) && near(l[1], y) && near(l[2], z));
      if (li < 0) throw new KeyNamedError(`web key ${s.keyId}: its template has no corner at (${x}, ${y}, ${z})`, [s.keyId]);
      return li;
    };
    const at = (li: number): Vec3 => f32(sv(W, W.base[k] + li));
    const tops = box.map(([x, y]) => corner(x * tpl.halfX, y * tpl.halfY, 0));
    const bots = box.map(([x, y]) => corner(x * tpl.halfX, y * tpl.halfY, -tpl.depth));
    const top = tops.map(at);
    return {
      keyId: s.keyId,
      isThumb: s.isThumb,
      pts2d: top.map((p): P2 => [p[0], p[1]]),
      top,
      bot: bots.map(at),
      grip: tops.map((li) => gripOf(s, tpl.localV[li], params.webGripMm)),
      where: tops.map((li) => ({ body: k, local: tpl.localV[li] })),
      bodies: web,
      centre: [s.worldPosition.x, s.worldPosition.y] as P2,
    };
  });
}

// =============================================================================
// Plan-and-lift
// =============================================================================

/** The plan's points, one per participant outline point in the participants' order: the XY point pulled `shrinkMm`
 * toward its participant's centre, with the point's top, bottom and grip corners, its participant (`ownerOf`) and its
 * body among that participant's own (`bodyOf`); `bases` is each participant's first point. */
export function planPoints(parts: Participant[], shrinkMm: number): {
  pts: P2[]; top: Vec3[]; bot: Vec3[]; grip: Vec3[]; ownerOf: number[]; bodyOf: number[]; bases: number[];
} {
  const pts: P2[] = [], top: Vec3[] = [], bot: Vec3[] = [], grip: Vec3[] = [];
  const ownerOf: number[] = [], bodyOf: number[] = [], bases: number[] = [];
  parts.forEach((p, pi) => {
    bases.push(pts.length);
    p.pts2d.forEach((q, k) => {
      const dl = Math.hypot(p.centre[0] - q[0], p.centre[1] - q[1]) || 1;
      pts.push([q[0] + (p.centre[0] - q[0]) / dl * shrinkMm, q[1] + (p.centre[1] - q[1]) / dl * shrinkMm]);
      top.push(p.top[k]);
      bot.push(p.bot[k]);
      grip.push(p.grip[k]);
      ownerOf.push(pi);
      bodyOf.push(p.where[k].body);
    });
  });
  return { pts, top, bot, grip, ownerOf, bodyOf, bases };
}

/** The plan: every participant's outline in XY, a constrained Delaunay triangulation, the
 * triangle rule, the peel, and the boundary walk (CCW). A boundary web edge over `maxSpanMm` is peeled wherever it
 * runs, the thumb's join included; a thumb cluster with no side facing a matrix side within that limit (`thumbReach`,
 * `sculptedPlate.thumb.join.ts`) is named in `mends`. A boundary web triangle that stands on a body's
 * own side with its third point behind that side in plan is peeled too (`behindSide`): the plan is drawn from above
 * on the tops, and such a triangle lies over the body it stands on. No test reads a bottom corner. A fill (a
 * same-owner triangle in a dent of its owner's outline) is let in beside a web triangle, so the web leaves no pocket
 * against the body, and stays once the peel has taken the web from beside it: its own edge is then the plan's edge.
 * A triangle, web or fill, with its three corners on one outer side of one run and under `RUN_SLIVER_MM` wide in plan
 * is peeled (`runSliverMm`; `sides` gives each participant's points' outer run sides, empty off every one), so the
 * outline runs the sockets' own sides there and a jog stays a jog; `slivers` names each for the log, web or fill. The
 * plan is never refused: a boundary left pinched with no flap to peel, holed or in pieces is mended
 * (`sculptedPlate.planMend.ts`) with triangles that hold the peel's rules (the long-span limit while anything within it
 * closes the plan), and `mends` names each mend for the bar, each web triangle left past the limit, and each sliver the
 * peel could not take. */
export function buildPlan(
  parts: Participant[],
  params: Pick<SculptedPlateParams, 'maxSpanMm' | 'planShrinkMm' | 'webMinWidthMm'>,
  sides: string[][][],
): Plan & { mends: string[]; slivers: string[] } {
  const maxSpan = params.maxSpanMm;
  const { pts, top, bot, grip, ownerOf, bodyOf, bases } = planPoints(parts, params.planShrinkMm);
  const constraints: P2[] = [];
  const constraintSet = new Set<string>();
  // each outline edge as walked, and each participant's outline turn (+1 counter-clockwise, -1 clockwise): the body's
  // inside is on an edge's left when its outline turns counter-clockwise, on its right otherwise
  const outlineEdge = new Map<string, [number, number]>();
  const outlineTurn: number[] = [];
  parts.forEach((p, pi) => {
    const base = bases[pi];
    outlineTurn.push(Math.sign(p.pts2d.reduce((acc, q, k) => { const r = p.pts2d[(k + 1) % p.pts2d.length]; return acc + q[0] * r[1] - r[0] * q[1]; }, 0)));
    for (let k = 0; k < p.pts2d.length; k++) {
      const a = base + k, b = base + ((k + 1) % p.pts2d.length);
      constraints.push([a, b]);
      constraintSet.add(edgeKey(a, b));
      outlineEdge.set(edgeKey(a, b), [a, b]);
    }
  });
  const tris = cdt2d(pts, constraints, { delaunay: true }) as CTri[];
  const holeTris: CTri[] = [];
  const webTris: CTri[] = [];
  let notchFills = 0;
  // same-owner triangles inside the owner's outline are holes; outside it they count for nothing
  // unless they share an edge with a web triangle or a fill already let in, grown until stable
  const polyOf: P2[][] = [];
  {
    let base = 0;
    for (const p of parts) { polyOf.push(pts.slice(base, base + p.pts2d.length)); base += p.pts2d.length; }
  }
  const outside: CTri[] = [];
  for (const t of tris) {
    const same = ownerOf[t[0]] === ownerOf[t[1]] && ownerOf[t[1]] === ownerOf[t[2]];
    if (same) {
      const cx = (pts[t[0]][0] + pts[t[1]][0] + pts[t[2]][0]) / 3, cy = (pts[t[0]][1] + pts[t[1]][1] + pts[t[2]][1]) / 3;
      if (!insideLoop(polyOf[ownerOf[t[0]]], cx, cy)) { outside.push(t); continue; }
      holeTris.push(t);
      continue;
    }
    webTris.push(t);
  }
  const firstFill = webTris.length; // `webTris` from here on are the fills
  const webEdges = new Set<string>();
  for (const t of webTris) for (let i = 0; i < 3; i++) webEdges.add(edgeKey(t[i], t[(i + 1) % 3]));
  const pending = [...outside];
  let grew = true;
  while (grew) {
    grew = false;
    for (let k = pending.length - 1; k >= 0; k--) {
      const t = pending[k];
      if ([0, 1, 2].some((i) => webEdges.has(edgeKey(t[i], t[(i + 1) % 3])))) {
        webTris.push(t);
        notchFills++;
        for (let i = 0; i < 3; i++) webEdges.add(edgeKey(t[i], t[(i + 1) % 3]));
        pending.splice(k, 1);
        grew = true;
      }
    }
  }
  const len = (a: number, b: number) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  const width = (t: CTri) => hullWidth([...t.map((i) => top[i]), ...t.map((i) => bot[i])]);
  const use = new Map<string, number>();
  const incident = new Map<number, Set<string>>();
  const bump = (a: number, b: number, d: number) => {
    const k = edgeKey(a, b);
    use.set(k, (use.get(k) ?? 0) + d);
    if (!incident.has(a)) incident.set(a, new Set());
    if (!incident.has(b)) incident.set(b, new Set());
    incident.get(a)!.add(k);
    incident.get(b)!.add(k);
  };
  for (const t of [...webTris, ...holeTris]) for (let i = 0; i < 3; i++) bump(t[i], t[(i + 1) % 3], 1);
  const boundaryDegree = (v: number) => {
    let d = 0;
    for (const k of incident.get(v) ?? []) if (use.get(k) === 1) d++;
    return d;
  };
  const alive = webTris.map(() => true);
  // the triangles the mend lets back in (THE MEND, below): held, and never peeled again
  const pinned = new Set<number>();
  const take = (ti: number) => {
    alive[ti] = false;
    for (let i = 0; i < 3; i++) bump(webTris[ti][i], webTris[ti][(i + 1) % 3], -1);
  };
  // A web triangle standing on a body's own side (an outline edge between two points of one body) hangs behind that
  // side where its third point stands behind it in plan (`behindSide`): the triangle lies over the body, the side
  // stays an outer face of the plate, and an outer edge of the triangle is a chord past the body's corner that the
  // plate has no side for.
  const hangsBehind = webTris.map((t, ti) => ti < firstFill && [0, 1, 2].some((i) => {
    const v = t[i], w = t[(i + 1) % 3], x = t[(i + 2) % 3];
    const walked = outlineEdge.get(edgeKey(v, w));
    return walked !== undefined && ownerOf[v] === ownerOf[w] && bodyOf[v] === bodyOf[w]
      && behindSide(top, walked[0], walked[1], outlineTurn[ownerOf[v]], top[x]);
  }));
  // A web triangle whose corners (its tops and bottoms) would stand over the top of a socket it joins, inside its
  // footprint or in its cap's sweep (`standsOverSocket`): the plan holds no such triangle. The grips are not read:
  // the hull takes none that would bring it over a top (`sculptedPlate.webHull.ts`).
  const standsOver = (t: CTri): boolean => {
    const hull = [...t.map((i) => top[i]), ...t.map((i) => bot[i])];
    return [...new Set(t.map((i) => parts[ownerOf[i]].bodies[bodyOf[i]]))].some((s) => standsOverSocket(hull, s));
  };
  const over = webTris.map(standsOver);
  // A triangle, web or fill, lying along one outer side of one run, under `RUN_SLIVER_MM` wide (`runSliverMm`): a
  // ribbon closing a jog along the run, which the walls would leave down off and fold over. The plan holds none.
  const sideOf = parts.flatMap((_, pi) => sides[pi]);
  const sliver = (t: CTri): number | null => runSliverMm(top, sideOf, t);
  const thin = webTris.map(sliver);
  const sliverPeeled = new Set<number>();
  // A web triangle standing on a socket's own side (third corner `x` and one end `a` of its boundary edge `v`-`w` on one
  // body, the other end on another) that rises from that side steeper than the socket's grips reach: its corners stand
  // clear of the socket's top, its hull with the grips under `a` and `x` would stand over it. The web is then a fin
  // standing over the top's edge, backed by nothing above the top; its face up from the side and its outer side, which
  // runs from `a` up to the other end, close to nothing at `a`, and the grip held under the top (`sculptedPlate.webHull.ts`) leaves the
  // fin as it is. On the boundary the plan holds no such triangle.
  const finOverTop = (v: number, w: number, x: number, t: CTri): boolean => {
    const same = (p: number, q: number) => ownerOf[p] === ownerOf[q] && bodyOf[p] === bodyOf[q];
    const a = same(v, x) ? v : same(w, x) ? w : -1;
    if (a < 0 || same(v, w)) return false;
    const s = parts[ownerOf[x]].bodies[bodyOf[x]];
    const corners = [...t.map((i) => top[i]), ...t.map((i) => bot[i])];
    return !standsOverSocket(corners, s) && standsOverSocket([...corners, grip[a], grip[x]], s);
  };
  // The peel: a triangle with a boundary edge too long, or too thin a hull, or hanging behind the body side it stands
  // on, or over a socket's top (`standsOver`), or a fin over a top's edge (`finOverTop`), is taken while each of its
  // vertices keeps two boundary edges; again on what is left until nothing changes. Returns how many triangles were
  // taken.
  const peel = (): number => {
    let gone = 0;
    for (let pass = 0; pass < 200; pass++) {
      let removed = 0;
      for (let ti = 0; ti < webTris.length; ti++) {
        if (!alive[ti] || pinned.has(ti)) continue;
        const t = webTris[ti];
        // exposed by a rule other than the sliver's, or by the sliver's alone (the log names those)
        let exposed = false, bySliver = false;
        for (let i = 0; i < 3; i++) {
          const k = edgeKey(t[i], t[(i + 1) % 3]);
          if (use.get(k) !== 1 || constraintSet.has(k)) continue;
          if (len(t[i], t[(i + 1) % 3]) > maxSpan || width(t) < params.webMinWidthMm || hangsBehind[ti] || over[ti] || finOverTop(t[i], t[(i + 1) % 3], t[(i + 2) % 3], t)) exposed = true;
          else if (thin[ti] !== null) bySliver = true;
        }
        if (!exposed && !bySliver) continue;
        for (let i = 0; i < 3; i++) bump(t[i], t[(i + 1) % 3], -1);
        if (t.every((v) => boundaryDegree(v) === 2)) {
          alive[ti] = false;
          removed += 1;
          if (!exposed) sliverPeeled.add(ti);
        }        else for (let i = 0; i < 3; i++) bump(t[i], t[(i + 1) % 3], 1);
      }
      if (removed === 0) break;
      gone += removed;
    }
    return gone;
  };
  let peeled = peel();
  const afterPeel = webTris.filter((_, i) => alive[i]);
  let maxWebEdgeMm = 0;
  for (const t of afterPeel) {
    for (let i = 0; i < 3; i++) maxWebEdgeMm = Math.max(maxWebEdgeMm, len(t[i], t[(i + 1) % 3]));
  }
  const ends = new Map<string, [number, number]>();
  for (const t of [...afterPeel, ...holeTris]) for (let i = 0; i < 3; i++) ends.set(edgeKey(t[i], t[(i + 1) % 3]), [t[i], t[(i + 1) % 3]]);
  const adj = new Map<number, number[]>();
  const rebuild = () => {
    adj.clear();
    for (const [k, c] of use) {
      if (c !== 1) continue;
      const [a, b] = ends.get(k)!;
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push(b);
      adj.get(b)!.push(a);
    }
  };
  // THE MEND (`sculptedPlate.planMend.ts`): where no flap is left to peel and the boundary is still not one simple loop
  // (a pinch, a hole in the web, a piece apart), the triangles off the plan that close it are let back in and held
  const webIndex = new Map(webTris.map((t, ti) => [t, ti] as const));
  const holeSet = new Set(holeTris);
  let cdt: CdtIndex | null = null;
  const cdtIndex = (): CdtIndex => (cdt ??= indexCdt(tris));
  const onPlan = (ci: number): boolean => {
    const wi = webIndex.get(tris[ci]);
    return holeSet.has(tris[ci]) || (wi !== undefined && alive[wi]);
  };
  const letIn = (cis: number[]) => {
    for (const ci of cis) {
      const t = tris[ci];
      let wi = webIndex.get(t);
      if (wi === undefined) {
        wi = webTris.length;
        webTris.push(t);
        alive.push(false);
        webIndex.set(t, wi);
      }
      if (alive[wi]) continue;
      alive[wi] = true;
      pinned.add(wi);
      for (let i = 0; i < 3; i++) {
        const u = t[i], w = t[(i + 1) % 3];
        bump(u, w, 1);
        ends.set(edgeKey(u, w), [u, w]);
        maxWebEdgeMm = Math.max(maxWebEdgeMm, len(u, w));
      }
    }
  };
  // what the mend lets in holds the peel's rules: no triangle let in stands over a socket's top, nor past a side the
  // let-in leaves on the boundary, nor is a fin over a top's edge there; and while `heldToSpan`, none has an edge over
  // the long-span limit. Where nothing within the limit closes the plan, the mend lets in what closes it over the limit
  // (`overSpan`), and the bar names each triangle left past the limit (THE REACH, below): the plan is never refused.
  let heldToSpan = true;
  const overSpan: number[] = [];
  const spanned = (cis: number[]): number[] => cis.filter((ci) => [0, 1, 2].some((i) => len(tris[ci][i], tris[ci][(i + 1) % 3]) > maxSpan));
  const fits = (cis: number[]): boolean => {
    if (cis.some((ci) => standsOver(tris[ci]) || sliver(tris[ci]) !== null)) return false;
    if (heldToSpan && spanned(cis).length) return false;
    const added = new Map<string, number>();
    for (const ci of cis) for (let i = 0; i < 3; i++) {
      const k = edgeKey(tris[ci][i], tris[ci][(i + 1) % 3]);
      added.set(k, (added.get(k) ?? 0) + 1);
    }
    return cis.every((ci) => [0, 1, 2].every((i) => {
      const t = tris[ci], v = t[i], w = t[(i + 1) % 3], x = t[(i + 2) % 3], k = edgeKey(v, w);
      return (use.get(k) ?? 0) + (added.get(k) ?? 0) !== 1 || constraintSet.has(k) || !finOverTop(v, w, x, t);
    }));
  };
  const keyAt = (v: number): string => parts[ownerOf[v]].bodies[bodyOf[v]].keyId;
  const named = (v: number) => `${parts[ownerOf[v]].keyId}#${v} at (${pts[v][0].toFixed(1)}, ${pts[v][1].toFixed(1)})`;
  const mended = { pinches: new Set<number>(), cycled: new Set<number>(), holes: 0, holeTris: 0, bridges: 0, bridgeTris: 0 };
  let loops: number[][];
  for (;;) {
    rebuild();
    const pinched: number[] = [];
    for (const [v, nb] of adj) if (nb.length !== 2) pinched.push(v);
    if (pinched.length) {
      // a web triangle hanging from a pinched vertex by that vertex alone is a flap: peeled until no pinch is left
      const pinchSet = new Set(pinched);
      let flaps = 0;
      for (let ti = webTris.length - 1; ti >= 0; ti--) {
        if (!alive[ti] || pinned.has(ti)) continue;
        const t = webTris[ti];
        if (!t.some((v) => pinchSet.has(v))) continue;
        let bEdges = 0;
        for (let i = 0; i < 3; i++) if (use.get(edgeKey(t[i], t[(i + 1) % 3])) === 1) bEdges++;
        if (bEdges >= 2) {
          take(ti);
          flaps++;
        }
      }
      if (flaps) {
        peeled += flaps;
        continue;
      }
      // no flap hangs there: the narrowest gap round a pinched vertex is let in, joining two fans of the plan at it
      // (within the long-span limit first, over it only where nothing within it closes the pinch)
      let gap: number[] | null = null;
      for (const within of [true, false]) {
        heldToSpan = within;
        for (const v of pinched) {
          const read = pinchGap(pts, tris, cdtIndex(), onPlan, fits, v);
          if (read.cycled) mended.cycled.add(v);
          if ((gap = read.gap)) break;
        }
        if (gap) break;
      }
      heldToSpan = true;
      if (!gap) throw new KeyNamedError(`plan: pinched at ${pinched.map(named).join(', ')} with no gap round any of them to close`, pinched.map((v) => parts[ownerOf[v]].keyId));
      overSpan.push(...spanned(gap));
      letIn(gap);
      for (const v of pinched) mended.pinches.add(v);
      continue;
    }
    loops = boundaryLoops(adj);
    if (loops.length === 1) break;
    const outer = loops.reduce((a, l) => (Math.abs(loopArea(pts, l)) > Math.abs(loopArea(pts, a)) ? l : a));
    const extra = loops.find((l) => l !== outer)!;
    // within the long-span limit first, over it only where nothing within it closes the loop
    let fill = loopFill(pts, tris, cdtIndex(), onPlan, fits, outer, extra);
    if (!fill.tris.length) {
      heldToSpan = false;
      fill = loopFill(pts, tris, cdtIndex(), onPlan, fits, outer, extra);
      heldToSpan = true;
    }
    overSpan.push(...spanned(fill.tris));
    if (!fill.tris.length) throw new KeyNamedError(`plan: ${loops.length} boundary loops, and none of the triangulation reaches from the one at ${named(extra[0])} to close it`, [parts[ownerOf[extra[0]]].keyId]);
    letIn(fill.tris);
    if (fill.kind === 'hole') { mended.holes++; mended.holeTris += fill.tris.length; } else { mended.bridges++; mended.bridgeTris += fill.tris.length; }
  }
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const mends = [
    ...(mended.pinches.size ? pinchLines(pts, tris, cdtIndex(), keyAt, mended.pinches, mended.cycled) : []),
    ...(mended.holes ? [`plan: ${plural(mended.holes, 'hole')} in the web filled with ${plural(mended.holeTris, 'web triangle')}`] : []),
    ...(mended.bridges ? [`plan: ${plural(mended.bridges, 'piece')} standing apart joined by ${plural(mended.bridgeTris, 'web triangle')}`] : []),
  ];
  const kept = webTris.filter((_, i) => alive[i]);
  // THE REACH: the thumb cluster with no side facing a matrix side within the long-span limit is named for the bar, as
  // is every web triangle left running past the limit (one the peel could not take without pinching the outline, or one
  // the mend let in to close the plan)
  const reach = thumbReach(parts);
  if (reach && !(reach.nearestMm !== null && reach.nearestMm <= maxSpan)) {
    mends.push(`plan: the thumb cluster (${reach.keyIds.join(', ')}) faces no matrix side within the ${maxSpan} mm span limit (${reach.nearestMm === null ? 'no matrix side faces it' : `the nearest it faces stands ${reach.nearestMm.toFixed(1)} mm off`})`);
  }
  const edgesOf = (t: CTri) => [0, 1, 2].map((i) => len(t[i], t[(i + 1) % 3]));
  const past = kept.filter((t) => Math.max(...edgesOf(t)) > maxSpan);
  if (past.length) {
    const longest = Math.max(...past.flatMap(edgesOf));
    mends.push(`plan: ${plural(past.length, 'web triangle')} past the ${maxSpan} mm span limit kept, the longest edge ${longest.toFixed(1)} mm (${overSpan.length ? `${overSpan.length} let in by the mend, nothing within the limit closing the plan; ` : ''}the outline would pinch or part without ${past.length === 1 ? 'it' : 'them'}): ${past.map((t) => t.map(keyAt).join('/')).join(', ')}`);
  }
  const loop = loops[0];
  if (loopArea(pts, loop) < 0) loop.reverse();
  // each sliver the sliver rule alone peeled, for the log; one the peel could not take (a corner of it would lose its
  // outline) for the bar
  const sliverNames = (pick: (ti: number) => boolean) => thin.flatMap((w, ti) => (w !== null && pick(ti) ? [`${ti < firstFill ? 'web' : 'fill'} ${webTris[ti].map(keyAt).join('/')} ${w.toFixed(2)} mm`] : []));
  const peeledSlivers = sliverNames((ti) => sliverPeeled.has(ti)), heldSlivers = sliverNames((ti) => alive[ti]);
  const slivers = peeledSlivers.length ? [`plan: ${plural(peeledSlivers.length, 'plan triangle')} along a column's, row's or key's outer side under ${RUN_SLIVER_MM} mm wide peeled: ${peeledSlivers.join(', ')}`] : [];
  if (heldSlivers.length) mends.push(`plan: ${plural(heldSlivers.length, 'plan triangle')} along a column's, row's or key's outer side under ${RUN_SLIVER_MM} mm wide kept, the outline would pinch without ${heldSlivers.length === 1 ? 'it' : 'them'}; the walls may fold along it: ${heldSlivers.join(', ')}`);
  return { pts, top, bot, grip, ownerOf, webTris: kept, holeTris, loop, peeled, maxWebEdgeMm, notchFills, mends, slivers };
}

/** A point this far outside a side's plane, mm, stands outside it (in the plane is inside: the faces merge). */
export const SIDE_TOL_MM = 1e-4;

/** The plan's inward across the edge between plan points `v` and `w` (`top` the plan's): square to the edge in plan,
 * toward the side plan point `x` stands on, level. The plate's side there faces the other way. */
function planInward(top: Vec3[], v: number, w: number, x: number): Vec3 {
  const dx = top[w][0] - top[v][0], dy = top[w][1] - top[v][1];
  const s = Math.sign(dx * (top[x][1] - top[v][1]) - dy * (top[x][0] - top[v][0]));
  return [-dy * s, dx * s, 0];
}

/** One plane of a side: a point on it, its unit normal, and the normal's sign toward the plate's inside. */
export interface SidePlane {
  p0: Vec3;
  nn: Vec3;
  inward: number;
}

/** How far `q` stands outside `f`, mm (negative inside). */
export const outsideOf = (f: SidePlane, q: Vec3): number => -f.inward * dot(f.nn, sub(q, f.p0));

/** The plate's side across the edge between plan points `v` and `w` (`top` and `bot` the plan's) as the hull shows
 * it: the convex diagonal split of its quad (its two tops and two bottoms, twisted where the sockets tilt apart), each
 * plane's inside read from the plan's inward (`planInward`, toward plan point `x`), never from a point the side's hull
 * holds. */
export function sidePlanes(top: Vec3[], bot: Vec3[], v: number, w: number, x: number): SidePlane[] {
  const tv = top[v], tw = top[w], bv = bot[v], bw = bot[w];
  const u = planInward(top, v, w, x);
  const plane = ([p0, p1, p2]: Vec3[]): SidePlane => {
    const nn = nrm(cross(sub(p1, p0), sub(p2, p0)));
    return { p0, nn, inward: Math.sign(dot(nn, u)) };
  };
  const a = plane([tv, tw, bw]);
  return outsideOf(a, bv) <= 0 ? [a, plane([tv, bw, bv])] : [plane([tv, tw, bv]), plane([tw, bw, bv])];
}


/** How far a hull reaches over a floor or into a rectangle before it counts as there, mm: the float32 noise of a body's
 * corner read back in a socket's frame. */
export const OVER_TOP_TOL_MM = 1e-3;

/**
 * The convex hull of `pts` over the floor `z0`, seen from above: its points over the floor (`above`), and the plan
 * points whose hull is its outline (`plan`: the points over or on the floor, and where each edge from a point over it to
 * a point under it crosses it). Empty where no point stands over the floor.
 */
export function overFloor(pts: Vec3[], z0: number): { above: Vec3[]; plan: P2[] } {
  const above = pts.filter((p) => p[2] - z0 > OVER_TOP_TOL_MM);
  if (!above.length) return { above, plan: [] };
  const below = pts.filter((p) => p[2] - z0 < -OVER_TOP_TOL_MM);
  const plan: P2[] = pts.filter((p) => p[2] - z0 >= -OVER_TOP_TOL_MM).map((p): P2 => [p[0], p[1]]);
  for (const a of above) for (const b of below) {
    const s = (a[2] - z0) / (a[2] - b[2]);
    plan.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]);
  }
  return { above, plan };
}

/**
 * Whether the convex hull of `pts` (in a socket's frame) stands, by volume, over the floor `z0` inside the rectangle of
 * half widths `rx` and `ry` about the socket's axis. The hull's part over the floor is the hull of its points over it and
 * of the points where it crosses the floor; that part has volume over the rectangle exactly where, seen from above, it
 * overlaps the rectangle by area (its height is positive inside its outline). Read as two convex shapes kept apart by
 * an axis: the rectangle's two and the outline's edge normals.
 */
function hullOverBox(pts: Vec3[], rx: number, ry: number, z0: number): boolean {
  const h = planHull(overFloor(pts, z0).plan);
  if (h.length < 3) return false;
  const axes: P2[] = [[1, 0], [0, 1], ...h.map((p, k): P2 => [h[(k + 1) % h.length][1] - p[1], p[0] - h[(k + 1) % h.length][0]])];
  return axes.every((n) => {
    const l = Math.hypot(n[0], n[1]);
    if (l < 1e-12) return true;
    const ds = h.map((p) => (p[0] * n[0] + p[1] * n[1]) / l);
    const r = (rx * Math.abs(n[0]) + ry * Math.abs(n[1])) / l;
    return Math.min(...ds) < r - OVER_TOP_TOL_MM && Math.max(...ds) > -r + OVER_TOP_TOL_MM;
  });
}

/**
 * Whether the hull of `pts` stands over socket `s`'s top: inside its band footprint, over its top face, or in its
 * cap's sweep (`capStrikeBoxOf`: the key's own switch and cap at the cap's own size; a part's socket, which carries no
 * cap of its own, its standard's cap; a blank carries none), from the cap's floor up. The web meets a socket at its top
 * edge and goes down or out, never over it.
 */
export function standsOverSocket(pts: Vec3[], s: PlateSocket): boolean {
  const inv = new THREE.Matrix4().copy(s.worldMatrix).invert();
  const local = pts.map((p) => v3(new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(inv)));
  if (hullOverBox(local, s.tpl.halfX, s.tpl.halfY, 0)) return true;
  if (s.blank) return false;
  const c = capStrikeBoxOf(s, s.switchType, s.keycapProfile ?? defaultKeycapProfileOf(s.switchType));
  return hullOverBox(local, c.width / 2, c.length / 2, c.floorZ);
}

/** Whether point `p` stands behind a body's own side, its outline edge from plan point `a` to plan point `b` as the
 * outline is walked, read in plan: on the body's inside of the line between the two tops, which is the edge's left
 * when the outline turns counter-clockwise (`turn` +1) and its right when clockwise (-1). A point on the line is not
 * behind it. No bottom corner and no grip is read: the plan is drawn on the tops. */
function behindSide(top: Vec3[], a: number, b: number, turn: number, p: Vec3): boolean {
  const dx = top[b][0] - top[a][0], dy = top[b][1] - top[a][1];
  const L = Math.hypot(dx, dy);
  if (!(L > 0) || turn === 0) return false;
  const left = (-dy * (p[0] - top[a][0]) + dx * (p[1] - top[a][1])) / L;
  return turn * left > SIDE_TOL_MM;
}

/** The one union: the matrix, the block(s), the web keys' bodies and the hulls. Consumes nothing;
 * the caller owns the inputs and the result. */
export function unionPlate(mf: ManifoldToplevel, bodies: Manifold[]): Manifold {
  return mf.Manifold.union(bodies);
}

/** Two outline vertices nearer than this in plan are one plan point, mm. */
const SAME_PLAN_POINT_MM = 1e-4;

/** The convex hull of plan points, CCW (monotone chain); fewer than three points where they are collinear. */
function planHull(q: P2[]): P2[] {
  const s = [...q].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (pts: P2[]): P2[] => {
    const h: P2[] = [];
    for (const p of pts) {
      while (h.length >= 2 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return s.length < 3 ? s : [...half(s), ...half([...s].reverse())];
}
