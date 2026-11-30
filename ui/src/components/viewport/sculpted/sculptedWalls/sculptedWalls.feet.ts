/**
 * sculptedWalls.feet.ts -- each column's foot on the plate edge: a rim vertex's socket (`RimOwners`/`rimOwners`,
 * cached across both skins, a name for the log only: a station's up is the surface's, `sculptedWalls.rimStations.ts`),
 * and the feet themselves. The outer skin's feet are the plate edge's top vertices, its
 * stations' own (`sculptedWalls.rimStations.ts`); the inner skin's stand on the plate edge's bottom under them
 * (`bottomFeet`): the bottom vertex matching the top's, or, where the two edges' counts differ, a perimeter corner's
 * own bottom and between two corners the bottom's nearest point on that side, snapped to a vertex within
 * `FOOT_SNAP_MM`, merged with a foot within it on the same edge, and otherwise inserted into the boundary edge as a
 * real vertex (`insertFeet`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { WallPerimeter, WallSoup, PlateEdge } from './sculptedWalls.types';
import { add, sub, type SocketFrames } from './sculptedWalls.geom';
import { pv, splitBoundaryEdge } from './sculptedWalls.stitch';
/** A foot within this of a rim vertex takes the vertex; feet closer than this on one edge merge, mm. */
const FOOT_SNAP_MM = 0.15;

// =============================================================================
// The rim's sockets
// =============================================================================

/** A rim vertex's socket: the socket whose box holds it, else the one whose origin is nearest; cached across both
 * skins (an inserted foot's is set on insertion). It names the vertex in the log and reads nothing else. */
export interface RimOwners {
  ownerOf(i: number): number;
  set(i: number, owner: number): void;
}

export function rimOwners(W: WallSoup, F: SocketFrames): RimOwners {
  const vertOwner = new Map<number, number>();
  const ownerOf = (i: number): number => {
    let k = vertOwner.get(i);
    if (k === undefined) { const p = pv(W, i); k = F.socketOfPt(p, 0.02); if (k < 0) k = F.nearestSocket(p); vertOwner.set(i, k); }
    return k;
  };
  return { ownerOf, set: (i, owner) => { vertOwner.set(i, owner); } };
}

// =============================================================================
// The feet
// =============================================================================

/** A skin's feet on the rim: the rim with the inserted feet, in order, each column's foot as an index into it, and
 * how many feet took a rim vertex and how many were inserted. */
export interface Feet {
  newRim: number[];
  footIdx: number[];
  snapped: number;
  inserted: number;
}

/** A foot on the rim: edge `k` (rim[k] to rim[k + 1]) at fraction `u`. */
interface RimFoot {
  k: number;
  u: number;
}

/** Puts the feet on the rim: a foot within `snapMm` of a rim vertex takes it, feet within `snapMm` of each
 * other on one edge merge, the rest are inserted into their boundary edge as real vertices. Returns the
 * rim with the inserted feet and each foot's index into it. */
function insertFeet(W: WallSoup, rim: number[], sArc: number[], feetR: RimFoot[], snapMm: number, owners: RimOwners): Feet {
  const R = rim.length;
  const D = feetR.length;
  const perEdge = new Map<number, { u: number; dotsHere: number[]; vi: number }[]>();
  const footIdx = new Array<number>(D).fill(-1);
  let snapped = 0;
  const snapTo = new Map<number, number>();
  for (let j = 0; j < D; j++) {
    const f = feetR[j];
    const k = f.k;
    const el = sArc[k + 1] - sArc[k];
    if (f.u * el < snapMm) { snapTo.set(j, k); snapped++; continue; }
    if ((1 - f.u) * el < snapMm) { snapTo.set(j, (k + 1) % R); snapped++; continue; }
    if (!perEdge.has(k)) perEdge.set(k, []);
    const list = perEdge.get(k)!;
    const hit = list.find((x) => Math.abs(x.u - f.u) * el < snapMm);
    if (hit) hit.dotsHere.push(j); else list.push({ u: f.u, dotsHere: [j], vi: -1 });
  }
  let inserted = 0;
  const newRim: number[] = [];
  const rimIndexOfVertex = new Map<number, number>();
  for (let k = 0; k < R; k++) {
    rimIndexOfVertex.set(rim[k], newRim.length);
    newRim.push(rim[k]);
    const list = (perEdge.get(k) ?? []).sort((a, b) => a.u - b.u);
    let cur = rim[k];
    const b = rim[(k + 1) % R];
    for (const x of list) {
      const pa = pv(W, rim[k]), pb = pv(W, b);
      const pm = add(pa, sub(pb, pa), x.u);
      W.V.push(pm[0], pm[1], pm[2]);
      const vi = W.V.length / 3 - 1;
      x.vi = vi;
      splitBoundaryEdge(W, cur, b, vi);
      cur = vi;
      inserted++;
      owners.set(vi, x.u < 0.5 ? owners.ownerOf(rim[k]) : owners.ownerOf(b));
      for (const j of x.dotsHere) footIdx[j] = newRim.length;
      newRim.push(vi);
    }
  }
  for (const [j, k] of snapTo) footIdx[j] = rimIndexOfVertex.get(rim[k])!;
  if (footIdx.some((x) => x < 0)) throw new Error(`${footIdx.filter((x) => x < 0).length} of ${D} columns have no foot on the plate edge`);
  return { newRim, footIdx, snapped, inserted };
}

/** The outer skin's feet: the plate edge's top vertices, column j's its station's plate edge vertex (`vertex[j]`). */
export function topFeet(top: PlateEdge, vertex: number[]): Feet {
  return { newRim: top.ids, footIdx: vertex.slice(), snapped: vertex.length, inserted: 0 };
}

/** The inner skin's feet on the plate edge's bottom, each under its outer column's foot (the top vertex `vertex[j]`).
 * The two edges are the plate's top and bottom round its one perimeter, vertex for vertex, their first vertices apart by
 * some turn of the loop (the turn that brings them nearest in plan): the matching bottom vertex. Where the two counts
 * differ, a corner's own bottom, and between two corners the bottom's point nearest in plan on that side, put in
 * (`insertFeet`); `matched` says which, `paired` counts the feet on a corner's own bottom and `reordered` those put back
 * in the top's order (both 0 when matched). */
export function bottomFeet(
  W: WallSoup, top: PlateEdge, bottom: PlateEdge, vertex: number[], owners: RimOwners, per: WallPerimeter,
): Feet & { matched: boolean; reordered: number; paired: number } {
  const P = top.points, B = bottom.points;
  const R = P.length, Rb = B.length;
  if (Rb === R) {
    let shift = 0, best = Infinity;
    for (let sh = 0; sh < R; sh++) {
      let d = 0;
      for (let i = 0; i < R && d < best; i++) d += Math.hypot(P[i][0] - B[(i + sh) % R][0], P[i][1] - B[(i + sh) % R][1]);
      if (d < best) { best = d; shift = sh; }
    }
    return { newRim: bottom.ids, footIdx: vertex.map((k) => (k + shift) % R), snapped: vertex.length, inserted: 0, matched: true, reordered: 0, paired: 0 };
  }
  const sArc = [0];
  for (let k = 1; k <= Rb; k++) sArc.push(sArc[k - 1] + Math.hypot(B[k % Rb][0] - B[k - 1][0], B[k % Rb][1] - B[k - 1][1]));
  const L = sArc[Rb];
  // the nearest point in plan to `q` on the bottom, within the arc window [from, to] (the whole loop when absent)
  const nearestOn = (q: Vec3 | [number, number], from?: number, to?: number): RimFoot => {
    let best: RimFoot = { k: 0, u: 0 }, bd = Infinity;
    for (let k = 0; k < Rb; k++) {
      const a = B[k], b = B[(k + 1) % Rb];
      const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
      let lo = 0, hi = 1;
      if (from !== undefined && to !== undefined) {
        // the part of this edge inside the window, by arc length forward from `from`
        const span = fwd(from, to), s0 = fwd(from, sArc[k]), el = sArc[k + 1] - sArc[k];
        if (s0 > span && s0 + el < L) continue;
        const inA = s0 <= span ? s0 : s0 - L;
        lo = Math.max(0, el > 0 ? -inA / el : 0);
        hi = Math.min(1, el > 0 ? (span - inA) / el : 1);
        if (lo > hi) continue;
      }
      const u = l2 > 0 ? Math.max(lo, Math.min(hi, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / l2)) : lo;
      const d = Math.hypot(a[0] + ex * u - q[0], a[1] + ey * u - q[1]);
      if (d < bd) { bd = d; best = { k, u }; }
    }
    return best;
  };
  const fwd = (a: number, b: number): number => (((b - a) % L) + L) % L;
  const posOf = (f: RimFoot): number => sArc[f.k] + f.u * (sArc[f.k + 1] - sArc[f.k]);
  // a top foot on a perimeter corner stands over that corner's own bottom (the plate's plan point, top and bottom):
  // where the edges' counts differ (a run of coplanar sides merged by Manifold drops a corner from one
  // edge, not the other) the nearest bottom point in plan can be another side's; the corner's own bottom never is
  const key = (p: Vec3): string => `${Math.fround(p[0])},${Math.fround(p[1])},${Math.fround(p[2])}`;
  const botAt = new Map(B.map((p, k) => [key(p), k] as const));
  const perBot = new Map(per.top.map((p, i) => [key(p), per.bot[i]] as const));
  const own = vertex.map((v): number | undefined => {
    const b = perBot.get(key(P[v]));
    return b ? botAt.get(key(b)) : undefined;
  });
  const anchored = own.map((k) => k !== undefined);
  const paired = anchored.filter(Boolean).length;
  // A foot between two corners stands on the bottom between those corners' own bottoms: under a socket tilted far
  // over, the bottom's nearest point in plan to a station near the side's end lies past the corner on the next side,
  // and feet drawn there would cross the socket's own bottom corner, inside its band (a groove the socket's hole opens
  // into a second handle). The corner keeps its own bottom; a side's stations take their nearest point on their own
  // side.
  const anchorPos = (from: number, step: 1 | -1): number | undefined => {
    for (let n = 1; n < vertex.length; n++) {
      const k = own[(((from + step * n) % vertex.length) + vertex.length) % vertex.length];
      if (k !== undefined) return sArc[k];
    }
    return undefined;
  };
  const feetR = vertex.map((v, j): RimFoot => {
    if (own[j] !== undefined) return { k: own[j]!, u: 0 };
    const from = paired > 1 ? anchorPos(j, -1) : undefined, to = paired > 1 ? anchorPos(j, 1) : undefined;
    return from !== undefined && to !== undefined && fwd(from, to) > 1e-9 ? nearestOn(P[v], from, to) : nearestOn(P[v]);
  });
  // The feet keep the top's order round the loop: where a steep run's bottom edge lies back under
  // its top in plan (a climbing chain of blank sockets), a top foot's nearest bottom point can fall behind the foot
  // before it, and the skin's cell between them would take the whole loop. Such a foot is put at its nearest point
  // between the feet either side of it. Feet already in order, and a corner's own bottom, are untouched.
  let reordered = 0;
  for (let j = 1; j < feetR.length; j++) {
    if (anchored[j]) continue;
    const prev = posOf(feetR[j - 1]);
    const ahead = fwd(prev, posOf(feetR[j]));
    if (ahead <= L / 2 || L - ahead < 1e-6) continue;
    let n = j + 1;
    while (n < feetR.length && fwd(prev, posOf(feetR[n])) > L / 2 && L - fwd(prev, posOf(feetR[n])) >= 1e-6) n++;
    const to = n < feetR.length ? posOf(feetR[n]) : posOf(feetR[0]);
    feetR[j] = nearestOn(P[vertex[j]], prev, to);
    reordered++;
  }
  return { ...insertFeet(W, bottom.ids, sArc, feetR, FOOT_SNAP_MM, owners), matched: false, reordered, paired };
}
