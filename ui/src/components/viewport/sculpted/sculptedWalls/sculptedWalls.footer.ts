/**
 * sculptedWalls.footer.ts -- the footer line and the floor ends on it: pushed out and pulled in so the sharp edges
 * become one smooth line, and the wall's profile ends on that line.
 *
 * The line (`footerLoop`) is the LAST thing built and nothing moves an end off it afterwards. The plate edge's points
 * (the stations' tops, in plan) are each pushed out along their own station's direction by their own reach (the
 * shoulder's past the edge, and a jog's extension, `stationReach`), so the top row stands further out than the thumb
 * front; a reflex
 * fan's pushed points cross and the fill rule unions them. That pushed line is then pushed out by the smoothing radius
 * D and pulled in by D, one Clipper offset pair with round joins (`shell/outline2d` `offsetRound`): every inside
 * corner, inward cusp and step in the reach narrower than D becomes one smooth line. The line runs one way round:
 * where the offset pair hands it back running back along itself, those points are left out (`withoutRetraces`). A
 * station's reach is then what the smooth line gives it.
 *
 * A reflex corner is judged by its own two faces (`reflexCorners`): the vertex
 * pushed out along each face's normal by that face's station reach (the fan's first and last stations' pushed points)
 * and each pushed point placed on the line. In station order and further apart along the line than the caller's
 * `apartMm` the corner is OPEN: it keeps its fan, whose ends spread between those two places, and the faces either side
 * keep their own room on the line. Out of order or closer, the line runs past the corner (the concavity deeper than
 * D): SWALLOWED, and the caller rebuilds the corner as one station on the bisector (`plateEdgeStations`), whose end is
 * placed like any other: its two faces become tapering quads meeting at the corner's floor point. The two places are
 * the stations' own places on the line (`linePlaces`, below), never the nearest points on the whole line.
 *
 * The places (`linePlaces`). A station's place on the line is looked for only on the stretch of line its own plate edge
 * made, between its neighbours' places, never as the nearest point on the whole line: a pushed point in a bay the line
 * bridges (narrower than twice the smoothing radius) or under the plate's far side can lie nearer a wall half the line
 * away than the bay's mouth. The stations whose
 * pushed point is on the line (within `ON_LINE_MM`) hold their places exactly; of those, the most that run round the
 * line once in station order with every step between two of them at most the length of line they made between them are
 * the line's ANCHORS. The bound: the stretch between two anchors is at most their stations' pushed line between them
 * (through every station's pushed point, the plate edge as the line was made from) plus the print tolerance
 * (`PRINT_TOLERANCE_MM`), since the smoothing only ever shortens the line between two of its own points in order (it cuts
 * the pushed line's corners and crossings; a retrace taken out is shorter still); a longer stretch holds line other
 * stations made, and the place that asks for it is not its station's. Every other station's place is its pushed point's
 * nearest on the stretch between the anchors either side of it (`nearestOnStretch`), so every spread below lies inside
 * one such stretch and covers no more line than its stations made. Where the nearest point on the whole line already
 * lies between the neighbours' places, the place is that point.
 *
 * A NARROW BAY (`narrowBays`): a station whose pushed point lies inside the plate edge, past the bay's far side by more
 * than the print tolerance, made no line of its own; its end is spread on the stretch across the bay's mouth like any
 * other station off the line, and the bay is handed back by name (its two sides: the stations from the bay's mouth to
 * the station reaching furthest past the far side, and the station whose plate edge it crosses there; the reach and the
 * bay's width along it) for the caller to
 * report: the build completes, the walls are drawn, and the bar says the walls there cannot reach their floor in the bay.
 *
 * The ends (`footerEnds`): each station's end is its point ON the line, its place (so a fan's stations spread round its
 * round and a straight run's land square); an open reflex
 * fan's ends spread evenly along the line between its faces' places; then the stations' order round the line: a station
 * whose end falls behind the one before takes that one's end; between two ends still on the line and in order (the
 * anchors, a jog's and an open fan's own), the stations off the line, out of order or so taken (a swallowed notch, a
 * narrow bay) are spaced along it by their pushed points' arc length,
 * and a run of ends still collapsed is spread evenly along the
 * line up to the next distinct end, so no two columns share a plan path; last, the stations along a run spread evenly
 * by arc length along the line between the run's two ends, in order. Never a ray square to the
 * segment, which can meet the line far along the next wall.
 *
 * The inner line and the inner ends. The inner line (`footerInnerLine`) is the footer line pulled in by the wall's
 * thickness, one Clipper offset: along a straight stretch the thickness in, square to it; at a convex corner of the line
 * (a station's reach changing at a vertex, a fan's first pushed point) its own sharp corner, where the two stretches'
 * offsets meet; round a concave bend the concentric round. It is one simple loop by construction. Each inner end is
 * the inner line's point that the outer end's place carries to (`innerPlaces`): every inner line vertex has its nearest
 * place on the footer line, its foot; the feet run round the line in the inner line's order (two nearest-point
 * segments to one line never cross), so each outer end's place falls between two vertices' feet and takes the inner
 * line's point between those two vertices by the same fraction. The outer ends are in order round the line, so the
 * inner ends are in order round the inner line: the inner floor ring never steps back on itself, however thick the
 * wall. A place in a convex corner's shadow (on the footer line within the thickness's reach of the corner, which no
 * inner point stands square over) lands beside the inner line's corner. Moved in square to the edge it lies on
 * instead, an end at such a corner and its neighbour past it would cross by up to the thickness times the sine of the
 * corner's turn. A footer line with a neck under twice the thickness wide has no inner line in one piece: the walls
 * refuse it there, by name.
 *
 * The runs: a plate edge segment's two ends land on the line, which can bow away
 * from the chord between them; `chordBows` measures each floor chord's bow, `runPieces` the fewest even pieces of a
 * run that bring every piece's bow under the facet rule. The caller splits the run into them
 * (`sculptedWalls.rimStations.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel, Vec2, Vec3 } from 'manifold-3d';
import { normalizeCcw, offsetRound } from '../../shell/outline2d';
import { cumLen, largest } from './sculptedWalls.geom';

/** How far a station's pushed point may lie from its place on the line and still be on it (the loop's facets read
 * about 0.02 mm), mm. */
const ON_LINE_MM = 0.1;

/** The print tolerance, mm: how much longer than the line its stations made a stretch between two anchors may read and
 * still be theirs (see the header), and how far past a bay's far side a pushed point must lie before the bay is named. */
const PRINT_TOLERANCE_MM = 0.4;

/** A station's top pushed out along its direction by its reach, in plan: the point the footer line was made from. */
const pushedPoint = (top: Vec3, out: Vec3, reachMm: number): Vec2 => [top[0] + out[0] * reachMm, top[1] + out[1] * reachMm];

/** The point of the closed loop at the place `at` (edge index plus fraction, wrapping). */
function pointOnLoop(loop: Vec2[], at: number): Vec2 {
  const L = loop.length;
  const w = ((at % L) + L) % L, k = Math.floor(w), u = w - k;
  const a = loop[k], b = loop[(k + 1) % L];
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

/** The inner line (see the header): the footer line `loop` pulled in by `thicknessMm` (the caller hands the wall's
 * thickness over the glide's cosine, so the floor's edge holds the full thickness across the glided face), round joins of `segments` per
 * turn at its concave bends. Counter-clockwise. Throws, with the place, where a neck of the line is under twice the
 * thickness wide: the pulled-in line parts there and the inner skin has no room to pass. */
export function footerInnerLine(mf: ManifoldToplevel, loop: Vec2[], thicknessMm: number, segments: number): Vec2[] {
  const parts = offsetRound(mf, loop, -thicknessMm, segments);
  if (parts.length === 0) throw new Error(`the footer line is under twice the wall's thickness (${thicknessMm} mm) wide everywhere: the inner skin has no room`);
  if (parts.length > 1) {
    const main = largest(parts);
    const at = parts.find((p) => p !== main)![0];
    throw new Error(`the footer line has a neck under twice the wall's thickness (${thicknessMm} mm) wide near (${at[0].toFixed(1)}, ${at[1].toFixed(1)}): the inner skin has no room to pass there; a thinner wall fits`);
  }
  return normalizeCcw(parts[0]);
}

/** The inner line's point for each place on the footer line (see the header): `mm` along the line from its first
 * point, counter-clockwise. Each inner line vertex's foot on the line, as mm along it, unwrapped round the loop so they
 * run on (in exact arithmetic they never run back; one read behind the one before by the offset's or the float's
 * rounding counts as level with it); a place between two feet takes the point between their vertices by its
 * fraction. */
function innerPlaces(loop: Vec2[], inner: Vec2[]): (mm: number) => Vec2 {
  const { mmOf, lengthMm } = loopArc(loop);
  const m = inner.length;
  const feet: number[] = [];
  for (let k = 0; k < m; k++) {
    const f = mmOf(nearestOnLoop(loop, inner[k]).at);
    if (k === 0) { feet.push(f); continue; }
    const prev = feet[k - 1];
    let d = f - (((prev % lengthMm) + lengthMm) % lengthMm);
    if (d > lengthMm / 2) d -= lengthMm;
    else if (d <= -lengthMm / 2) d += lengthMm;
    feet.push(Math.max(prev, prev + d));
  }
  feet.push(Math.max(feet[m - 1], feet[0] + lengthMm));
  return (mm) => {
    const s = feet[0] + ((((mm - feet[0]) % lengthMm) + lengthMm) % lengthMm);
    let lo = 0, hi = m;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (feet[mid] <= s) lo = mid; else hi = mid; }
    const a = inner[lo], b = inner[(lo + 1) % m], span = feet[lo + 1] - feet[lo];
    const u = span > 1e-12 ? Math.min(1, (s - feet[lo]) / span) : 0;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
}

/** The footer line (see the header): the stations' tops (`tops`, plan read) each pushed out along its direction
 * (`out`) by its reach (`reachMm`), then pushed out by `smoothingMm` and pulled in by it, round joins of `segments`
 * per turn. Counter-clockwise. */
export function footerLoop(mf: ManifoldToplevel, tops: Vec3[], out: Vec3[], reachMm: number[], smoothingMm: number, segments: number): Vec2[] {
  const pushed = tops.map((p, j) => pushedPoint(p, out[j], reachMm[j]));
  const plan = pushed.filter((q, k) => k === 0 || Math.hypot(q[0] - pushed[k - 1][0], q[1] - pushed[k - 1][1]) > 1e-6);
  // The first offset also unions the crossings a reflex fan leaves in the pushed line.
  const wide = largest(offsetRound(mf, plan, smoothingMm, segments));
  return withoutRetraces(normalizeCcw(smoothingMm > 0 ? largest(offsetRound(mf, wide, -smoothingMm, segments)) : wide));
}

/** The loop with every retrace taken out, so it runs one way round: a point is left out where the loop turns back at
 * it, past a right angle, whatever the width of the spur, or where it repeats the point before; again until no point
 * is left out. The offset pair hands back such stretches where a round meets its neighbour, or where the pushed line
 * steps back on itself between two converging stations: forward, back and forward along one stretch, a few mm long
 * and a fraction of a mm wide. No turn of the smoothed line itself is that sharp: its concave bends are rounded at
 * the smoothing radius and its convex corners are the pushed points' own fans. Every place on the loop is counted
 * along it, so a retrace would put places in order along the loop out of order in plan, and its length would read as
 * a bow from any chord over it. */
function withoutRetraces(loop: Vec2[]): Vec2[] {
  const pts = [...loop];
  for (let dropped = true; dropped && pts.length > 3; ) {
    dropped = false;
    for (let k = 0; k < pts.length && pts.length > 3; k++) {
      const n = pts.length, a = pts[(k - 1 + n) % n], b = pts[k], c = pts[(k + 1) % n];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], along = Math.hypot(ux, uy);
      const back = ux * vx + uy * vy < 0;
      if (along < 1e-9 || back) { pts.splice(k, 1); dropped = true; k--; }
    }
  }
  return pts;
}

/** A place on the footer line: its point and its place along the loop (edge index plus fraction). */
interface LinePlace { q: Vec2; at: number }

/** The point of the closed loop `loop` nearest `p`, and its place along the loop. */
function nearestOnLoop(loop: Vec2[], p: Vec2): LinePlace {
  let best: Vec2 = loop[0], at = 0, d2 = Infinity;
  for (let k = 0; k < loop.length; k++) {
    const a = loop[k], b = loop[(k + 1) % loop.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0;
    const q: Vec2 = [a[0] + ex * u, a[1] + ey * u];
    const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (e < d2) { d2 = e; best = q; at = k + u; }
  }
  return { q: best, at };
}

/** The line's places measured in mm (`mmOf`, from the loop's first point counter-clockwise), back (`atOf`), and the
 * loop's length (`lengthMm`). */
function loopArc(loop: Vec2[]): { mmOf: (at: number) => number; atOf: (mm: number) => number; lengthMm: number } {
  const L = loop.length, s = cumLen(loop), lengthMm = s[L];
  const mmOf = (at: number): number => {
    const w = ((at % L) + L) % L, k = Math.floor(w);
    return s[k] + (s[k + 1] - s[k]) * (w - k);
  };
  const atOf = (mm: number): number => {
    const w = ((mm % lengthMm) + lengthMm) % lengthMm;
    let k = 0;
    while (k < L - 1 && s[k + 1] <= w) k++;
    const l = s[k + 1] - s[k];
    return k + (l > 0 ? (w - s[k]) / l : 0);
  };
  return { mmOf, atOf, lengthMm };
}

/** The point of the footer line `loop` nearest `p` on its stretch from `fromMm` (mm along the line from its first
 * point) running `lenMm` counter-clockwise, and its place. The whole line when the stretch is as long as it. */
function nearestOnStretch(loop: Vec2[], p: Vec2, fromMm: number, lenMm: number): LinePlace {
  const L = loop.length, s = cumLen(loop), total = s[L];
  if (lenMm >= total) return nearestOnLoop(loop, p);
  let best: LinePlace = { q: loop[0], at: 0 }, d2 = Infinity;
  for (let k = 0; k < L; k++) {
    const len = s[k + 1] - s[k];
    if (!(len > 0)) continue;
    const a = loop[k], b = loop[(k + 1) % L], ex = b[0] - a[0], ey = b[1] - a[1];
    const u0 = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (len * len);
    // The segment's start measured from the stretch's, and a turn earlier: the stretch may run on past the line's
    // first point.
    const r = (((s[k] - fromMm) % total) + total) % total;
    for (const start of [r, r - total]) {
      const lo = Math.max(0, -start) / len, hi = Math.min(len, lenMm - start) / len;
      if (hi < lo) continue;
      const u = Math.max(lo, Math.min(hi, u0));
      const q: Vec2 = [a[0] + ex * u, a[1] + ey * u];
      const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (e < d2) { d2 = e; best = { q, at: k + u }; }
    }
  }
  return best;
}

/** Each station's place on the footer line `loop` (see the header): per station its place (`place`), and whether it is
 * one of the line's anchors (`anchor`). The anchors are judged among `own` (station indices in order); every station's
 * pushed point (`pushed`) counts in the line the stations made. */
function linePlaces(loop: Vec2[], pushed: Vec2[], own: number[]): { place: LinePlace[]; anchor: boolean[] } {
  const { mmOf, lengthMm } = loopArc(loop);
  const S = pushed.length;
  const nearest = pushed.map((p) => nearestOnLoop(loop, p));
  const off = pushed.map((p, j) => Math.hypot(p[0] - nearest[j].q[0], p[1] - nearest[j].q[1]));
  // The line the stations made from one to another counter-clockwise: the pushed line's length between them.
  const arc = cumLen(pushed);
  const made = (a: number, b: number): number => (b > a ? arc[b] - arc[a] : arc[S] - arc[a] + arc[b]);
  // The line's length from one station's place to another's counter-clockwise; a float's hair behind reads level.
  const ahead = (a: number, b: number): number => {
    const d = mmOf(nearest[b].at) - mmOf(nearest[a].at);
    return d < -1e-9 ? d + lengthMm : Math.max(0, d);
  };
  const onLine = own.filter((j) => off[j] <= ON_LINE_MM);
  const cand = onLine.length ? onLine : [own.reduce((b, j) => (off[j] < off[b] ? j : b), own[0])];
  // The anchors: from each station on the line in turn, every next one taken whose step from the last taken is no
  // longer than the line the two made and keeps the walk within one turn of the line; the walk closed back to its
  // first station the same way. The longest walk wins; a line whose stations all hold in order is walked once.
  const C = cand.length;
  let chain: number[] = [cand[0]];
  for (let s = 0; s < C && chain.length < C; s++) {
    const got = [cand[s]];
    let run = 0;
    for (let i = 1; i < C; i++) {
      const c = cand[(s + i) % C], last = got[got.length - 1], d = ahead(last, c);
      if (d <= made(last, c) + PRINT_TOLERANCE_MM && run + d <= lengthMm + 1e-6) { got.push(c); run += d; }
    }
    while (got.length > 1 && ahead(got[got.length - 1], got[0]) > made(got[got.length - 1], got[0]) + PRINT_TOLERANCE_MM) got.pop();
    if (got.length > chain.length) chain = got;
  }
  const anchor = pushed.map(() => false);
  for (const j of chain) anchor[j] = true;
  const place = nearest.slice();
  const A = chain.slice().sort((x, y) => x - y);
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = A[(i + 1) % A.length];
    const from = mmOf(nearest[a].at), len = a === b ? lengthMm : ahead(a, b);
    for (let x = (a + 1) % S; x !== b; x = (x + 1) % S) place[x] = nearestOnStretch(loop, pushed[x], from, len);
  }
  return { place, anchor };
}

/** A bay narrower than its walls' reach (see the header): its stations (`stations`, whose pushed points lie past its far
 * side, all between the same two anchors); its two sides, the near (`side`: the stations from the bay's mouth anchor
 * away from the far side through the one that reaches furthest past the far side, in station order) and the far (`far`:
 * the station whose plate edge that one's reach crosses); that station's reach (`reachMm`) and the bay's width along
 * its direction (`acrossMm`), read to 0.1 mm. The near side runs to the mouth because the station reaching furthest can
 * stand on the short join between two keys, which takes the far side's key: the mouth anchor is on the near key's own
 * wall. */
export interface NarrowBay { side: number[]; far: number; stations: number[]; reachMm: number; acrossMm: number }

/** The bays of the plate edge narrower than their walls' reach (see the header): the stations' tops (`tops`, in plan the
 * plate edge), their directions (`out`), reaches (`reachMm`) and pushed points (`pushed`), and the line's anchors. */
function narrowBays(tops: Vec3[], out: Vec3[], reachMm: number[], pushed: Vec2[], anchor: boolean[]): NarrowBay[] {
  const S = tops.length;
  // The plate edge in plan, one point per top, with the first station standing on each point.
  const edge: Vec2[] = [], edgeStation: number[] = [];
  tops.forEach((t, j) => {
    const l = edge[edge.length - 1];
    if (!l || Math.hypot(t[0] - l[0], t[1] - l[1]) > 1e-9) { edge.push([t[0], t[1]]); edgeStation.push(j); }
  });
  if (edge.length > 1 && Math.hypot(edge[0][0] - edge[edge.length - 1][0], edge[0][1] - edge[edge.length - 1][1]) <= 1e-9) { edge.pop(); edgeStation.pop(); }
  const E = edge.length;
  const inside = (p: Vec2): boolean => {
    let odd = false;
    for (let k = 0; k < E; k++) {
      const a = edge[k], b = edge[(k + 1) % E];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) odd = !odd;
    }
    return odd;
  };
  // The bay's width along a station's direction: from its top to the first plate edge segment its ray meets, its own
  // segments (those through its top) aside, and the station standing at the nearer end of that segment.
  const across = (j: number): { mm: number; far: number } => {
    const t = tops[j], o = out[j];
    let mm = Infinity, far = j;
    for (let k = 0; k < E; k++) {
      const a = edge[k], b = edge[(k + 1) % E];
      if (Math.hypot(a[0] - t[0], a[1] - t[1]) < 1e-6 || Math.hypot(b[0] - t[0], b[1] - t[1]) < 1e-6) continue;
      const ex = b[0] - a[0], ey = b[1] - a[1], den = o[0] * ey - o[1] * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = a[0] - t[0], wy = a[1] - t[1];
      const d = (wx * ey - wy * ex) / den, v = (wx * o[1] - wy * o[0]) / den;
      if (d > 1e-6 && v >= 0 && v <= 1 && d < mm) { mm = d; far = edgeStation[v < 0.5 ? k : (k + 1) % E]; }
    }
    return { mm: Math.round(mm * 10) / 10, far };
  };
  const reach = (j: number): number => Math.round(reachMm[j] * 10) / 10;
  const bays: { from: number; to: number; near: number; far: number; stations: number[]; reachMm: number; acrossMm: number }[] = [];
  for (let j = 0; j < S; j++) {
    if (anchor[j] || !inside(pushed[j])) continue;
    const w = across(j);
    if (!(reach(j) - w.mm > PRINT_TOLERANCE_MM)) continue;
    let from = j;
    for (let n = 0; n < S && !anchor[from]; n++) from = (from - 1 + S) % S;
    let to = j;
    for (let n = 0; n < S && !anchor[to]; n++) to = (to + 1) % S;
    const bay = bays.find((b) => b.from === from && b.to === to);
    if (!bay) bays.push({ from, to, near: j, far: w.far, stations: [j], reachMm: reach(j), acrossMm: w.mm });
    else {
      bay.stations.push(j);
      if (reach(j) - w.mm > bay.reachMm - bay.acrossMm) Object.assign(bay, { near: j, far: w.far, reachMm: reach(j), acrossMm: w.mm });
    }
  }
  // The near side: from the near station back to the mouth anchor away from the far side, the shorter way round to
  // the far station telling which way that is.
  return bays.map(({ from, to, near, far, stations, reachMm: r, acrossMm }) => {
    const ahead = (far - near + S) % S <= (near - far + S) % S;
    const side: number[] = [];
    if (ahead) for (let x = from; ; x = (x + 1) % S) { side.push(x); if (x === near) break; }
    else for (let x = near; ; x = (x + 1) % S) { side.push(x); if (x === to) break; }
    return { side, far, stations, reachMm: r, acrossMm };
  });
}

/** A reflex fan judged by its own two faces (see the header): its first and last stations, the place on the line of
 * the vertex pushed along the face before's normal (`before`, the first station's pushed point), the line's length
 * from it to the last station's pushed point counter-clockwise (`gapMm`, negative when out of station order) and
 * whether that is over the caller's `apartMm` (`open`). */
export interface ReflexCorner { first: number; last: number; before: LinePlace; gapMm: number; open: boolean }

/** Each reflex fan of the stations (`reflex`, the stations at one top in a row) on the footer line `loop`, judged by
 * its two faces (see the header) at their own places on the line (`linePlaces`; the stations along a run, `along`, are
 * no anchors): per station its top, direction and reach, as the line was made from. */
export function reflexCorners(loop: Vec2[], tops: Vec3[], out: Vec3[], reachMm: number[], reflex: boolean[], along: boolean[], apartMm: number): ReflexCorner[] {
  const { mmOf, lengthMm } = loopArc(loop);
  const pushed = tops.map((p, j) => pushedPoint(p, out[j], reachMm[j]));
  const { place } = linePlaces(loop, pushed, tops.map((_, j) => j).filter((j) => !along[j]));
  const D = tops.length;
  const found: ReflexCorner[] = [];
  for (let j = 0; j < D; ) {
    if (!reflex[j]) { j++; continue; }
    let e = j;
    while (e + 1 < D && reflex[e + 1] && tops[e + 1] === tops[j]) e++;
    const before = place[j], after = place[e];
    let gapMm = mmOf(after.at) - mmOf(before.at);
    if (gapMm >= lengthMm / 2) gapMm -= lengthMm;
    else if (gapMm < -lengthMm / 2) gapMm += lengthMm;
    found.push({ first: j, last: e, before, gapMm, open: gapMm > apartMm });
    j = e + 1;
  }
  return found;
}

/** The floor ends on the footer line (see the header): per station its foot (`tops`), its direction (`out`) and its
 * reach (`reachMm`, the pushed point the line was made from); the reflex corners on this line (`corners`, an open
 * one's fan spread between its faces' places); the stations along a run (`along`, spread by arc length between the
 * run's two ends); the outer end on the line at `outerZ`, the inner the point its place carries to on the inner line
 * (`innerLine`, `footerInnerLine`) at `innerZ`; and each end's place along the line (`at`). The ends keep the stations'
 * order round the line: a station whose end falls behind the station before takes that station's end, and the stations
 * that spread then leaves still at that station's place or behind it are named in `unordered` (their indices): a fault
 * the caller reports; so are the bays narrower than their walls' reach (`bays`, `narrowBays`). */
export function footerEnds(
  loop: Vec2[],
  tops: Vec3[],
  out: Vec3[],
  reachMm: number[],
  corners: ReflexCorner[],
  jog: boolean[],
  along: boolean[],
  innerLine: Vec2[],
  outerZ: number,
  innerZ: number,
): { outer: Vec3[]; inner: Vec3[]; at: number[]; unordered: number[]; bays: NarrowBay[] } {
  const L = loop.length;
  const pushed = tops.map((top, j) => pushedPoint(top, out[j], reachMm[j]));
  // The order and the collapsed runs are judged on the stations at the plate edge's own vertices (`own`, in station
  // order); the stations along a run are placed after, between their run's two ends.
  const own = tops.map((_, j) => j).filter((j) => !along[j]);
  const places = linePlaces(loop, pushed, own);
  const hits = places.place.slice();
  const pointAt = (at: number): Vec2 => pointOnLoop(loop, at);
  // An open reflex fan's ends spread evenly along the line, in mm, from its face before's place to its face after's.
  const { mmOf, atOf, lengthMm } = loopArc(loop);
  const openFan = tops.map(() => false);
  for (const c of corners) {
    if (!c.open) continue;
    const from = mmOf(c.before.at), m = c.last - c.first;
    for (let i = 0; i <= m; i++) {
      const at = atOf(from + (c.gapMm * i) / m);
      hits[c.first + i] = { q: pointAt(at), at };
      openFan[c.first + i] = true;
    }
  }
  const clamped = tops.map(() => false);
  const D = own.length;
  // The order round the line: from the station whose place is least, each next station's place is at least the
  // previous one's (the loop is closed: a place may wrap once past the end).
  const first = own.reduce((b, j, i) => (hits[j].at < hits[own[b]].at ? i : b), 0);
  const nth = (i: number): number => own[(((first + i) % D) + D) % D];
  let last = hits[nth(0)].at;
  for (let i = 1; i < D; i++) {
    const j = nth(i);
    let at = hits[j].at;
    if (at < last - L / 2) at += L;
    // A jog's two stations keep their own points: their lines are parallel, a hair apart, and a lean back puts the
    // second a hair behind the first along the line, which is no crossing.
    if (jog[j]) continue;
    if (at < last) { hits[j] = { q: hits[nth(i - 1)].q, at: last }; clamped[j] = true; } else last = at;
  }
  // The stations crowding onto a swallowed notch or across a narrow bay's mouth: between two ends that still match in
  // order (the line's anchors, not taken from the station before; a jog's or an open reflex fan's own), every station
  // off the line, out of its order or taken from the one before is spaced along the line by its plate-edge arc length,
  // so the skins fan across the notch
  // instead of creasing. The arc runs through the stations' pushed points (the plate edge as the line was made from),
  // so a convex fan's stations at one vertex count the arc they sweep at their reach; the plate edge's own arc gives
  // them none and the fan creases again.
  const anchorAt = (i: number): boolean => {
    const j = nth(i);
    return jog[j] || openFan[j] || (places.anchor[j] && !clamped[j]);
  };
  const S0 = tops.length;
  const arcFrom = (a: number, b: number): number[] => {
    const lens = [0];
    for (let x = a; x !== b; x = (x + 1) % S0) {
      const p = pushed[x], r = pushed[(x + 1) % S0];
      lens.push(lens[lens.length - 1] + Math.hypot(r[0] - p[0], r[1] - p[1]));
    }
    return lens;
  };
  let start = 0;
  while (start < D && !anchorAt(start)) start++;
  for (let i = start; start < D && i < start + D; ) {
    const a = nth(i);
    let k = 1;
    while (k < D && !anchorAt(i + k)) k++;
    const b = nth(i + k);
    const lens = k > 1 && a !== b ? arcFrom(a, b) : [0];
    const total = lens[lens.length - 1];
    if (total > 1e-9) {
      const from = mmOf(hits[a].at);
      let span = mmOf(hits[b].at) - from;
      if (span < 0) span += lengthMm;
      for (let n = 1; n < k; n++) {
        const j = nth(i + n);
        const at = atOf(from + (span * lens[(j - a + S0) % S0]) / total);
        hits[j] = { q: pointAt(at), at };
      }
    }
    i += k;
  }
  // A run of stations whose ends fall on the station before's (their pushed points run back along the line,
  // a fan's tail where the line's corner sits away from the vertex) is spread evenly along the line between that
  // station's end and the next distinct one, so no two columns share a plan path.
  for (let i = 1; i < D; ) {
    const j = nth(i);
    if (jog[j] || Math.abs(hits[j].at - hits[nth(i - 1)].at) > 1e-9) { i++; continue; }
    let k = 1;
    while (i + k < D && Math.abs(hits[nth(i + k)].at - hits[j].at) <= 1e-9) k++;
    const from = hits[nth(i - 1)].at, to0 = hits[nth(i + k)].at;
    const to = to0 < from ? to0 + L : to0;
    for (let n = 0; n < k; n++) {
      const at = from + ((to - from) * (n + 1)) / (k + 1);
      hits[nth(i + n)] = { q: pointAt(at), at };
    }
    i += k;
  }
  // The stations along a run: their ends spread evenly by arc length along the line's stretch between the
  // run's two ends, in order.
  const S = tops.length;
  for (let j = 0; j < S; ) {
    if (!along[j]) { j++; continue; }
    let e = j;
    while (e + 1 < S && along[e + 1]) e++;
    const a = hits[(j - 1 + S) % S].at, b = hits[(e + 1) % S].at;
    const from = mmOf(a);
    let span = mmOf(b) - from;
    if (span < 0) span += lengthMm;
    const m = e - j + 2;
    for (let i = 1; i < m; i++) {
      const at = atOf(from + (span * i) / m);
      hits[j + i - 1] = { q: pointAt(at), at };
    }
    j = e + 1;
  }
  // The inner end is the inner line's point the outer end's place carries to (see the header), so the inner ends keep
  // the outer ends' order round the inner line. Moved in toward each column's own top instead, two columns whose tops
  // converge on the line would cross; moved in square to the edge each lies on, two either side of a convex corner do.
  const innerAt = innerPlaces(loop, innerLine);
  const outer: Vec3[] = [], inner: Vec3[] = [];
  tops.forEach((_, j) => {
    const q = hits[j].q;
    const p = innerAt(mmOf(hits[j].at));
    outer.push([q[0], q[1], outerZ]);
    inner.push([p[0], p[1], innerZ]);
  });
  // A station that was clamped and still stands at the previous one's place or behind it after the spreading.
  const unordered = clamped.flatMap((c, j) => {
    if (!c) return [];
    const i = own.indexOf(j);
    if (i < 0) return [];
    let d = hits[j].at - hits[own[(i - 1 + D) % D]].at;
    if (d < -L / 2) d += L;
    return d <= 1e-9 ? [j] : [];
  });
  return { outer, inner, at: hits.map((h) => ((h.at % L) + L) % L), unordered, bays: narrowBays(tops, out, reachMm, pushed, places.anchor) };
}

/** How far the line `loop` bows from the chord over its stretch from the place `from` to the place `to` (counter-
 * clockwise, places as `LinePlace.at`), mm: the largest distance of the line's points on the stretch from the chord
 * between its two ends. */
function bowOf(loop: Vec2[], from: number, to: number): number {
  const L = loop.length;
  const end = to < from ? to + L : to;
  const p = pointOnLoop(loop, from), q = pointOnLoop(loop, end);
  const ex = q[0] - p[0], ey = q[1] - p[1], l2 = ex * ex + ey * ey;
  let bow = 0;
  for (let k = Math.floor(from) + 1; k < end; k++) {
    const v = loop[k % L];
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((v[0] - p[0]) * ex + (v[1] - p[1]) * ey) / l2)) : 0;
    bow = Math.max(bow, Math.hypot(p[0] + ex * u - v[0], p[1] + ey * u - v[1]));
  }
  return bow;
}

/** The bow of the line from each floor chord: per station `j`, how far the line's stretch from its end's
 * place to the next station's (`at`, as `footerEnds` returns them) bows from the chord between the two, mm. */
export function chordBows(loop: Vec2[], at: number[]): number[] {
  const L = loop.length;
  return at.map((a, j) => {
    const b = at[(j + 1) % at.length];
    // Two ends at one place, or a stretch past half the line (an end behind the one before), have no stretch.
    const span = b < a ? b + L - a : b - a;
    return span > 1e-9 && span < L / 2 ? bowOf(loop, a, b) : 0;
  });
}

/** Stations along a run: for a run whose two ends are at the places `from` and `to` on the
 * line, the fewest even pieces of the plate edge's segment (whose ends then spread evenly by arc length between the
 * two) for which no piece's stretch of the line bows from its chord by more than `bowMm`. 1 when the line follows the
 * chord already. */
export function runPieces(loop: Vec2[], from: number, to: number, bowMm: number): number {
  const { mmOf, atOf, lengthMm } = loopArc(loop);
  const a = mmOf(from);
  let span = mmOf(to) - a;
  if (span < 0) span += lengthMm;
  if (!(span > 1e-9) || span >= lengthMm / 2) return 1;
  for (let m = 1; ; m++) {
    let worst = 0;
    for (let i = 0; i < m && worst <= bowMm; i++) worst = Math.max(worst, bowOf(loop, atOf(a + (span * i) / m), atOf(a + (span * (i + 1)) / m)));
    if (worst <= bowMm) return m;
  }
}
