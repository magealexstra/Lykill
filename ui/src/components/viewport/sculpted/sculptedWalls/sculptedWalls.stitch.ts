/**
 * sculptedWalls.stitch.ts -- the joint between the plate and the wall: the
 * perimeter side faces removed, the repair pass for the union's hairline slivers, the opening's two
 * loops, the boundary-edge split a column foot is inserted with, the first-row cells and the quad
 * rows of a skin, and the floor annulus.
 *
 * What cannot be stitched throws with its place and its number (an opening that pinches past the repair, a boundary
 * that does not close, a loop count other than two, a skin wound with the plate boundary, a floor triangle off both
 * skins); the shell's walls stage names it as the half's walls not built (`sculptedShell.build.ts`).
 *
 * The band is the perimeter's side faces only. A plate face of a top, bottom or inner kind (`NOT_BAND_KINDS`, the
 * plate's per-face tags) is never band, by whichever path asks: the scan takes a face as a band candidate only when
 * its kind is not one of them (it guards a steep board where a top face near the rim leans past the normal rule's 45
 * degrees), and the repair's take of a face by its vertex run, which is written for a web hull face along a socket's
 * side, takes only faces of a band kind. The take of a face lying on one perimeter quad is not limited by kind: it
 * rightly takes a thin socket-bottom sliver lying on the band.
 *
 * The repair takes a spike, a hairline face (altitude under `clusterMm`) whose two boundary edges meet under
 * `SPIKE_DEG`, like an ear; an ear needs all three vertices within `clusterMm`. A mirrored board's union can leave a
 * web seam sliver the length of a web edge and a few hundredths wide with both long edges on the opening, the rim
 * running out along it and back, and the outer skin's first-row cell would fold over the skin.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2, Vec3 } from 'manifold-3d';
import { signedArea } from '../../shell/outline2d';
import { closestOnTri, cross, dot, edgeKey, len3, nrm, sub, type SocketFrames } from './sculptedWalls.geom';
import { PERIMETER_EDGE_KINDS, type CTri, type PerimeterEdgeKind, type WallPerimeter, type WallSoup } from './sculptedWalls.types';

/** Plate kinds that are never on the perimeter band (`sculptedPlate.types.ts` `PlateFaceKind`). */
const NOT_BAND_KINDS = new Set(['socketTop', 'socketBottom', 'socketInner', 'loftTop', 'loftBottom', 'joinTop', 'joinBottom']);

/** A count for each kind of perimeter edge, all zero. */
const zeroByKind = (): Record<PerimeterEdgeKind, number> => ({ 'socket side': 0, 'loft side': 0, 'thumb web side': 0, fill: 0 });

/** The most consecutive perimeter quads one coplanar side triangle may span and still be taken into the band. */
const SPAN_RUN_MAX = 8;

/** A hairline face whose two boundary edges meet under this angle is a spike on the opening. */
const SPIKE_DEG = 1;

export const pv = (W: WallSoup, i: number): Vec3 => [W.V[3 * i], W.V[3 * i + 1], W.V[3 * i + 2]];

interface Quad {
  tris: [Vec3, Vec3, Vec3][];
  lo: Vec3;
  hi: Vec3;
}

/** A hairline face the repair pass took into the band (pinch, ear, spike, island): where, and its altitude. */
interface BandRepair { why: 'pinch' | 'ear' | 'spike' | 'island'; at: Vec3; altitudeMm: number }

interface BandResult {
  /** The opening's two loops, CCW in plan. */
  topRim: number[];
  botRim: number[];
  /** The perimeter edges that found no face (a defect the walls name, `SculptedWallsResult.issues`). */
  emptyEdges: number[];
}

/**
 * Removes the perimeter band from the live plate and walks the opening. Throws when the opening
 * cannot be brought to exactly two loops, naming its vertices.
 */
export function removeBand(
  W: WallSoup,
  per: WallPerimeter,
  F: SocketFrames,
  bandTolMm: number,
  bandUpDeg: number,
  clusterMm: number,
  log: string[],
): BandResult {
  const { T, live } = W;
  const m = per.top.length;
  const { top: pTop, bot: pBot, kinds } = per;
  const cosUp = Math.cos((bandUpDeg * Math.PI) / 180);
  // ---- the quads (top_i, top_j, bot_j, bot_i) through the plan's points; both diagonals
  const quads: Quad[] = Array.from({ length: m }, (_, i) => {
    const j = (i + 1) % m;
    const tris: [Vec3, Vec3, Vec3][] = [[pTop[i], pTop[j], pBot[j]], [pTop[i], pBot[j], pBot[i]], [pTop[i], pTop[j], pBot[i]], [pTop[j], pBot[j], pBot[i]]];
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of [pTop[i], pTop[j], pBot[j], pBot[i]]) {
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - bandTolMm); hi[k] = Math.max(hi[k], p[k] + bandTolMm); }
    }
    return { tris, lo, hi };
  });
  const distToQuad = (p: Vec3, q: Quad): number => Math.min(...q.tris.map((t) => len3(sub(p, closestOnTri(p, t[0], t[1], t[2])))));
  const inBounds = (p: Vec3[], q: Quad): boolean =>
    p.every((x) => x[0] >= q.lo[0] && x[0] <= q.hi[0] && x[1] >= q.lo[1] && x[1] <= q.hi[1] && x[2] >= q.lo[2] && x[2] <= q.hi[2]);
  const nearestQuadOf = (p: Vec3[]): number => {
    let best = -1, bestD = Infinity;
    for (let e = 0; e < m; e++) {
      const q = quads[e];
      if (!inBounds(p, q)) continue;
      const d = Math.max(...p.map((x) => distToQuad(x, q)));
      if (d <= bandTolMm && d < bestD) { bestD = d; best = e; }
    }
    return best;
  };
  const tp = (t: number): Vec3[] => T[t].map((i) => pv(W, i));
  const onQuadCorners = (p: Vec3[]): boolean => pTop.some((_, i) => {
    const j = (i + 1) % m;
    const cs = [pTop[i], pTop[j], pBot[j], pBot[i]];
    return p.every((x) => cs.some((q) => len3(sub(x, q)) < 1e-4));
  });

  // ---- the scan: vertices within the tolerance of a quad, normal not near the local up
  const bandOf = new Int32Array(T.length).fill(-1);
  const bandCount = new Array(m).fill(0) as number[];
  let keptByKind = 0;
  let spanning = 0;
  // a spanning face's run: every quad it covers is counted, not only the one under its centre
  const runOf = new Map<number, number[]>();
  for (let t = 0; t < T.length; t++) {
    const p = tp(t);
    const nn = nrm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    const c: Vec3 = [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3, (p[0][2] + p[1][2] + p[2][2]) / 3];
    // a top or bottom face; a face made of one quad's own corners is that quad's side face however it leans (a
    // side the join lean pushes past the up rule); the up is the nearest socket's own, a part's as a key's
    if (Math.abs(dot(nn, F.ups[F.nearestSocket(c)])) >= cosUp && !onQuadCorners(p)) continue;
    let best = nearestQuadOf(p);
    let run: number[] | null = null;
    if (best < 0) {
      // a side face spanning a run of quads: a run of bodies whose outer sides lie in one plane (a
      // chain of blank sockets turned only about their own x axis, and the key it hangs from) is merged by Manifold into
      // one coplanar face and triangulated across the perimeter's corners, so one triangle can reach over several quads;
      // its vertices and its centre each lie on the band, on one short run of consecutive quads, and it is band
      const per = p.map((x) => nearestQuadOf([x]));
      const atC = nearestQuadOf([c]);
      if (atC >= 0 && per.every((q) => q >= 0)) {
        const off = (q: number) => ((q - atC + m + Math.floor(m / 2)) % m) - Math.floor(m / 2);
        const offs = per.map(off);
        const lo = Math.min(...offs), hi = Math.max(...offs);
        if (hi - lo <= SPAN_RUN_MAX) {
          best = atC; spanning++;
          run = Array.from({ length: hi - lo + 1 }, (_, k) => (atC + lo + k + m) % m);
        }
      }
    }
    if (best < 0) continue;
    if (NOT_BAND_KINDS.has(W.kind[t])) { keptByKind++; continue; }
    bandOf[t] = best; live[t] = false;
    if (run) { runOf.set(t, run); for (const q of run) bandCount[q]++; } else bandCount[best]++;
  }
  const scanned = bandOf.reduce((a, b) => a + (b >= 0 ? 1 : 0), 0);

  // ---- the opening: two loops, top and bottom; pinches, ears and islands are the union's hairline
  //      seam faces and are taken into the band, the walk repeats
  const repaired: BandRepair[] = [];
  let restored = 0;
  const altitude = (t: number): number => {
    const p = tp(t);
    return len3(cross(sub(p[1], p[0]), sub(p[2], p[0]))) / Math.max(len3(sub(p[1], p[0])), len3(sub(p[2], p[0])), len3(sub(p[2], p[1])));
  };
  // the quads a face's vertices lie on, when every vertex lies on one short run of them (the run, else null)
  const vertexRunOf = (p: Vec3[]): number[] | null => {
    const per = p.map((x) => nearestQuadOf([x]));
    if (per.some((q) => q < 0)) return null;
    const off = (q: number) => ((q - per[0] + m + Math.floor(m / 2)) % m) - Math.floor(m / 2);
    const offs = per.map(off);
    const lo = Math.min(...offs), hi = Math.max(...offs);
    return hi - lo <= SPAN_RUN_MAX ? Array.from({ length: hi - lo + 1 }, (_, k) => (per[0] + lo + k + m) % m) : null;
  };
  const takeInto = (t: number, u: number, why: 'pinch' | 'ear' | 'spike' | 'island'): boolean => {
    const e = nearestQuadOf(tp(t));
    // a pinch at a body corner past the plan's corner: a web hull face from one key's corner to the next key's
    // body corner, which stands a little along that key's socket side; each vertex is on the band, its centre on no quad.
    // Only a face of a band kind is taken by its vertices: a socket on the outline by two sides has three corners on
    // the perimeter, and its own top, bottom or inner face is not the wall's side however its vertices lie
    const run = e < 0 && why === 'pinch' && !NOT_BAND_KINDS.has(W.kind[t]) ? vertexRunOf(tp(t)) : null;
    if (e < 0 && !run) return false;
    if (run) { bandOf[t] = run[0]; runOf.set(t, run); for (const q of run) bandCount[q]++; live[t] = false; }
    else { bandOf[t] = e; bandCount[e]++; live[t] = false; }
    repaired.push({ why, at: pv(W, u), altitudeMm: altitude(t) });
    return true;
  };
  const describeV = (u: number): string => {
    const p = pv(W, u);
    const k = F.socketOfPt(p, 0.05);
    return `vertex ${u} (${p.map((x) => x.toFixed(2)).join(', ')})${k >= 0 ? ` = ${F.sockets[k].keyId} local (${F.loc(p, k).map((x) => x.toFixed(2)).join(', ')})` : ` near ${F.sockets[F.nearestSocket(p)].keyId}`}`;
  };
  let loops!: number[][];
  for (let pass = 0; ; pass++) {
    const dirEdges = new Set<string>();
    for (let t = 0; t < T.length; t++) if (live[t]) for (let e = 0; e < 3; e++) dirEdges.add(`${T[t][e]}>${T[t][(e + 1) % 3]}`);
    const bd = new Set<string>();
    const next = new Map<number, number>();
    W.bd = bd;
    const pinched = new Set<number>();
    for (const key of dirEdges) {
      const [u, v] = key.split('>').map(Number);
      if (!dirEdges.has(`${v}>${u}`)) { bd.add(key); if (next.has(u)) pinched.add(u); next.set(u, v); }
    }
    let took = 0;
    if (pinched.size) {
      for (const u of pinched) for (let t = 0; t < T.length; t++) if (live[t] && T[t].includes(u) && takeInto(t, u, 'pinch')) took++;
      if (!took || pass >= 8) {
        throw new Error(`the opening pinches at ${pinched.size} vertices: ${[...pinched].map(describeV).join('; ')}`);
      }
      continue;
    }
    // hairline ears: a live face with two boundary edges and all three vertices within clusterMm;
    // and hairline spikes: a live face under clusterMm altitude whose two boundary edges meet at
    // under SPIKE_DEG, so the opening runs out along the sliver and straight back (a mirrored
    // board's union seam can leave one the length of a web edge; the skin folds over it)
    let ears = 0;
    for (let t = 0; t < T.length; t++) {
      if (!live[t]) continue;
      const tri = T[t];
      const onBdEdge = [0, 1, 2].map((e) => { const a = tri[e], b = tri[(e + 1) % 3]; return bd.has(`${a}>${b}`) || bd.has(`${b}>${a}`); });
      const onBd = onBdEdge.filter(Boolean).length;
      if (onBd < 2) continue;
      const p = tri.map((i) => pv(W, i));
      if (len3(sub(p[1], p[0])) < clusterMm && len3(sub(p[2], p[0])) < clusterMm && len3(sub(p[2], p[1])) < clusterMm && takeInto(t, tri[0], 'ear')) { ears++; took++; continue; }
      if (onBd !== 2 || altitude(t) >= clusterMm) continue;
      const k = onBdEdge.findIndex((x, e) => x && onBdEdge[(e + 2) % 3]); // both boundary edges meet at tri[k]
      const u = sub(p[(k + 1) % 3], p[k]), w = sub(p[(k + 2) % 3], p[k]);
      const deg = (Math.acos(Math.max(-1, Math.min(1, dot(u, w) / (len3(u) * len3(w) || 1)))) * 180) / Math.PI;
      if (deg < SPIKE_DEG && takeInto(t, tri[k], 'spike')) { ears++; took++; }
    }
    if (ears) continue;
    loops = [];
    const seen = new Set<number>();
    for (const [s0] of next) {
      if (seen.has(s0)) continue;
      const lp = [s0]; seen.add(s0);
      for (let cur = next.get(s0)!; cur !== s0; cur = next.get(cur)!) {
        lp.push(cur); seen.add(cur);
        if (lp.length > next.size) throw new Error(`the opening boundary does not close from ${describeV(s0)}`);
      }
      loops.push(lp);
    }
    if (loops.length === 2) break;
    // a small extra loop: an island of live hairline faces (taken), or a hole wrongly cut (given back)
    for (const lp of loops.filter((l) => l.length < 8)) {
      const onLoop = new Set(lp);
      const liveHere = T.map((_, ti) => ti).filter((ti) => live[ti] && T[ti].some((v) => onLoop.has(v)));
      const removedHere = T.map((_, ti) => ti).filter((ti) => !live[ti] && bandOf[ti] >= 0 && T[ti].every((v) => onLoop.has(v)));
      if (liveHere.length && liveHere.every((ti) => nearestQuadOf(tp(ti)) >= 0)) {
        for (const ti of liveHere) if (takeInto(ti, lp[0], 'island')) took++;
      } else if (removedHere.length) {
        for (const ti of removedHere) { for (const q of runOf.get(ti) ?? [bandOf[ti]]) bandCount[q]--; bandOf[ti] = -1; live[ti] = true; restored++; took++; }
      }
    }
    if (!took || pass >= 8) {
      throw new Error(`the opening has ${loops.length} loops (${loops.map((l) => l.length).join(', ')} vertices), expected 2: ${loops.filter((l) => l.length < 8).map((lp) => lp.map(describeV).join('; ')).join(' | ')}`);
    }
  }

  const facesByKind = zeroByKind(), edgesByKind = zeroByKind();
  bandCount.forEach((c, e) => { facesByKind[kinds[e]] += c; edgesByKind[kinds[e]]++; });
  const emptyEdges = bandCount.map((c, e) => (c === 0 ? e : -1)).filter((e) => e >= 0);
  const total = bandOf.reduce((a, b) => a + (b >= 0 ? 1 : 0), 0);
  log.push(`band: ${total} face triangles removed (${PERIMETER_EDGE_KINDS.map((k) => `${k} ${facesByKind[k]} faces on ${edgesByKind[k]} edges`).join(', ')}; ${scanned} by the quad-and-normal scan (${spanning} spanning a run of quads, counted on each), ${keptByKind} refused by their plate kind, ${repaired.length} hairline faces by the repair, ${restored} given back)${emptyEdges.length ? `; EDGES WITH NO FACE: ${emptyEdges.join(', ')}` : '; every edge found at least one face'}`);
  if (repaired.length) {
    log.push(`band repair: [${repaired.map((r) => { const k = F.socketOfPt(r.at, 0.05); return `${r.why} at ${k >= 0 ? `${F.sockets[k].keyId} local (${F.loc(r.at, k).map((x) => x.toFixed(2)).join(', ')})` : `(${r.at.map((x) => x.toFixed(2)).join(', ')})`}: ${r.altitudeMm.toFixed(3)} mm altitude`; }).join('; ')}]`);
  }
  const meanZ = (lp: number[]): number => lp.reduce((a, i) => a + W.V[3 * i + 2], 0) / lp.length;
  const [topLoop, botLoop] = meanZ(loops[0]) > meanZ(loops[1]) ? loops : [loops[1], loops[0]];
  const toCCW = (lp: number[]): number[] => (signedArea(lp.map((i) => [W.V[3 * i], W.V[3 * i + 1]] as Vec2)) < 0 ? [...lp].reverse() : lp);
  log.push(`opening: top loop ${topLoop.length} vertices (${m} perimeter corners + ${topLoop.length - m} the union's seams and the caps put on the rim), bottom loop ${botLoop.length}; mean z ${meanZ(topLoop).toFixed(2)} / ${meanZ(botLoop).toFixed(2)}`);
  return { topRim: toCCW(topLoop), botRim: toCCW(botLoop), emptyEdges };
}

/** Indexes the live triangle on every boundary edge (after the band, before any foot is inserted). */
export function indexBoundary(W: WallSoup): void {
  W.bdTriOf = new Map<string, number>();
  for (let t = 0; t < W.T.length; t++) {
    if (!W.live[t]) continue;
    for (let e = 0; e < 3; e++) {
      const a = W.T[t][e], b = W.T[t][(e + 1) % 3];
      if (W.bd.has(`${a}>${b}`)) W.bdTriOf.set(edgeKey(a, b), t);
    }
  }
}

/** Every undirected edge of the live plate (taken once, before either skin inserts a foot). */
export function plateEdgeSet(W: WallSoup): Set<string> {
  const s = new Set<string>();
  for (let t = 0; t < W.T.length; t++) if (W.live[t]) for (let e = 0; e < 3; e++) s.add(edgeKey(W.T[t][e], W.T[t][(e + 1) % 3]));
  return s;
}

/** Inserts vertex `mid` into boundary edge u-v: its one live triangle is split, no T-junction. */
export function splitBoundaryEdge(W: WallSoup, u: number, v: number, mid: number): void {
  const t = W.bdTriOf.get(edgeKey(u, v));
  if (t === undefined) throw new Error(`no live triangle on the boundary edge ${u}-${v} at (${pv(W, u).map((x) => x.toFixed(2)).join(', ')})`);
  const tri = W.T[t];
  for (let e = 0; e < 3; e++) {
    const p = tri[e], q = tri[(e + 1) % 3], r = tri[(e + 2) % 3];
    if ((p === u && q === v) || (p === v && q === u)) {
      W.T[t] = [p, mid, r];
      W.T.push([mid, q, r]);
      W.live.push(true);
      W.kind.push(W.kind[t]);
      W.bdTriOf.delete(edgeKey(u, v));
      W.bdTriOf.set(edgeKey(p, mid), t);
      W.bdTriOf.set(edgeKey(mid, q), W.T.length - 1);
      // A hairline triangle can carry a second boundary edge (a webbed thumb key's rim). Its edge q-r lies on the new
      // half, so the entry moves with it, or a later foot on q-r finds no live triangle.
      if (W.bdTriOf.get(edgeKey(q, r)) === t) W.bdTriOf.set(edgeKey(q, r), W.T.length - 1);
      W.bd.delete(`${p}>${q}`);
      W.bd.add(`${p}>${mid}`);
      W.bd.add(`${mid}>${q}`);
      return;
    }
  }
  throw new Error(`the boundary edge ${u}-${v} is not on its live triangle ${t}`);
}

interface SkinStitch {
  tris: CTri[];
  /** The last row's directed edges as the skin's triangles run them. */
  lastRowEdges: Set<string>;
  cells: number;
  quads: number;
  clusterTris: number;
}

/**
 * Stitches one skin: each first-row cell takes the whole rim path between its two feet (hairline
 * clusters closed by their own fan first) and is zippered to the two first samples by the shortest
 * cross edge; the rows below are quads. The skin is then wound against the plate's boundary.
 */
export function stitchSkin(
  W: WallSoup,
  S: number[][],
  footIdx: number[],
  newRim: number[],
  plateEdges: Set<string>,
  clusterMm: number,
): SkinStitch {
  const D = S.length;
  const NR = newRim.length;
  const NROWS = S[0].length - 1;
  const P = (i: number): Vec3 => pv(W, i);
  const skinTris: CTri[] = [];
  let cells = 0, quads = 0, clusterTris = 0;
  let firstEdge: [number, number] | null = null;
  for (let j = 0; j < D; j++) {
    const jn = (j + 1) % D;
    const a = footIdx[j], b = footIdx[jn];
    const pathV: number[] = [newRim[a]];
    if (a !== b) for (let x = (a + 1) % NR; ; x = (x + 1) % NR) { pathV.push(newRim[x]); if (x === b) break; }
    const reduced: number[] = [pathV[0]];
    for (let x = 1; x < pathV.length;) {
      const cur = reduced[reduced.length - 1];
      let e = x;
      while (e < pathV.length - 1 && len3(sub(P(pathV[e]), P(cur))) < clusterMm) e++;
      if (e - x >= 2 && !plateEdges.has(edgeKey(cur, pathV[e - 1]))) {
        for (let i = x; i + 1 <= e - 1; i++) { skinTris.push([cur, pathV[i], pathV[i + 1]]); clusterTris++; }
        reduced.push(pathV[e - 1]);
        x = e;
      } else {
        reduced.push(pathV[x]);
        x++;
      }
    }
    for (let x = 0; x + 1 < reduced.length; x++) if (!firstEdge && len3(sub(P(reduced[x]), P(reduced[x + 1]))) > 1) firstEdge = [reduced[x], reduced[x + 1]];
    const Q = [S[j][1], S[jn][1]];
    let pi = 0, qi = 0;
    while (pi < reduced.length - 1 || qi < Q.length - 1) {
      const dP = pi < reduced.length - 1 ? len3(sub(P(reduced[pi + 1]), P(Q[qi]))) : Infinity;
      const dQ = qi < Q.length - 1 ? len3(sub(P(reduced[pi]), P(Q[qi + 1]))) : Infinity;
      const advP = pi < reduced.length - 1 && (qi >= Q.length - 1 || dP <= dQ);
      skinTris.push(advP ? [reduced[pi], reduced[pi + 1], Q[qi]] : [reduced[pi], Q[qi + 1], Q[qi]]);
      if (advP) pi++; else qi++;
    }
    cells++;
    for (let k = 1; k < NROWS; k++) {
      skinTris.push([S[j][k], S[jn][k], S[jn][k + 1]], [S[j][k], S[jn][k + 1], S[j][k + 1]]);
      quads++;
    }
  }
  if (!firstEdge) throw new Error(`no rim edge over 1 mm in any of the skin's ${D} first-row cells`);
  const flip = W.bd.has(`${firstEdge[0]}>${firstEdge[1]}`);
  let orientBad = 0;
  const tris: CTri[] = [];
  for (const t of skinTris) {
    const tt: CTri = flip ? [t[0], t[2], t[1]] : t;
    for (let e = 0; e < 3; e++) if (W.bd.has(`${tt[e]}>${tt[(e + 1) % 3]}`)) orientBad++;
    tris.push(tt);
  }
  if (orientBad) throw new Error(`${orientBad} skin triangle edges run with the plate boundary instead of against it`);
  const lastRowEdges = new Set<string>();
  for (let j = 0; j < D; j++) {
    const jn = (j + 1) % D;
    const p = S[j][NROWS], q = S[jn][NROWS];
    lastRowEdges.add(flip ? `${p}>${q}` : `${q}>${p}`);
  }
  return { tris, lastRowEdges, cells, quads, clusterTris };
}

/** The floor: the annulus between the inner ring I and the outer ring O, zippered by the shortest
 * cross edge from the nearest pair, each triangle wound against the skins' last-row edges. */
export function stitchFloor(W: WallSoup, I: number[], O: number[], lastRowEdges: Set<string>): { tris: CTri[]; maxCrossMm: number } {
  const P = (i: number): Vec3 => pv(W, i);
  const DI = I.length, DO = O.length;
  let j0 = 0, bd0 = Infinity;
  for (let j = 0; j < DO; j++) { const d = len3(sub(P(O[j]), P(I[0]))); if (d < bd0) { bd0 = d; j0 = j; } }
  const orient = (t: CTri): CTri => {
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3];
      if (lastRowEdges.has(`${a}>${b}`)) return [t[0], t[2], t[1]];
      if (lastRowEdges.has(`${b}>${a}`)) return t;
    }
    throw new Error(`a floor triangle at (${P(t[0]).map((x) => x.toFixed(2)).join(', ')}) shares no edge with a skin`);
  };
  const tris: CTri[] = [];
  let i = 0, j = 0, maxCrossMm = 0;
  while (i < DI || j < DO) {
    const pi = I[i % DI], pin = I[(i + 1) % DI], qj = O[(j0 + j) % DO], qjn = O[(j0 + j + 1) % DO];
    const dP = i < DI ? len3(sub(P(pin), P(qj))) : Infinity;
    const dQ = j < DO ? len3(sub(P(pi), P(qjn))) : Infinity;
    const advP = i < DI && (j >= DO || dP <= dQ);
    maxCrossMm = Math.max(maxCrossMm, len3(sub(P(pi), P(qj))));
    tris.push(orient(advP ? [pi, pin, qj] : [pi, qjn, qj]));
    if (advP) i++; else j++;
  }
  return { tris, maxCrossMm };
}
