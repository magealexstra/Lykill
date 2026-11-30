/**
 * WristRestGeometry.ts -- the wrist rest's body over its plan (`WristRestPlan.ts`): a flat underside on the floor,
 * upright sides on the outline, and a top that is a height over the plan.
 *
 * THE TOP is measured from the user's straight edge, the datum: the front height there, plus each profile that is on
 * (the Slope, the rear height over the front, rising linearly with the distance from the user's edge; the Wave, the
 * waterfall's roll over the front part of the depth, its crest the Wave's figure over the plain top; the Cup, a hollow
 * across the width), summed. None on is flat.
 *
 * THE EDGE TREATMENT comes last, over the finished outline (the profiled back edge, the sides and the user's edge
 * alike): the chamfer or fillet lowers the top by a function of the distance to the outline. The top is meshed on
 * rings of the outline drawn in at the treatment's steps, so every edge carries it at the same resolution, and the
 * inside is cut to an even spacing before the heights are set.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, Vec2 } from 'manifold-3d';
import type { ManifoldModule } from '../manifold';
import { distanceToLoop, insideLoop, normalizeCcw, offsetRound, signedArea } from '../shell/outline2d';
import type { WristRestEdgeStyle } from '@/types/keyboardTypes.wristRest';
import type { WristRestPlan } from './WristRestPlan';

/** The top's profiles, each `null` when off. */
export interface WristRestTop {
  frontHeightMm: number;
  /** The rest's depth as the slider sets it: the span the Slope rises over and the Wave is measured on, mm. */
  depthMm: number;
  slope: { rearHeightMm: number } | null;
  /** The waterfall's roll: its crest's height over the plain top, mm, and where it starts as a share of the depth. */
  wave: { crestMm: number; startPercent: number } | null;
  cup: { depthMm: number; widthMm: number; offsetMm: number } | null;
}

export interface WristRestEdge {
  style: WristRestEdgeStyle;
  radiusMm: number;
}

/** The facet sag the fillet's steps and the inside's cut are held to, mm: what a 0.4 mm nozzle prints alike. The
 * built top stands within it of the top's height. */
export const FACET_SAG_MM = 0.1;

/** The longest edge of the top's mesh, mm: the Cup's and the Wave's curves stand under the facet sag across it at
 * their sliders' defaults. */const INSIDE_EDGE_MM = 3;

/** The top's height over the floor at plan point (`x`, `y`): the front height plus the profiles that are on. */
export function wristRestTopMm(top: WristRestTop, plan: Pick<WristRestPlan, 'userEdgeY' | 'centreX'>, x: number, y: number): number {
  const t = y - plan.userEdgeY;
  let z = top.frontHeightMm;
  if (top.slope) z += ((top.slope.rearHeightMm - top.frontHeightMm) * t) / top.depthMm;
  if (top.wave) {
    // The roll: up from the user's edge, back to nothing at its end with a level tangent. The shape s (1 - s)^2 over
    // the span peaks at a third of it at 4/27, so the factor 27/4 sets the crest at `crestMm` over the plain top at
    // any depth.
    const span = top.depthMm * (1 - top.wave.startPercent / 100);
    const s = t / span;
    if (span > 0 && s > 0 && s < 1) z += top.wave.crestMm * (27 / 4) * s * (1 - s) ** 2;
  }
  if (top.cup) {
    const half = top.cup.widthMm / 2;
    const u = Math.abs(x - (plan.centreX + top.cup.offsetMm)) / half;
    if (u < 1) z -= top.cup.depthMm * (1 - u * u);
  }
  return z;
}

/** How far the edge treatment lowers the top at distance `d` in from the outline, mm. */
export function wristRestEdgeDropMm(edge: WristRestEdge, d: number): number {
  const r = edge.radiusMm;
  if (edge.style === 'none' || !(r > 0) || d >= r) return 0;
  if (edge.style === 'chamfer') return r - d;
  return r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)));
}

/** The distances in from the outline the top's rings stand at: none with no treatment, the chamfer's foot, or the
 * fillet's arc in equal turns, as many as hold its facets under the sag. */
function wristRestRingInsets(edge: WristRestEdge): number[] {
  const r = edge.radiusMm;
  if (edge.style === 'none' || !(r > 0)) return [];
  if (edge.style === 'chamfer') return [r];
  const steps = Math.max(2, Math.ceil(Math.PI / 2 / (2 * Math.acos(Math.max(-1, 1 - FACET_SAG_MM / r)))));
  return Array.from({ length: steps }, (_, k) => r * (1 - Math.cos((Math.PI / 2) * ((k + 1) / steps))));
}

/** The rings at `insets`, each the outline drawn in by its inset: a list of loops (a ring may part in two where the
 * outline is narrow, and ends where the outline is narrower than twice its inset). */
function ringsOf(mf: ManifoldModule, outline: Vec2[], insets: number[]): Vec2[][][] {
  return [[outline], ...insets.map((d) => offsetRound(mf, outline, -d).map(normalizeCcw).filter((p) => p.length >= 3 && signedArea(p) > 0))];
}

/** The loop with points set along each edge longer than `maxMm`, evenly, so none is. */
function resampled(loop: readonly Vec2[], maxMm: number): Vec2[] {
  const out: Vec2[] = [];
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / maxMm));
    for (let k = 0; k < n; k++) out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  return out;
}

/**
 * Cuts the plan triangles `tris` (indices into `pts`, both grown in place) until no edge is longer than `maxMm`, by
 * longest-edge bisection: from a triangle over it, the walk goes to the neighbour across its longest edge while that
 * neighbour's longest edge is longer, and halves the edge it ends on in both triangles that share it, so the cut stays
 * conforming and the triangles keep their shape. An edge at or under `maxMm` is never cut, so the rings (set at that
 * spacing) keep their points.
 */
function cutLongEdges(pts: Vec2[], tris: [number, number, number][], maxMm: number): void {
  const key = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
  const sharing = new Map<string, Set<number>>();
  const live: boolean[] = [];
  const sidesOf = (t: number): [number, number][] => {
    const [a, b, c] = tris[t];
    return [[a, b], [b, c], [c, a]];
  };
  const link = (t: number): void => {
    live[t] = true;
    for (const [p, q] of sidesOf(t)) {
      const k = key(p, q);
      (sharing.get(k) ?? sharing.set(k, new Set()).get(k)!).add(t);
    }
  };
  const len = ([a, b]: [number, number]): number => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  const longestOf = (t: number): [number, number] => sidesOf(t).reduce((best, s) => (len(s) > len(best) ? s : best));
  const acrossOf = (t: number, [p, q]: [number, number]): number | null => {
    for (const s of sharing.get(key(p, q)) ?? []) if (s !== t && live[s]) return s;
    return null;
  };
  const bisect = ([p, q]: [number, number]): void => {
    const m = pts.push([(pts[p][0] + pts[q][0]) / 2, (pts[p][1] + pts[q][1]) / 2]) - 1;
    for (const s of [...(sharing.get(key(p, q)) ?? [])]) {
      // The triangle's own winding: the halved edge as it runs in it, and the corner across from it.
      const [from, to, across] = sidesOf(s).map(([u, v], i) => [u, v, tris[s][(i + 2) % 3]]).find(([u, v]) => key(u, v) === key(p, q))!;
      for (const [u, v] of sidesOf(s)) sharing.get(key(u, v))?.delete(s);
      live[s] = false;
      link(tris.push([from, m, across]) - 1);
      link(tris.push([m, to, across]) - 1);
    }
  };
  tris.forEach((_, t) => link(t));
  for (let t = 0; t < tris.length; t++) {
    while (live[t] && len(longestOf(t)) > maxMm) {
      let at = t;
      let edge = longestOf(t);
      for (let next = acrossOf(at, edge); next !== null; next = acrossOf(at, edge)) {
        const longer = longestOf(next);
        if (!(len(longer) > len(edge))) break;
        at = next;
        edge = longer;
      }
      bisect(edge);
    }
  }
  // The live triangles closed up in place: a list this long is never passed as arguments.
  let kept = 0;
  for (let t = 0; t < tris.length; t++) if (live[t]) tris[kept++] = tris[t];
  tris.length = kept;
}

/** The rest's body as a mesh in the plan's frame: three figures a point, three points a triangle. `fault` names why
 * the mesh is not closed (it is then the top alone), `null` when it is. */
export interface WristRestBodyMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  fault: string | null;
}

/** The rest's body over `plan`, standing on `floorZ`, as a Manifold the caller owns (`wristRestBodyMesh`); throws,
 * naming it, where the mesh is not closed. */
export function buildWristRestBody(mf: ManifoldModule, mesh: WristRestBodyMesh): Manifold {
  if (mesh.fault !== null) throw new Error(mesh.fault);
  // The fault check above is why this wrap is not `solidFromArrays`.
  return new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: mesh.vertProperties, triVerts: mesh.triVerts }));
}

/**
 * The rest's body over `plan`, standing on `floorZ`, as a mesh. The top is meshed in plan (the outline and its rings,
 * set at `INSIDE_EDGE_MM` spacing, the bands between them and the inside, its long edges cut to that spacing), then
 * each point is raised to the top's height less the edge treatment's drop at its distance from the outline; the sides
 * stand on the outline and the underside is flat on the floor.
 */
export function wristRestBodyMesh(
  mf: ManifoldModule,
  plan: WristRestPlan,
  floorZ: number,
  top: WristRestTop,
  edge: WristRestEdge,
): WristRestBodyMesh {
  const rings = ringsOf(mf, plan.outline, wristRestRingInsets(edge)).map((loops) => loops.map((loop) => resampled(loop, INSIDE_EDGE_MM)));
  // The top in plan: every ring's points once, the bands and the inside triangulated on them. Each loop runs
  // counter-clockwise and each hole clockwise, so the triangulator's triangles all run counter-clockwise (face up) as
  // it gives them: their winding is taken, never judged again by area, which a sliver's rounding can turn.
  const pts: Vec2[] = [];
  const ringIds = rings.map((loops) => loops.map((loop) => loop.map((p) => pts.push(p) - 1)));
  const tris: [number, number, number][] = [];
  for (let k = 0; k < rings.length; k++) {
    rings[k].forEach((loop, li) => {
      const inner = k + 1 < rings.length ? rings[k + 1].map((_, pi) => pi).filter((pi) => insideLoop(loop, rings[k + 1][pi][0])) : [];
      const loops = [loop, ...inner.map((pi) => [...rings[k + 1][pi]].reverse())];
      const ids = [...ringIds[k][li], ...inner.flatMap((pi) => [...ringIds[k + 1][pi]].reverse())];
      for (const [a, b, c] of mf.triangulate(loops)) tris.push([ids[a], ids[b], ids[c]]);
    });
  }
  cutLongEdges(pts, tris, INSIDE_EDGE_MM);

  // The solid: the top's points raised, its boundary again on the floor, the sides between and the underside. The
  // sides and the underside follow the top's boundary as the cut left it (a cut may halve an outline edge), so every
  // edge of the top meets a side.
  const verts: number[] = [];
  for (const [x, y] of pts) {
    verts.push(x, y, floorZ + wristRestTopMm(top, plan, x, y) - wristRestEdgeDropMm(edge, distanceToLoop(plan.outline, x, y)));
  }
  const faces: number[] = tris.flat();
  const rim = topBoundary(tris);
  if (typeof rim === 'string') return { vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(faces), fault: rim };
  const rimPts = rim.map((i) => pts[i]);
  const bottom = rimPts.map(([x, y]) => verts.push(x, y, floorZ) / 3 - 1);
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    faces.push(bottom[i], bottom[j], rim[j], bottom[i], rim[j], rim[i]);
  }
  // The rim runs counter-clockwise, so its triangles do; turned over, they face the floor.
  for (const [a, b, c] of mf.triangulate([rimPts])) faces.push(bottom[a], bottom[c], bottom[b]);
  return { vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(faces), fault: null };
}

/** The boundary of the top's triangles `tris` (each facing up), as one loop of point indices running
 * counter-clockwise: the edges no other triangle runs back along, chained end to start. Where the boundary is not one
 * loop, what it is instead, in words. */
function topBoundary(tris: readonly [number, number, number][]): number[] | string {
  const inner = new Set<string>();
  for (const [a, b, c] of tris) for (const [p, q] of [[a, b], [b, c], [c, a]]) inner.add(`${p},${q}`);
  const next = new Map<number, number>();
  for (const [a, b, c] of tris) {
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      if (inner.has(`${q},${p}`)) continue;
      if (next.has(p)) return 'the top\'s boundary passes one point twice';
      next.set(p, q);
    }
  }
  const start = next.keys().next().value;
  if (start === undefined) return 'the top has no boundary';
  const loop: number[] = [];
  for (let p: number | undefined = start; loop.length === 0 || p !== start; p = next.get(p)) {
    if (p === undefined || loop.length === next.size) return 'the top\'s boundary does not close';
    loop.push(p);
  }
  if (loop.length !== next.size) return `the top's boundary is ${next.size - loop.length} edges more than one loop`;
  return loop;
}
