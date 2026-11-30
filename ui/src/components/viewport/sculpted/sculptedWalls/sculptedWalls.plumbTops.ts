/**
 * sculptedWalls.plumbTops.ts -- the plumb rule, on the perimeter the walls receive, after the turn (the walls' own
 * frame, z the desk's up). Where a face LEANS OUT (its bottom outboard of its top in plan, along the vertex's outward
 * direction), the stations' top is pushed out along the plate's top surface toward standing over the face's own
 * bottom, by the departure disparity's share of the way: at 0 untouched, at 100 plumb over the bottom, between that
 * fraction of the push. The push runs along the vertex's outward direction only (the bisector of its two segments'
 * outward normals in plan), as far as the bottom stands out along it: a bottom's offset along the edge is no lean
 * out, and pushing a top along the edge would carry its stations past their neighbours'. The top's travel ALONG THE
 * SURFACE, out and up together, is capped at `PLUMB_CAP_THICKNESSES` times the wall's thickness: taken in full below
 * the cap and held at it beyond, so past the cap the top stops short of plumb. The cap is on the whole move, never on
 * its shadow in plan alone: on a face standing near 90 degrees a small step in plan is a long climb up the face, and
 * the cap is there for exactly that face. Push out only,
 * tops only: no bottom moves, and a face that tucks under (its top outboard of its bottom, the well's ordinary
 * undercut) is left as it is.
 *
 * Each perimeter corner's own bottom is the perimeter walk's (`WallPerimeter`: its tops and bottoms, the plate's). The
 * push's rise keeps the top in the plane of the vertex's up (the
 * perimeter's own surface blended along the edge, `vertexUps`, the stations' up), so the top moves along the plate's
 * top surface. A vertex whose up does not face up holds no such way out and is left. A plate edge vertex between two
 * corners takes its two corners' pushes shared by its place along the edge between them, so the stations between two
 * moved tops stand on the line redrawn between them.
 *
 * The plate is not touched: a socket's top corner stays where its box puts it. The push moves the stations' tops
 * (`plumbStations`), so the frames, the reach and the footer line are built from the moved tops, and each outer
 * column runs from its foot on the plate edge out along the plate top to its moved top (`sampleSkin`). It
 * reads no socket, no neighbour and no step.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { PlateEdge, WallPerimeter } from './sculptedWalls.types';
import { add, nrm } from './sculptedWalls.geom';
import { vertexUps, type RimStations } from './sculptedWalls.rimStations';

/** The plumb push's travel along the surface, out and up together, is capped at this many wall thicknesses. */
export const PLUMB_CAP_THICKNESSES = 1.5;

/** What the plumb rule pushed: the corners pushed, those held at the cap, the corners it read a bottom for out of the
 * edge's vertices, and the farthest push (its plan travel, its rise, the top it moved; the cap reads the two together). */
export interface PlumbReport { pushed: number; capped: number; corners: number; vertices: number; planMm: number; riseMm: number; at: Vec3 | null }

/** The plumb rule's pushes on the plate edge as the band leaves it (see the header): each perimeter corner's push,
 * by its point, for `pushesOn`, and the report. `disparity` 0 to 100; `blendSpacingMm` the stations' surface blend
 * spacing. */
export function plumbPushes(edge: PlateEdge, per: WallPerimeter, disparity: number, thicknessMm: number, blendSpacingMm: number): { at: Map<string, Vec3>; report: PlumbReport } {
  const P = edge.points, R = P.length;
  const at = new Map<string, Vec3>();
  const report: PlumbReport = { pushed: 0, capped: 0, corners: 0, vertices: R, planMm: 0, riseMm: 0, at: null };
  const share = disparity / 100;
  if (R < 3) return { at, report };
  const capMm = PLUMB_CAP_THICKNESSES * thicknessMm;
  const ups = vertexUps(edge, blendSpacingMm);
  const perAt = new Map(per.top.map((p, i) => [pointKey(p), i] as const));
  // Each segment's outward normal in plan (the loop is counter-clockwise, the outward side its right); a plumb step
  // has none, and a vertex reads the nearest segment with plan length either side.
  const segOut = (k: number): Vec3 | null => {
    const a = P[((k % R) + R) % R], b = P[(((k + 1) % R) + R) % R];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    return l > 1e-12 ? [dy / l, -dx / l, 0] : null;
  };
  const near = (k: number, step: 1 | -1): Vec3 => {
    for (let n = 0; n < R; n++) { const o = segOut(step > 0 ? k + n : k - 1 - n); if (o) return o; }
    return [0, 0, 0];
  };
  for (let k = 0; k < R; k++) {
    const i = perAt.get(pointKey(P[k]));
    if (i === undefined) continue;
    report.corners++;
    const T = P[k], B = per.bot[i];
    const o = nrm(add(near(k, -1), near(k, 1)));
    // How far the bottom stands out of the top along the vertex's outward direction; its offset along the edge is no
    // lean out and is never pushed.
    const out = (B[0] - T[0]) * o[0] + (B[1] - T[1]) * o[1];
    const n = ups[k];
    // A face that tucks under, a bottom straight below, or an up that does not face up: no push.
    if (!(share > 0) || !(out > 0) || !(n[2] > 0)) { at.set(pointKey(T), [0, 0, 0]); continue; }
    let px = share * out * o[0], py = share * out * o[1];
    let rise = -(n[0] * px + n[1] * py) / n[2];
    const travelMm = Math.hypot(px, py, rise);
    if (travelMm > capMm) { px *= capMm / travelMm; py *= capMm / travelMm; rise *= capMm / travelMm; report.capped++; }
    at.set(pointKey(T), [px, py, rise]);
    report.pushed++;
    const travel = Math.hypot(px, py);
    if (travel > report.planMm) { report.planMm = travel; report.riseMm = rise; report.at = T; }
  }
  return { at, report };
}

/** A point's key: its coordinates as single floats (the plate's mesh is single precision). */
const pointKey = (p: Vec3): string => `${Math.fround(p[0])},${Math.fround(p[1])},${Math.fround(p[2])}`;

/** Each vertex's push on `edge` (any plate edge, its runs split or not): a corner's own, and a vertex between two
 * corners its corners' pushes shared by plan arc along the edge between them. */
export function pushesOn(edge: PlateEdge, at: ReadonlyMap<string, Vec3>): Vec3[] {
  const P = edge.points, R = P.length;
  const own = P.map((p) => at.get(pointKey(p)) ?? null);
  const corners = own.map((p, k) => (p ? k : -1)).filter((k) => k >= 0);
  const out: Vec3[] = P.map(() => [0, 0, 0]);
  if (!corners.length) return out;
  const sP = [0];
  for (let k = 1; k <= R; k++) sP.push(sP[k - 1] + Math.hypot(P[k % R][0] - P[k - 1][0], P[k % R][1] - P[k - 1][1]));
  const L = sP[R];
  const fwd = (a: number, b: number): number => (((b - a) % L) + L) % L;
  corners.forEach((a, c) => {
    const b = corners[(c + 1) % corners.length];
    const pa = own[a]!, pb = own[b]!;
    out[a] = pa;
    const span = fwd(sP[a], sP[b]) || L;
    for (let k = (a + 1) % R; k !== b; k = (k + 1) % R) {
      const u = fwd(sP[a], sP[k]) / span;
      out[k] = [pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u, pa[2] + (pb[2] - pa[2]) * u];
    }
  });
  return out;
}

/** The stations with their tops pushed (`push` per plate edge vertex): every station of one vertex shares one moved
 * top, as they shared the vertex's point (a reflex corner's stations are found by that). */
export function plumbStations(st: RimStations, push: Vec3[]): RimStations {
  const moved = new Map<number, Vec3>();
  const top = st.top.map((t, j) => {
    const k = st.vertex[j], d = push[k];
    if (d[0] === 0 && d[1] === 0 && d[2] === 0) return t;
    let m = moved.get(k);
    if (!m) { m = [t[0] + d[0], t[1] + d[1], t[2] + d[2]]; moved.set(k, m); }
    return m;
  });
  return { ...st, top };
}
