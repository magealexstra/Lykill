/**
 * sculptedWalls.rimStations.ts -- the wall's stations on the plate edge: the plate edge, a station at each of its
 * vertices and nowhere else, and the jogs the rim spans. No station reads a floor loop or a column.
 *
 * The plate edge (`plateEdgeOf`) is the opening's top boundary, counter-clockwise in plan, repeats dropped. The stations
 * are the plate edge's vertices and nowhere else (one ribbon per plate edge segment; a straight edge needs two
 * stations, its ends, and a run the footer line bows along is split into more vertices, below). At a vertex the normal
 * turns from the segment before's to the segment after's: turning outward (convex), a fan of stations on the vertex
 * sweeps between them, one per `fanStepRad` of the turn; turning inward (a reflex corner) by half a step or more, a
 * fan the same way sweeping inward from square to the segment before to square to the segment after (its stations
 * share one rim edge, the two rims' miter point, `rimFrames` in `sculptedWalls.rim.ts`, and its floor ends spread
 * along the footer line between its two faces' places, `footerEnds`), unless the footer line swallows the corner
 * (`reflexCorners` in `sculptedWalls.footer.ts`, the caller's `swallowed` vertices): then ONE station on
 * the bisector, on the same miter point; by under half a step either way, one station on the angle's bisector. Every
 * reflex corner's stations carry its two faces' outward normals and rises (`faces`), for the miter point.
 *
 * THE WALL FOLLOWS THE PERIMETER WHEREVER IT COMES FROM. A station's up is the perimeter's own surface: each plate edge
 * segment's surface is the live plate triangle on it (`plateEdgeOf`), so a socket's top plane where the edge is that
 * socket's side, a web triangle's plane where it is a web's, a fill's where it is a fill's, a part's top where it is
 * the part's own side; never a socket's up read by ownership. The surfaces are blended along the edge's plan arc by a
 * Gaussian of `UP_BLEND_SIGMA_MM`, each segment weighed by its plan length (`vertexUps`): it blends surfaces, not
 * owners, and every station of a vertex takes the vertex's. A station's direction is never the surface's: it is the
 * plan's, square to the segments either side, and a plumb step of the plate edge (a segment with no plan length, a
 * surface that may stand vertical) takes it from the edge with plan length beside it (`plateEdgeStations`). The
 * station's socket (`owner`) names it in the log and nothing more.
 *
 * Stations along a run: a plate edge segment is straight, but the footer line its two ends land on can bow away
 * from their chord. Where it bows by more than the facet rule, the caller splits the
 * segment into even pieces (`plateEdgeWithRuns` while it judges, `splitPlateRuns` once settled: each new point a real
 * plate edge vertex in the soup, its boundary triangle split, on its segment's surface, its socket the nearer end's), and
 * passes the new vertices as `along`: each takes one station with the run's direction, like any vertex with no turn,
 * marked `along` so its floor end is spread by arc length along the line between the run's two ends (`footerEnds`).
 *
 * The jogs the rim spans by extension: a JOG is a reflex vertex and a convex vertex joined by one segment (the
 * step), the runs either side parallel and offset by under `JOG_SPAN_MM` (`plateJogs`). Each of its two vertices
 * gets ONE station with the runs' outward direction, no pair and no fan: the step stops being a perimeter segment
 * of the rim and nothing is mitered there. The reflex vertex is always the recessed one (the loop turns out onto
 * the protruding run there, or back from it); the rim pushes its edge out to the protruding side's edge line
 * (`jogFrames`, `sculptedWalls.rim.ts`). A wider offset is a corner with its own face.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { PlateEdge, WallSoup } from './sculptedWalls.types';
import { add, cross, edgeKey, nrm, sub } from './sculptedWalls.geom';
import { pv, splitBoundaryEdge } from './sculptedWalls.stitch';
import type { RimOwners } from './sculptedWalls.feet';
import { JOG_PARALLEL_RAD, JOG_SPAN_MM } from '../sculptedPlate/sculptedPlate.jog';

/** A jog the rim spans: its two stations (`recessed`, the reflex vertex's; `protruding`, the convex vertex's), the
 * first of them round the loop (`first`: the piece from it to the next column is the step's), the runs' offset, mm,
 * and the rise of the run at the recessed vertex along the loop's way (`runRise`, mm per plan mm). */
export interface RimJog { recessed: number; protruding: number; first: number; offsetMm: number; runRise: number }

/** A reflex corner's two faces: each one's outward normal in plan (unit, z 0) and its rise along the loop's way, mm
 * per plan mm (its segment's: the face's rim edge line runs parallel to it). */
interface CornerFaces { out: [Vec3, Vec3]; rise: [number, number] }

/** The surfaces are blended along the plate edge by a Gaussian of this sigma, truncated at three sigmas, mm. */
const UP_BLEND_SIGMA_MM = 4;

/** The stations, in order round the loop: each one's top (its plate edge vertex's point, or that point pushed out by
 * the plumb rule, `sculptedWalls.plumbTops.ts`), its outward direction in
 * plan (unit), its up (its vertex's, `vertexUps`), its socket (`owner`), its plate edge vertex (`vertex`: equal for the stations that share one
 * top, round a convex or a reflex corner), whether it is one of a reflex corner's fan (`reflex`: its floor ends spread
 * between the faces' places, `footerEnds`), whether it stands along a run (`along`: its floor end spread by
 * arc length between the run's two ends, `footerEnds`), at a reflex corner (fan or swallowed) the faces before and after
 * it (`faces`, else null: the corner's stations share its mitered rim edge, `sculptedWalls.rim.ts`), and the jogs the
 * rim spans. */
export interface RimStations { top: Vec3[]; out: Vec3[]; up: Vec3[]; owner: number[]; vertex: number[]; reflex: boolean[]; along: boolean[]; faces: (CornerFaces | null)[]; jogs: RimJog[] }

/** Twice the signed plan area of a loop (positive: counter-clockwise). */
const planArea2 = (q: Vec3[]): number => q.reduce((a, p, i) => { const r = q[(i + 1) % q.length]; return a + p[0] * r[1] - r[0] * p[1]; }, 0);

/** The unit normal of the soup's live triangle on the boundary edge `a`-`b`, as wound (the plate's outward side). */
function surfaceOn(W: WallSoup, a: number, b: number): Vec3 {
  const t = W.bdTriOf.get(edgeKey(a, b));
  if (t === undefined) throw new Error(`no live triangle on the plate edge ${a}-${b} at (${pv(W, a).map((x) => x.toFixed(2)).join(', ')})`);
  const [p, q, r] = W.T[t].map((i) => pv(W, i));
  return nrm(cross(sub(q, p), sub(r, p)));
}

/** The plate edge from an opening's boundary loop (`rim`, soup vertex ids), each segment with its surface. The walk
 * starts at a vertex whose point differs from the one before it, so each vertex kept is entered by a boundary edge from
 * the vertex kept before it, and that edge's triangle is the segment's surface. */
export function plateEdgeOf(W: WallSoup, rim: number[]): PlateEdge {
  const n = rim.length;
  const same = (a: Vec3, b: Vec3): boolean => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9 && Math.abs(a[2] - b[2]) < 1e-9;
  let s = 0;
  while (s < n - 1 && same(pv(W, rim[(s - 1 + n) % n]), pv(W, rim[s]))) s++;
  const ids: number[] = [], points: Vec3[] = [], into: [number, number][] = [];
  for (let c = 0; c < n; c++) {
    const i = (s + c) % n, q = pv(W, rim[i]);
    if (points.length && same(points[points.length - 1], q)) continue;
    ids.push(rim[i]);
    points.push(q);
    into.push([rim[(i - 1 + n) % n], rim[i]]);
  }
  while (points.length > 1 && same(points[0], points[points.length - 1])) { points.pop(); ids.pop(); into.pop(); }
  const R = points.length;
  const surface = points.map((_, k) => surfaceOn(W, ...into[(k + 1) % R]));
  if (planArea2(points) >= 0) return { ids, points, surface };
  // Reversed, segment k runs between the vertices that were R - 1 - k and R - 2 - k.
  return { ids: ids.reverse(), points: points.reverse(), surface: surface.map((_, k) => surface[(2 * R - 2 - k) % R]) };
}

/** Each plate edge vertex's up: the segments' surfaces blended along the edge's plan arc (see the header), each
 * segment sampled no more than `spacingMm` apart in plan and weighed by its plan length. */
export function vertexUps(edge: PlateEdge, spacingMm: number): Vec3[] {
  const P = edge.points, R = P.length;
  const sP = [0];
  for (let k = 1; k <= R; k++) sP.push(sP[k - 1] + Math.hypot(P[k % R][0] - P[k - 1][0], P[k % R][1] - P[k - 1][1]));
  const L = sP[R], sig = UP_BLEND_SIGMA_MM;
  const at: number[] = [], w: number[] = [], n: Vec3[] = [];
  for (let k = 0; k < R; k++) {
    const len = sP[k + 1] - sP[k];
    if (!(len > 0)) continue;
    const m = Math.ceil(len / spacingMm);
    for (let i = 0; i < m; i++) { at.push(sP[k] + ((i + 0.5) / m) * len); w.push(len / m); n.push(edge.surface[k]); }
  }
  return sP.slice(0, R).map((a) => {
    let acc: Vec3 = [0, 0, 0];
    for (let l = 0; l < at.length; l++) {
      let ds = Math.abs(at[l] - a);
      ds = Math.min(ds, L - ds);
      if (ds > 3 * sig) continue;
      acc = add(acc, n[l], w[l] * Math.exp(-(ds * ds) / (2 * sig * sig)));
    }
    return nrm(acc);
  });
}

/** How the stations are laid: a convex fan's angle step and a reflex fan's, radians (a convex fan spreads over the
 * footer line's outside round, as wide as the reach; a reflex fan over its inside round, as wide as the footer's
 * smoothing radius, so it takes fewer stations for the same spacing at the floor), and the greatest plan spacing of
 * the surface blend's samples along a segment, mm (`vertexUps`). */
interface StationSpacing { fanStepRad: number; reflexStepRad: number; blendSpacingMm: number }

/** The stations on the plate edge (see the header); a reflex vertex in `swallowed` takes one station on the bisector
 * instead of a fan; a vertex in `along` was put on a run by `splitPlateRuns` (both sets soup vertex ids). */
export function plateEdgeStations(edge: PlateEdge, owners: RimOwners, sp: StationSpacing, swallowed: ReadonlySet<number>, along: ReadonlySet<number>): RimStations {
  const { ids, points: P } = edge;
  const R = P.length;
  const sP = [0];
  for (let k = 1; k <= R; k++) sP.push(sP[k - 1] + Math.hypot(P[k % R][0] - P[k - 1][0], P[k % R][1] - P[k - 1][1]));
  const segOut = (k: number): Vec3 => {
    const a = P[((k % R) + R) % R], b = P[(((k + 1) % R) + R) % R];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    return l > 1e-12 ? [dy / l, -dx / l, 0] : [0, 0, 0];
  };
  // A plumb step of the plate edge (a segment with no plan length) has no outward direction: a vertex reads before it
  // the nearest segment with plan length behind it, and a vertex a plumb step leaves from carries that on (no turn
  // there; the step's foot turns), so every station's direction is a unit plan vector (the loop encloses an area, so
  // it has such a segment). A segment's rise along the loop's way is read only on one with plan length.
  const hasPlan = (k: number): boolean => { const o = segOut(k); return o[0] !== 0 || o[1] !== 0; };
  const wrap = (k: number): number => ((k % R) + R) % R;
  const segBefore = (k: number): number => { let i = k - 1; while (!hasPlan(i)) i--; return wrap(i); };
  const segAfter = (k: number): number => (hasPlan(k) ? wrap(k) : segBefore(k));
  const outBefore = (k: number): Vec3 => segOut(segBefore(k));
  const outAfter = (k: number): Vec3 => segOut(segAfter(k));
  const rise = (i: number): number => (P[(i + 1) % R][2] - P[i][2]) / (sP[i + 1] - sP[i]);
  const rot = (v: Vec3, a: number): Vec3 => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), 0];
  const ups = vertexUps(edge, sp.blendSpacingMm);
  const top: Vec3[] = [], out: Vec3[] = [], up: Vec3[] = [], owner: number[] = [], vertex: number[] = [], reflex: boolean[] = [], onRun: boolean[] = [], faces: (CornerFaces | null)[] = [], atVertex: number[] = [];
  const turn = P.map((_, k) => {
    const nIn = outBefore(k), nOut = outAfter(k);
    return Math.atan2(nIn[0] * nOut[1] - nIn[1] * nOut[0], nIn[0] * nOut[0] + nIn[1] * nOut[1]);
  });
  const reflexRad = sp.fanStepRad / 2;
  const jogs = plateJogs(P, turn, reflexRad);
  const jogOut = new Map<number, Vec3>();
  for (const { a, b } of jogs) { const o = nrm(add(outBefore(a), outAfter(b))); jogOut.set(a, o); jogOut.set(b, o); }
  const push = (o: Vec3, k: number, inFan = false, corner: CornerFaces | null = null): void => { top.push(P[k]); out.push(o); up.push(ups[k]); owner.push(owners.ownerOf(ids[k])); vertex.push(k); reflex.push(inFan); onRun.push(along.has(ids[k])); faces.push(corner); };
  for (let k = 0; k < R; k++) {
    // The vertex: one station with the runs' direction (a jog's), one on the bisector (a slight turn, a vertex along a
    // run, or a reflex corner the footer line swallows), else a fan (convex, or reflex sweeping inward). No station
    // between two vertices: the segment is one ribbon.
    const nIn = outBefore(k), nOut = outAfter(k);
    const corner: CornerFaces = { out: [nIn, nOut], rise: [rise(segBefore(k)), rise(segAfter(k))] };
    const th = turn[k];
    atVertex.push(top.length);
    const jo = jogOut.get(k);
    if (jo) push(jo, k);
    else if (Math.abs(th) < reflexRad) push(nrm(add(nIn, nOut)), k);
    else if (th < 0 && swallowed.has(ids[k])) push(nrm(add(nIn, nOut)), k, false, corner);
    else {
      const m = Math.max(1, Math.round(Math.abs(th) / (th < 0 ? sp.reflexStepRad : sp.fanStepRad)));
      for (let i = 0; i <= m; i++) push(rot(nIn, (th * i) / m), k, th < 0, th < 0 ? corner : null);
    }
  }
  // The jogs, as stations: each vertex has one, the first round the loop starts the step's piece; the recessed side's
  // run is the segment before it when it comes first, else the one after it.
  const rimJogs = jogs.map(({ a, b, reflexAt, offsetMm }): RimJog => {
    const sa = atVertex[a], sb = atVertex[b];
    return { recessed: reflexAt === a ? sa : sb, protruding: reflexAt === a ? sb : sa, first: sa, offsetMm, runRise: rise(reflexAt === a ? segBefore(a) : segAfter(b)) };
  });
  return { top, out, up, owner, vertex, reflex, along: onRun, faces, jogs: rimJogs };
}

/**
 * The plate edge's jogs (see the header): per segment `a` to `b` of the loop `P` (`turn` the signed turn at each
 * vertex, radians), one end turning inward by `reflexRad` or more (a reflex vertex) and the other outward by as much
 * (a convex one), the two turns cancelling to `JOG_PARALLEL_RAD` (the runs before `a` and after `b` parallel), and the runs'
 * offset (the step along their outward direction) under `JOG_SPAN_MM`. A vertex belongs to one jog at most, the
 * first found round the loop. Returns each with its reflex vertex and the offset, mm.
 */
function plateJogs(P: Vec3[], turn: number[], reflexRad: number): { a: number; b: number; reflexAt: number; offsetMm: number }[] {
  const R = P.length;
  const taken = new Set<number>();
  const found: { a: number; b: number; reflexAt: number; offsetMm: number }[] = [];
  for (let a = 0; a < R; a++) {
    const b = (a + 1) % R;
    if (taken.has(a) || taken.has(b)) continue;
    const ta = turn[a], tb = turn[b];
    const reflexAt = ta <= -reflexRad && tb >= reflexRad ? a : tb <= -reflexRad && ta >= reflexRad ? b : -1;
    if (reflexAt < 0 || Math.abs(ta + tb) > JOG_PARALLEL_RAD) continue;
    // The offset: the step along the run before's outward normal (the run after's is the same).
    const sx = P[b][0] - P[a][0], sy = P[b][1] - P[a][1];
    const before = P[(a - 1 + R) % R];
    const rx = P[a][0] - before[0], ry = P[a][1] - before[1], rl = Math.hypot(rx, ry);
    if (!(rl > 1e-12)) continue;
    const offsetMm = Math.abs((sx * ry - sy * rx) / rl);
    if (!(offsetMm < JOG_SPAN_MM)) continue;
    taken.add(a); taken.add(b);
    found.push({ a, b, reflexAt, offsetMm });
  }
  return found;
}

/** The points that split plate edge segments into even pieces (see the header): per segment `k` of
 * `edge` (vertex `k` to `k + 1`) in `pieces`, its count of pieces, each point between them with its fraction `u` along
 * the segment, in order. */
function runPoints(edge: PlateEdge, pieces: ReadonlyMap<number, number>): { k: number; u: number; q: Vec3 }[] {
  const R = edge.points.length;
  const found: { k: number; u: number; q: Vec3 }[] = [];
  for (const [k, m] of [...pieces].sort((a, b) => a[0] - b[0])) {
    const pa = edge.points[k], pb = edge.points[(k + 1) % R];
    for (let i = 1; i < m; i++) found.push({ k, u: i / m, q: add(pa, sub(pb, pa), i / m) });
  }
  return found;
}

/** A point on segment `k` at `u` takes the nearer end's socket. */
function setRunOwner(owners: RimOwners, edge: PlateEdge, k: number, u: number, id: number): void {
  const a = edge.ids[k], b = edge.ids[(k + 1) % edge.ids.length];
  owners.set(id, u < 0.5 ? owners.ownerOf(a) : owners.ownerOf(b));
}

/** The plate edge with its segments in `pieces` split (see `runPoints`), as the stations read it, the soup untouched:
 * each new point a stand-in vertex id (negative, its socket set on `owners`) on its segment's surface, the new edge's
 * vertex per old one (`index`), and the stand-ins (`along`). The caller judges the runs on it; `splitPlateRuns` then puts the points in
 * the soup. */
export function plateEdgeWithRuns(edge: PlateEdge, pieces: ReadonlyMap<number, number>, owners: RimOwners): { edge: PlateEdge; index: number[]; along: Set<number> } {
  const extra = runPoints(edge, pieces);
  const ids: number[] = [], points: Vec3[] = [], surface: Vec3[] = [], index: number[] = [], along = new Set<number>();
  let e = 0;
  for (let k = 0; k < edge.ids.length; k++) {
    index.push(ids.length);
    ids.push(edge.ids[k]);
    points.push(edge.points[k]);
    surface.push(edge.surface[k]);
    for (; e < extra.length && extra[e].k === k; e++) {
      const id = -1 - e;
      setRunOwner(owners, edge, k, extra[e].u, id);
      ids.push(id);
      points.push(extra[e].q);
      surface.push(edge.surface[k]);
      along.add(id);
    }
  }
  return { edge: { ids, points, surface }, index, along };
}

/**
 * The same split put in the soup (see the header): each point a real vertex on its segment (its boundary triangle
 * split, `splitBoundaryEdge`, so its pieces keep its surface; its socket as `plateEdgeWithRuns` gives it) and in the opening's boundary loop
 * `rim` (soup ids, either way round; the boundary edge split is the one into the segment's far end, from the
 * segment's near end or a vertex at the same point). Returns the new loop and the vertices put in.
 */
export function splitPlateRuns(W: WallSoup, rim: number[], edge: PlateEdge, pieces: ReadonlyMap<number, number>, owners: RimOwners): { rim: number[]; added: number[] } {
  const loop = rim.slice(), added: number[] = [];
  const R = edge.ids.length;
  const at = (i: number): number => ((i % loop.length) + loop.length) % loop.length;
  const samePt = (u: number, v: number): boolean => { const p = pv(W, u), q = pv(W, v); return Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9 && Math.abs(p[2] - q[2]) < 1e-9; };
  const extra = runPoints(edge, pieces);
  for (let e = 0; e < extra.length; ) {
    const k = extra[e].k;
    const a = edge.ids[k], b = edge.ids[(k + 1) % R];
    const ib = loop.indexOf(b);
    const back = samePt(loop[at(ib - 1)], a);
    if (!back && !samePt(loop[at(ib + 1)], a)) throw new Error(`plate edge segment ${k} (${a} to ${b}) is not a boundary edge of the opening`);
    let cur = loop[at(back ? ib - 1 : ib + 1)];
    const made: number[] = [];
    for (; e < extra.length && extra[e].k === k; e++) {
      const q = extra[e].q;
      W.V.push(q[0], q[1], q[2]);
      const vi = W.V.length / 3 - 1;
      splitBoundaryEdge(W, cur, b, vi);
      setRunOwner(owners, edge, k, extra[e].u, vi);
      cur = vi;
      made.push(vi);
    }
    // Into the loop between the near vertex and the far end, in the loop's own direction.
    if (back) loop.splice(ib, 0, ...made);
    else loop.splice(ib + 1, 0, ...made.slice().reverse());
    added.push(...made);
  }
  return { rim: loop, added };
}

/** The turn of the loop that matches the plate edge's bottom `bottom` to its top `top` vertex for vertex (the one that
 * brings them nearest in plan, `bottomFeet`'s rule in `sculptedWalls.feet.ts`), or null when their counts differ. */
export function bottomShift(top: PlateEdge, bottom: PlateEdge): number | null {
  const P = top.points, B = bottom.points, R = P.length;
  if (B.length !== R) return null;
  let shift = 0, best = Infinity;
  for (let sh = 0; sh < R; sh++) {
    let d = 0;
    for (let i = 0; i < R && d < best; i++) d += Math.hypot(P[i][0] - B[(i + sh) % R][0], P[i][1] - B[(i + sh) % R][1]);
    if (d < best) { best = d; shift = sh; }
  }
  return shift;
}
