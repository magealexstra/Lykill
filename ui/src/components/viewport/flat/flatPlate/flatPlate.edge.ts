/**
 * flatPlate.edge.ts -- the plate's perimeter edge profile: the Plate tab's Perimeter Edge Styling card
 * (`plateEdgeStyle`: square, fillet, chamfer) on the flat engine.
 *
 * The profile is on the plate's OUTER TOP edge only: the outline's outer loop where it meets the level top face at
 * `plateTopZMm`. Square leaves the plate untouched. Fillet is a quarter round of radius `size`, tangent to the
 * top face and to the side face; chamfer is a 45 degree bevel with both legs `size`. `size` is
 * `PLATE_EDGE_PROFILE_MM` (the card's own badge, R1.0mm, the chamfer taking the same leg) unless the plate cannot take
 * it (`resolveFlatPlateEdgeProfile`).
 *
 * Subtractive, no loft. The material the profile takes away is every point within `g(h)` of the outline's outer
 * loop, at depth `h` under the top face (`g` the profile: `size - h` for the chamfer, the quarter round's inset for
 * the fillet). The distance to the loop is the least distance to one of its edges, so that region is the union, over
 * the edges, of each edge swept with a disc of radius `g(h)` -- slice by slice a rectangle along the edge (one prism
 * of the profile, extruded the edge's length) and a disc at each end (the profile revolved). On the inside of a convex
 * corner the two edges' prisms already cover it (the nearest point of the loop to any point inside is the foot of a
 * perpendicular), so the revolved disc is only placed at reflex corners, where the cut turns round. One cutter, one
 * subtraction, from the plate's body before its screws and its socket bodies: the socket bodies are unioned after it
 * and are never cut.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Mat4, Vec2 } from 'manifold-3d';
import type { PlateEdgeStyle } from '@/types/keyboardTypes';
import { DEFAULT_ROUND_SEGMENTS, disposeAll, distanceToLoop, normalizeCcw } from '../../shell/outline2d';
import type { FlatPlateFasteners } from './flatPlate.types';

/** The profile's size, mm: the fillet's radius and the chamfer's leg. The card's badge, "R1.0mm"
 * (`studio/plate/types.ts`, `EDGE_STYLES`); the chamfer, badged by its 45 degrees, takes the same leg. */
export const PLATE_EDGE_PROFILE_MM = 1.0;

/** The smallest profile that is built, mm: half a 0.4 mm nozzle's line. A plate that can only take less keeps its
 * square edge. */
export const PLATE_EDGE_PROFILE_MIN_MM = 0.2;

/** The share of the edge's height the profile may take at most: half, so the side keeps a vertical face at least as
 * tall as the profile where it sits over the wall. On every plate the flat engine builds (its socket's band height,
 * 2.20 mm on a Choc solder socket, up to 8.0 with a rim) it never binds at 1.0 mm. */
const EDGE_PROFILE_MAX_SHARE_OF_EDGE = 0.5;

/** How far the cutter rises over the top face, mm, so none of its faces lies on it (`flatPlate.rim.ts` reaches its
 * cutters the same 1 mm past the plate's bottom). */
const CUTTER_OVER_TOP_MM = 1;

/** The fillet's quarter round, in segments: the engine's own 32 per 360 degrees (`DEFAULT_ROUND_SEGMENTS`). */
const FILLET_QUARTER_SEGMENTS = DEFAULT_ROUND_SEGMENTS / 4;

/** Edges shorter than this are skipped, mm: their neighbours' prisms and the revolved corners cover them. */
const MIN_EDGE_MM = 1e-4;

/** The profile a plate is built with. `sizeMm` 0 is the square edge. */
export interface FlatPlateEdgeProfile {
  style: PlateEdgeStyle;
  sizeMm: number;
  /** Why the edge is not the full profile the style asks (smaller, or left square), for the bar; `null` when it is. */
  heldNote: string | null;
}

type Pt = { x: number; y: number };

/** The least distance between two closed loops that do not cross (vertex to edge, both ways). */
function distanceBetweenLoops(a: readonly Pt[], b: readonly Pt[]): number {
  let best = Infinity;
  for (const p of a) best = Math.min(best, distanceToLoop(b, p));
  for (const p of b) best = Math.min(best, distanceToLoop(a, p));
  return best;
}

/**
 * The profile the plate takes for `style`. A feature that reaches the top face (a socket footprint, a screw's head
 * recess) at a distance `G` from the outline holds the size to `G`; one whose top is `D` under the top face (a hidden
 * screw's insert hole) holds it to the larger of `G` and `D`, since the profile is never deeper than its size. The
 * edge's height (`edgeThicknessMm`, the rim thickness) holds it to `EDGE_PROFILE_MAX_SHARE_OF_EDGE` of itself. Under
 * `PLATE_EDGE_PROFILE_MIN_MM` the edge stays square. A profile held below `PLATE_EDGE_PROFILE_MM`, or left square, is
 * said in `heldNote` with the limit that held it (read to 0.1 mm), for the bar.
 */
export function resolveFlatPlateEdgeProfile(input: {
  style: PlateEdgeStyle | null | undefined;
  outer: readonly Pt[];
  socketFootprints: readonly (readonly Pt[])[];
  fasteners: FlatPlateFasteners;
  plateTopZMm: number;
  edgeThicknessMm: number;
}): FlatPlateEdgeProfile {
  const style: PlateEdgeStyle = input.style ?? 'square';
  if (style === 'square') return { style, sizeMm: 0, heldNote: null };
  if (input.outer.length < 3) {
    return { style, sizeMm: 0, heldNote: `the plate's ${style} edge is not built: the outline has no loop to run it along; the edge stays square` };
  }

  let sizeMm = PLATE_EDGE_PROFILE_MM;
  const held: { by: string | null } = { by: null };
  const hold = (limitMm: number, why: string) => {
    if (limitMm < sizeMm) held.by = why;
    sizeMm = Math.max(0, Math.min(sizeMm, limitMm));
  };

  hold(input.edgeThicknessMm * EDGE_PROFILE_MAX_SHARE_OF_EDGE, `the edge's ${input.edgeThicknessMm.toFixed(1)} mm height (the profile takes at most half of it)`);
  for (const footprint of input.socketFootprints) {
    if (footprint.length >= 3) hold(distanceBetweenLoops(footprint, input.outer), 'a switch opening that close to the edge');
  }
  const hidden = input.fasteners.hidden;
  for (const hole of input.fasteners.holes) {
    if (hidden) {
      const gapMm = distanceToLoop(input.outer, hole) - hidden.cavity.outerRadiusMm;
      const underTopMm = input.plateTopZMm - (hidden.flatZ + hidden.cavity.depthMm);
      hold(Math.max(gapMm, underTopMm), 'a hidden screw\'s insert hole that close to the edge');
    } else if (hole.diameterMm > 0) {
      hold(distanceToLoop(input.outer, hole) - input.fasteners.recess.mouthRadiusMm, 'a screw\'s head recess that close to the edge');
    }
  }
  const builtMm = sizeMm < PLATE_EDGE_PROFILE_MIN_MM ? 0 : sizeMm;
  const readMm = (mm: number): string => mm.toFixed(1);
  let heldNote: string | null = null;
  if (builtMm === 0) {
    heldNote = `the plate's ${style} edge is not built: ${held.by ?? 'the plate'} allows ${readMm(sizeMm)} mm, under the ${readMm(PLATE_EDGE_PROFILE_MIN_MM)} mm that is built; the edge stays square`;
  } else if (readMm(builtMm) !== readMm(PLATE_EDGE_PROFILE_MM)) {
    heldNote = `the plate's ${style} edge is built ${readMm(builtMm)} mm, not ${readMm(PLATE_EDGE_PROFILE_MM)} mm: ${held.by ?? 'the plate'} allows no more`;
  }
  return { style, sizeMm: builtMm, heldNote };
}

/** The profile's inset from the outline at each sampled depth under the top, from the top (`h` 0, inset `size`) to
 * the bottom of the profile (`h` = `size`, inset 0), as `[inset, h]` pairs. */
function profileSamples(style: PlateEdgeStyle, sizeMm: number): Array<[number, number]> {
  if (style === 'chamfer') return [[sizeMm, 0], [0, sizeMm]];
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= FILLET_QUARTER_SEGMENTS; i++) {
    // The quarter round's centre is `size` in from the side and `size` under the top; angle 0 is the top's tangent
    // point, 90 degrees the side's.
    const a = (Math.PI / 2) * (i / FILLET_QUARTER_SEGMENTS);
    out.push([sizeMm - sizeMm * Math.sin(a), sizeMm - sizeMm * Math.cos(a)]);
  }
  return out;
}

/** The prism's section, `(u, z)` with `u` across the edge and `z` up from the top face: the profile on both sides of
 * the edge, closed over the top face. Counter-clockwise. */
function prismSection(samples: Array<[number, number]>, sizeMm: number): Vec2[] {
  const left: Vec2[] = samples.map(([inset, h]) => [-inset, -h] as Vec2);
  const right: Vec2[] = [...samples].reverse().slice(1).map(([inset, h]) => [inset, -h] as Vec2);
  return normalizeCcw([[sizeMm, CUTTER_OVER_TOP_MM], [-sizeMm, CUTTER_OVER_TOP_MM], ...left, ...right]);
}

/** The revolved corner's half section, `(r, z)` with `r` >= 0. Counter-clockwise. */
function revolveSection(samples: Array<[number, number]>, sizeMm: number): Vec2[] {
  const profile: Vec2[] = [...samples].reverse().map(([inset, h]) => [inset, -h] as Vec2);
  return normalizeCcw([[0, CUTTER_OVER_TOP_MM], ...profile, [sizeMm, CUTTER_OVER_TOP_MM]]);
}

/**
 * `body` with the edge profile cut along the outline's outer loop at the top face `plateTopZMm`. Returns a new solid;
 * the caller still owns `body`. A square edge (`sizeMm` 0) returns a copy of `body`.
 */
export function cutFlatPlateEdge(
  mf: ManifoldToplevel,
  body: Manifold,
  outer: readonly Pt[],
  profile: FlatPlateEdgeProfile,
  plateTopZMm: number,
): Manifold {
  if (profile.style === 'square' || !(profile.sizeMm > 0)) return body.translate(0, 0, 0);
  const loop = normalizeCcw(outer.map((p) => [p.x, p.y] as Vec2));
  const samples = profileSamples(profile.style, profile.sizeMm);
  const section = new mf.CrossSection([prismSection(samples, profile.sizeMm)], 'Positive');
  const cornerSection = new mf.CrossSection([revolveSection(samples, profile.sizeMm)], 'Positive');
  const pieces: Manifold[] = [];
  try {
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = loop[i];
      const [bx, by] = loop[(i + 1) % n];
      const length = Math.hypot(bx - ax, by - ay);
      if (length < MIN_EDGE_MM) continue;
      const dx = (bx - ax) / length;
      const dy = (by - ay) / length;
      // The section's u along the edge's left normal, its z up, its extrusion along the edge (determinant +1).
      const frame: Mat4 = [-dy, dx, 0, 0, 0, 0, 1, 0, dx, dy, 0, 0, ax, ay, plateTopZMm, 1];
      const prism = section.extrude(length);
      pieces.push(prism.transform(frame));
      prism.delete();
    }
    for (let i = 0; i < n; i++) {
      const [px, py] = loop[(i + n - 1) % n];
      const [vx, vy] = loop[i];
      const [qx, qy] = loop[(i + 1) % n];
      // A right turn on a counter-clockwise loop is a reflex corner.
      const turn = (vx - px) * (qy - vy) - (vy - py) * (qx - vx);
      if (turn >= 0) continue;
      const corner = cornerSection.revolve(DEFAULT_ROUND_SEGMENTS);
      pieces.push(corner.translate([vx, vy, plateTopZMm]));
      corner.delete();
    }
    if (pieces.length === 0) return body.translate(0, 0, 0);
    const cutter = mf.Manifold.union(pieces);
    const cut = body.subtract(cutter);
    cutter.delete();
    return cut;
  } finally {
    disposeAll(section, cornerSection, ...pieces);
  }
}
