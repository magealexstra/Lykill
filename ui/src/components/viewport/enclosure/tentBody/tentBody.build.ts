/**
 * tentBody.build -- the tenting wedge: a ring under the case's bottom outline and a lip round it, the middle open, with
 * bumpon pads at the ring's bottom.
 *
 * The wedge is built after the whole half (plate, walls, baseplate and hardware) from the walls' bottom outer contour,
 * the height of the wall's foot, the two tenting angles, the ring's floor, the legs' plan and the bumpon cut; the
 * half's own geometry is not an input, so an angle moves nothing of the case. The half is turned as one rigid piece by
 * THE DESK TURN (`deskTurnOf`): the TENT about its long axis (Y; a left half by minus the tent, a right by plus, so a
 * positive tent raises the thumb side of either) and then the TILT about the desk's short axis (X; the same sign on
 * both halves, a positive tilt raising the far edge), Rx(tilt) * Ry(tent), the order the viewport turns the half by.
 * Both are signed; at 0 and 0 the ring is level under the case.
 *
 * In the half's plan, measured from the wall's outer face (negative inward):
 * - THE RING is the band from `-TENT_RING_INNER_MM` to `+TENT_RING_OUTER_MM`: its inner part under the wall's foot,
 *   its outer part standing outside the wall. Its top is the turned plane the wall's foot stands on, its bottom flat
 *   and level, the floor under the lowest point of that plane over the ring, its sides vertical. The band is laid on
 *   the desk by the plane's own map (a plan point of the plane goes where the turn puts it), so its top is the plane.
 * - THE LIP is the band from `+TENT_LIP_CLEARANCE_MM` to `+TENT_RING_OUTER_MM`, rising `TENT_LIP_HEIGHT_MM` from the
 *   ring's top square to the turned plane, so its inner face keeps the clearance from the wall's outer face along its
 *   whole height and the case sits in it as in a tray.
 *
 * THE LEGS: the ring and the legs never share a volume. Each leg's disc, at its drawn radius and
 * `TENT_LEG_PLAN_CLEARANCE_MM` more, is cut in the half's plan before the bands are lifted. The lip, square to the
 * plane as the leg is, takes the bare disc. The ring's sides stand vertical on the desk while a leg leans with the
 * half, so the ring takes the leg's SHADOW: the disc swept, for the leg's whole height, along the plan direction the
 * leg's foot stands over (the leg's own axis turned onto the desk and laid back on the plane by its map), and the cut
 * passes through the ring's whole height round the leaning leg. The lean is a direction, so a tent and a tilt of
 * either sign sweep it their way. A foot without a leg cuts nothing.
 *
 * THE PADS (`tentBody.pads.ts`, `tentBody.foot.ts`): four, one at each corner of the box round the outline, each
 * round on the desk, so in the half's plan that circle taken back through the plane's map (an ellipse stretched
 * across the turn). A pad's centre is the point nearest its corner at which the circle, on the desk, lies inside the
 * ring's outer face and meets it. A pad is a full disc `TENT_PAD_HEIGHT_MM` tall over its whole circle from the ring's bottom,
 * never a column; beside the ring's inner wall its top rises at 45 degrees into the wall, to `TENT_PAD_HEIGHT_MM` above
 * the disc's top at the wall (so it prints flat with no support); the pad stops at the ring's height (the turned
 * plane) where the ring is lower. It is a solid of its own, not part of the ring's lifted band, fused with
 * the ring in a volume inside the band; the bumpon cut is in its bottom face. The lip stands on the ring's top.
 *
 * THE FLOOR: the ring is never thinner than `floorMm` at its thinnest point (its lowest outer point, where the turned
 * plane comes nearest the desk), the lip standing on it; every pad stands inside the outer face, so none is thinner.
 * The floor is the card's Wedge Floor (`tentRingFloorMm`), never under `TENT_RING_FLOOR_RANGE_MM.min`, and with legs
 * under the board never under the tallest leg and `TENT_LEG_CLEARANCE_MM`, so every leg hangs that clearance over the
 * ring's bottom face at any angle.
 *
 * It lives in the desk frame (the half's frame with the desk turn applied and the split angle not), so it is drawn
 * under the half's desk rotation, never under the half's own. It prints flat on its bottom face.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection } from 'manifold-3d';
import type { Foot } from '@/types/keyboardTypes.feet';
import type { ManifoldInstance, ManifoldModule } from '../../manifold/manifoldInit';
import { toPolygons } from '../../shell/outline2d';
import { distinctPoints, roundSegments, eulerOf, nearestOnContours } from './tentBody.plan';
import { TENT_PAD_RIM_MM, tentPadPlacesOf } from './tentBody.pads';
import { padFootOf } from './tentBody.foot';

/** The ring's width under the wall's foot, inward of the wall's outer face, mm. */
export const TENT_RING_INNER_MM = 2;
/** The ring's width outside the wall's outer face, mm: the lip stands on it. */
export const TENT_RING_OUTER_MM = 2;
/** The lip's height over the ring's top, square to the turned plane, mm. */
export const TENT_LIP_HEIGHT_MM = 2;
/** The gap between the lip's inner face and the wall's outer face, mm. */
export const TENT_LIP_CLEARANCE_MM = 0.3;
/** The Wedge Floor slider's reach, mm: the ring's thickness at its thinnest point. */
export const TENT_RING_FLOOR_RANGE_MM = { min: 2, max: 10 } as const;
/** How far the tallest leg stays over the ring's bottom face, mm, when the legs set the floor. */
const TENT_LEG_CLEARANCE_MM = 1;
/** How far the lip reaches down into the ring under the plane, mm: the two fuse in a volume, never on a face alone
 * (two faces meeting on the turned plane, each computed its own way, leave slivers that open the body). */
const TENT_LIP_SINK_MM = 0.5;
/** The gap round a leg's disc where it is cut from the ring and the lip, in plan, mm. */
export const TENT_LEG_PLAN_CLEARANCE_MM = 0.5;

/** The ring's floor as built: the card's `wedgeFloorMm`, never under the range's floor, and never under the tallest
 * of `feet`'s legs plus the clearance (no feet, or none with a leg: the card's number alone). */
export function tentRingFloorMm(wedgeFloorMm: number, feet: readonly Foot[] | null): number {
  const tallestLegMm = Math.max(0, ...(feet ?? []).map((f) => f.legHeightMm));
  const legsFloorMm = tallestLegMm > 0 ? tallestLegMm + TENT_LEG_CLEARANCE_MM : 0;
  return Math.max(TENT_RING_FLOOR_RANGE_MM.min, wedgeFloorMm, legsFloorMm);
}

/** A 3 by 3 rotation, by rows. */
export type DeskTurn = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];

/** The desk turn a half stands at (see the header): Rx(tilt) * Ry(tent), the tent negated for a left half, by rows. */
export function deskTurnOf(side: 'left' | 'right', tentDeg: number, tiltDeg: number): DeskTurn {
  const tent = ((side === 'right' ? 1 : -1) * tentDeg * Math.PI) / 180;
  const tilt = (tiltDeg * Math.PI) / 180;
  const ca = Math.cos(tent), sa = Math.sin(tent), cb = Math.cos(tilt), sb = Math.sin(tilt);
  return [
    [ca, 0, sa],
    [sb * sa, cb, -sb * ca],
    [-cb * sa, sb, cb * ca],
  ];
}

/** `p` under the turn `m`. */
export function turnedBy(m: DeskTurn, [x, y, z]: readonly [number, number, number]): [number, number, number] {
  return [m[0][0] * x + m[0][1] * y + m[0][2] * z, m[1][0] * x + m[1][1] * y + m[1][2] * z, m[2][0] * x + m[2][1] * y + m[2][2] * z];
}

/** What the wedge is built from. */
export interface TentBodyInput {
  /** The case's bottom outline in the half's plan, mm (the walls' bottom outer contour). */
  footprint: ReadonlyArray<{ x: number; y: number }>;
  /** The height of the wall's foot in the half's frame, mm: the plane the case stands on before the turn. */
  bottomZ: number;
  /** The tent, degrees, signed, over -90 and under 90: positive raises the thumb side. */
  tentDeg: number;
  /** The tilt, degrees, signed, over -90 and under 90: positive raises the far edge. */
  tiltDeg: number;
  /** The ring's thickness at its thinnest point, mm (`tentRingFloorMm`). */
  floorMm: number;
  /** The legs in the half's plan: each one's centre, drawn radius and height under the wall's foot, mm (`legColumnsOf`). */
  legs: ReadonlyArray<{ x: number; y: number; radiusMm: number; heightMm: number }>;
  /** The bumpon cut in each pad's bottom face, mm (`bumponPocketOf`). */
  bumponPocket: { radiusMm: number; depthMm: number };
  side: 'left' | 'right';
}

/** How far a pad's bumpon cut starts under the ring's bottom face, so it opens cleanly, mm. */
const POCKET_OVERSHOOT_MM = 0.5;

/** The wedge: the solid, the number of openings it leaves (its genus: the open middle, one more where the outline
 * pinches the inner edge apart, and one more under the lip wherever a leg's shadow cuts the ring through), how many
 * legs it is cut round, and its pads. */
export interface TentBody {
  /** The ring, the lip and the pads as one watertight Manifold, in the desk frame; the caller deletes it. */
  solid: ManifoldInstance;
  openings: number;
  /** The legs whose cut disc meets the ring's band. */
  legCuts: number;
  /** The pads: how many, how far across each is, and their centres on the desk (x, y), mm. */
  pads: { count: number; diameterMm: number; centres: Array<[number, number]> };
}

const inTurnReach = (deg: number): boolean => deg > -90 && deg < 90;

/**
 * The wedge in the desk frame (`TentBody`). Throws, named, when an angle is outside (-90, 90) degrees, the outline is
 * not a ring, nothing of the outline lies the ring's inner width inside the wall, no place on the outline clears the
 * legs for a pad, no pad fits inside the ring's outer face, or the ring, the lip and the pads do not close into a solid.
 */
export function buildTentBody(input: TentBodyInput, mf: ManifoldModule): TentBody {
  const { footprint, bottomZ, tentDeg, tiltDeg, floorMm, legs, bumponPocket, side } = input;
  if (!inTurnReach(tentDeg)) throw new Error(`the tent ${tentDeg} deg is outside -90 to 90`);
  if (!inTurnReach(tiltDeg)) throw new Error(`the tilt ${tiltDeg} deg is outside -90 to 90`);
  if (!(floorMm > 0)) throw new Error(`the wedge's floor ${floorMm} mm is not over 0`);
  const m = deskTurnOf(side, tentDeg, tiltDeg);
  // The plane's map: a plan point (x, y) of the plane z = bottomZ to its place on the desk, `planOf` its linear part
  // (whose determinant is the plane's normal's z, over 0 for angles inside the reach) and `planBack` that part's inverse.
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const planOf = ([x, y]: readonly [number, number]): [number, number] => [m[0][0] * x + m[0][1] * y, m[1][0] * x + m[1][1] * y];
  const planBack = ([x, y]: readonly [number, number]): [number, number] =>
    [(m[1][1] * x - m[0][1] * y) / det, (-m[1][0] * x + m[0][0] * y) / det];
  const deskOf = ([x, y]: readonly [number, number]): [number, number] => {
    const [px, py] = planOf([x, y]);
    return [px + m[0][2] * bottomZ, py + m[1][2] * bottomZ];
  };
  const planeZ = ([x, y]: readonly [number, number]): number => m[2][0] * x + m[2][1] * y + m[2][2] * bottomZ;

  const held: Array<CrossSection | ManifoldInstance> = [];
  const keep = <T extends CrossSection | ManifoldInstance>(made: T): T => {
    held.push(made);
    return made;
  };
  const mapped = (region: CrossSection, map: (p: readonly [number, number]) => [number, number]): CrossSection =>
    keep(region.warp((v) => {
      const [x, y] = map([v[0], v[1]]);
      v[0] = x;
      v[1] = y;
    }));
  try {
    const outline = keep(new mf.CrossSection([distinctPoints(footprint)], 'Positive'));
    const offsetOf = (deltaMm: number): CrossSection =>
      keep(outline.offset(deltaMm, 'Round', 2, roundSegments(Math.abs(deltaMm))));
    const outer = offsetOf(TENT_RING_OUTER_MM);
    const inner = offsetOf(-TENT_RING_INNER_MM);
    if (inner.isEmpty()) {
      throw new Error(`the case's bottom outline is too small for the ring: no part of it is over ${2 * TENT_RING_INNER_MM} mm across`);
    }
    const fullRingBand = keep(outer.subtract(inner));

    // The ring's bottom: the floor under the plane's lowest point over the ring's outer edge.
    let lowestPlaneZ = Infinity;
    for (const contour of toPolygons(outer)) for (const p of contour) lowestPlaneZ = Math.min(lowestPlaneZ, planeZ(p));
    const ringBottomZ = lowestPlaneZ - floorMm;

    // Each leg's disc with the clearance: a polygon round the disc, so the clearance holds at every chord's middle as
    // at its corners. The lip takes the bare disc. The ring takes the disc's shadow: the ring's sides stand vertical
    // on the desk while the leg leans with the half, and a point of the leg a depth d under the ring's top stands over
    // the plan point of the plane its own axis, turned, lays it on: `lean` per mm of depth, so the disc is swept that
    // far for the leg's whole height.
    const lean = planBack([-m[0][2], -m[1][2]]);
    const discAt = (x: number, y: number, r: number): CrossSection => {
      const segments = roundSegments(r);
      return keep(keep(mf.CrossSection.circle(r / Math.cos(Math.PI / segments), segments)).translate([x, y]));
    };
    const discs: CrossSection[] = [];
    const shadows: CrossSection[] = [];
    for (const { x, y, radiusMm, heightMm } of legs) {
      const r = radiusMm + TENT_LEG_PLAN_CLEARANCE_MM;
      const disc = discAt(x, y, r);
      discs.push(disc);
      shadows.push(keep(mf.CrossSection.hull([disc, discAt(x + heightMm * lean[0], y + heightMm * lean[1], r)])));
    }
    const legCuts = shadows.filter((shadow) => !keep(shadow.intersect(fullRingBand)).isEmpty()).length;
    const unionOf = (cuts: CrossSection[]): CrossSection | null => (cuts.length > 0 ? keep(mf.CrossSection.union(cuts)) : null);
    const cutBy = (cut: CrossSection | null, band: CrossSection): CrossSection => (cut ? keep(band.subtract(cut)) : band);
    const shadowed = unionOf(shadows);

    // The pads: a polygon round each circle, so the rim holds at every chord's middle as at its corners; the cut a
    // polygon inside its circle, as the baseplate's pocket is. On the desk the ring's outer face is the plan's under
    // the plane's map, and a pad's centre the nearest point to its place at which the circle lies inside that face and
    // meets it: the face's region set in by the pad's radius, its edge. A pad is clear where it meets no leg's shadow.
    const padRadiusMm = bumponPocket.radiusMm + TENT_PAD_RIM_MM;
    const padSegments = roundSegments(padRadiusMm);
    const padCircle = keep(mf.CrossSection.circle(padRadiusMm / Math.cos(Math.PI / padSegments), padSegments));
    const landing = mapped(padCircle, planBack);
    const centreLine = toPolygons(keep(mapped(outer, planOf).offset(-padRadiusMm, 'Round', 2, padSegments)));
    if (centreLine.length === 0) {
      throw new Error(`no bumpon pad ${(2 * padRadiusMm).toFixed(1)} mm across fits inside the ring's outer face`);
    }
    const padAt = (p: [number, number]): [number, number] => planBack(nearestOnContours(centreLine, planOf(p)));
    const padOf = ([x, y]: [number, number]): CrossSection => keep(landing.translate([x, y]));
    const clearAt = (centre: [number, number]): boolean => shadowed === null || keep(padOf(centre).intersect(shadowed)).isEmpty();
    const places = tentPadPlacesOf(distinctPoints(footprint), padAt, clearAt);
    // The pads' plans, held inside the ring's outer face where a corner of their polygons would pass it.
    const padsPlan = keep(keep(mf.CrossSection.union(places.map(padOf))).intersect(outer));

    const ringBand = cutBy(shadowed, fullRingBand);
    const lipBand = cutBy(unionOf(discs), keep(outer.subtract(offsetOf(TENT_LIP_CLEARANCE_MM))));

    // A band laid on the desk by the plane's map and lifted on vertical sides from the ring's bottom to the turned plane.
    const liftedOf = (band: CrossSection): ManifoldInstance => keep(keep(band.extrude(1)).warp((v) => {
      const plan: [number, number] = [v[0], v[1]];
      [v[0], v[1]] = deskOf(plan);
      v[2] = v[2] > 0.5 ? planeZ(plan) : ringBottomZ;
    }));
    const ring = liftedOf(ringBand);

    // The pads: each pad's column under the turned plane, trimmed to its foot (`tentBody.foot.ts`): a disc
    // `TENT_PAD_HEIGHT_MM` tall with a 45 degree rise into the ring's inner wall, and the ring's height where the ring
    // is lower. They fuse with the ring in a volume, inside its band.
    const deskCentres = places.map(deskOf);
    const holeContours = toPolygons(mapped(inner, deskOf));
    const feet = deskCentres.map((c) => keep(padFootOf(mf, holeContours, c, padRadiusMm, ringBottomZ)));
    const pads = keep(liftedOf(padsPlan).intersect(keep(mf.Manifold.union(feet))));
    // The lip: its band stood square on the plane in the half's frame, reaching `TENT_LIP_SINK_MM` down into the ring,
    // then turned with it.
    const lip = keep(keep(keep(lipBand.extrude(TENT_LIP_HEIGHT_MM + TENT_LIP_SINK_MM)).translate([0, 0, -TENT_LIP_SINK_MM])).warp((v) => {
      [v[0], v[1], v[2]] = turnedBy(m, [v[0], v[1], bottomZ + v[2]]);
    }));

    // Each pad's bumpon cut, in the ring's bottom face under the pad's centre on the desk.
    const pocketCircle = keep(mf.CrossSection.circle(bumponPocket.radiusMm, roundSegments(bumponPocket.radiusMm)));
    const pockets = deskCentres.map(([x, y]) =>
      keep(keep(keep(pocketCircle.translate([x, y])).extrude(bumponPocket.depthMm + POCKET_OVERSHOOT_MM)).translate([0, 0, ringBottomZ - POCKET_OVERSHOOT_MM])));

    const body = keep(mf.Manifold.union([ring, lip, pads])).subtract(keep(mf.Manifold.union(pockets)));
    if (body.isEmpty() || !(body.getProperties().volume > 0)) {
      body.delete();
      throw new Error("the ring, the lip and the pads under the case's bottom outline do not close into a solid");
    }
    // The openings, from the plan: the lip stands on the ring, so the body's Euler characteristic is the ring's and
    // the lip's less their shared footprint's, and one connected body's genus is one less that.
    const shared = keep(ringBand.intersect(lipBand));
    const openings = 1 - (eulerOf(ringBand) + eulerOf(lipBand) - eulerOf(shared));
    return { solid: body, openings, legCuts, pads: { count: places.length, diameterMm: 2 * padRadiusMm, centres: deskCentres } };
  } finally {
    held.forEach((made) => made.delete());
  }
}
