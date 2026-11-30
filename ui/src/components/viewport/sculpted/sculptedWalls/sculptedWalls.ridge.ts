/**
 * sculptedWalls.ridge.ts -- the baseplate mode's lip: the wall's foot and the ridge the baseplate bears on. The
 * flange and the baseplate are two mounting modes; with the flange off a baseplate fits up inside the walls like the
 * flat board's.
 *
 * Why a vertical foot. The sculpted walls lean inward from the floor up. So in this mode both skins' columns end
 * on their floor ends as without it, at `baseTopZ`, and below that the wall is vertical, its full thickness.
 *
 * The ridge (the numbers are both engines', `enclosure/baseplateGenerator.ts`). Bottom up:
 *   - the wall's bottom: the annulus from the outer ring (the outer skin's ends) in to the inner one (the inner
 *     skin's), zippered as the plain floor is, `WALL_DESK_GAP_MM` over the floor (the desk plane), so the wall's
 *     skin never touches the desk: the load path is wall, ridge, baseplate, feet, desk;
 *   - the outer face: the outer ring, straight up from the wall's bottom to `baseTopZ`;
 *   - the inner face: the inner ring, straight up from the wall's bottom to the ridge's foot, `RIDGE_OUT_MM` under
 *     the baseplate's top (the floor plus its thickness);
 *   - the ridge's underside, the wedge: from the inner ring at the ridge's foot up and in at 45 degrees to the
 *     ridge ring at the baseplate's top, facing down and in. The wedge's apex is the ridge ring at the baseplate's
 *     top; the baseplate's top outer edge carries the mirror cut (`sculptedBaseplate/`), its face on this one's
 *     plane, so the baseplate slides up into the wedge and bears on it as modelled (the slip, `BASEPLATE_SLIP_MM`,
 *     is its vertical edge's alone);
 *   - the ridge's inner face: the ridge ring (the inner ring pulled in by `RIDGE_OUT_MM`), straight up
 *     `RIDGE_TALL_MM` from the baseplate's top; the bosses and the baseplate read it (the baseplate's edge
 *     stands `RIDGE_OUT_MM` less the slip out from it, at the wall's inner face less `BASEPLATE_SLIP_MM`);
 *   - the chamfer: from the ridge's top edge out and up at 45 degrees to the inner ring at `baseTopZ`
 *     (`RIDGE_CHAMFER_TOP_MM` over the baseplate's top), where the inner skin's columns end.
 * A dactyl prints floor-down: under the baseplate's top no face of the walls but the wall's bottom on the bed faces
 * down shallower than 45 degrees, so the ridge prints without supports. The wedge reshapes the faces between the
 * floor and the wall's bottom only through the ridge's foot, which stands over the wall's bottom by the baseplate's
 * thickness less `RIDGE_OUT_MM` and `WALL_DESK_GAP_MM`: a baseplate too thin for that is refused before building
 * (`ridgeHeights`). The baseplate's bottom stays the floor and the wall's bottom `WALL_DESK_GAP_MM` over it. The
 * flat engine's ridge keeps its flat underside (its baseplate may be a cut sheet). The faces are flat (no fillets).
 * The ridge ring is
 * the inner ring pulled in with `offsetRingUnfolded` (`enclosure/baseplatePolygonUtils.ts`), the
 * function the flat baseplate generator insets its footprint with, and the baseplate is that generator on
 * the ridge ring (`sculptedBaseplate/`). The rings have the columns' count and order, so every band pairs index
 * for index, one quad of two triangles a pair (the wedge's quad has its two edges parallel, `RIDGE_OUT_MM` apart in
 * plan and in height, so both its triangles lie on one 45-degree plane); where an offset folds (a concave corner
 * tighter than it) coincident points share one vertex and the collapsed triangles are left out.
 *
 * No columns through the ridge: the baseplate is a flat plate with holes. A screw's or a magnet's column on the slab's
 * top would stand through the wedge and the ridge under its boss, so the walls refuse one before building, by the
 * figure the joint's hardware asks of the slab (`refuseColumnsThroughRidge`: the stack, the seat and what stands over
 * it, `data/baseplateStack.ts`); a plate that thick needs none (the case's default, 4 mm, holds a
 * counterbored M2). Nothing is cut from the ridge for the baseplate.
 *
 * No pads: the ridge is the plain ridge all round, and a boss adds nothing to it. The
 * boss stands through the ridge, its disc cutting across the ridge's inner face, and unions with it and with the
 * wall behind it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2 } from 'manifold-3d';
import * as THREE from 'three';
import { RIDGE_CHAMFER_TOP_MM, RIDGE_OUT_MM, RIDGE_TALL_MM } from '../../enclosure/baseplateGenerator';
import { offsetRingUnfolded } from '../../enclosure/baseplatePolygonUtils';
import { signedArea } from '../../shell/outline2d';
import type { CTri, SculptedLipParams, WallSoup } from './sculptedWalls.types';
import { stitchFloor } from './sculptedWalls.stitch';
import { roundStackMm, WALL_DESK_GAP_MM } from '../../../../data/baseplateStack';

interface RidgeRings {
  /** The outer ring: the outer skin's floor ends. */
  outerRing: Vec2[];
  /** The ridge's inner face: the inner ring pulled in by `RIDGE_OUT_MM`, index for index with it. */
  ridgeRing: Vec2[];
  /** The inner ring (the inner skin's floor ends): the wall's inner face down to its bottom. */
  innerRing: Vec2[];
  /** Where the ridge ring runs back against the inner ring (the first such edge's start), or null: the ridge built
   * on it is doubled there, and the walls name it as a defect. */
  foldedAt: Vec2 | null;
}

/** The heights the ridge is built on. */
interface RidgeHeights {
  /** The wall's bottom: the floor plus `WALL_DESK_GAP_MM`. */
  wallBottomZ: number;
  /** The ridge's foot, `RIDGE_OUT_MM` under the baseplate's top: where the wedge leaves the wall's inner face. */
  ridgeFootZ: number;
  /** The baseplate's top, the floor plus its thickness: the wedge's apex on the ridge ring, where the bosses sit. */
  baseplateTopZ: number;
  /** The ridge's top edge, where the chamfer starts. */
  ridgeTopZ: number;
  /** The chamfer's top: where both skins' columns end. */
  baseTopZ: number;
}

/** Consecutive ring points closer than this are one point, mm. */
const COINCIDENT_MM = 1e-9;

/** A ridge edge runs against its inner edge when the two edges' dot product is under minus this, mm2: past the
 * rounding of two edges that are a point each. */
const FOLD_DOT_MM2 = 1e-9;

const toV2 = (ring: Vec2[]): THREE.Vector2[] => ring.map((p) => new THREE.Vector2(p[0], p[1]));

const fromV2 = (ring: THREE.Vector2[]): Vec2[] => ring.map((v) => [v.x, v.y] as Vec2);

/** The ridge's rings: the ridge ring pulled in from the inner ring by the ridge's reach, and the two skins' rings. */
export function ridgeRings(outer: Vec2[], inner: Vec2[]): RidgeRings {
  if (signedArea(inner) <= 0 || signedArea(outer) <= 0) throw new Error(`the skins' floor rings are not counter-clockwise (plan areas ${signedArea(outer).toFixed(1)} outer, ${signedArea(inner).toFixed(1)} inner, mm2)`);
  const ridgeRing = fromV2(offsetRingUnfolded(toV2(inner), -RIDGE_OUT_MM));
  // A fold: an edge of the ridge ring that runs against the inner ring's edge it was pulled in from. The bands built
  // on it are turned over and lie on their neighbours.
  const n = inner.length;
  const fold = ridgeRing.length !== n ? -1 : ridgeRing.findIndex((p, k) => {
    const q = ridgeRing[(k + 1) % n], a = inner[k], b = inner[(k + 1) % n];
    return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) < -FOLD_DOT_MM2;
  });
  return { outerRing: outer, ridgeRing, innerRing: inner, foldedAt: fold < 0 ? null : ridgeRing[fold] };
}

/** Refuses a baseplate whose joint column (`lip.jointColumn`) would stand over the slab's top: it would stand through
 * the ridge. Names the thickness that needs none: the slab and the column, the hardware's stack. */
export function refuseColumnsThroughRidge(lip: SculptedLipParams): void {
  const { kind, heightMm } = lip.jointColumn;
  if (heightMm <= 0) return;
  // On the columns' grid, written without its float noise (3.4, not 3.4000000000000004).
  const stackMm = +roundStackMm(lip.baseplateThicknessMm + heightMm).toFixed(6);
  throw new Error(`the baseplate's ${kind} columns would stand through the ridge; a plate of ${stackMm} mm or more needs none`);
}

/** The ridge's heights over the floor `floorZ` (the desk plane): the wall's bottom, the ridge's foot, the
 * baseplate's top (the wedge's apex), the ridge's top and the chamfer's top. Refuses a baseplate whose thickness
 * leaves the ridge's foot at or under the wall's bottom. */
export function ridgeHeights(floorZ: number, lip: SculptedLipParams): RidgeHeights {
  if (!(lip.baseplateThicknessMm > WALL_DESK_GAP_MM + RIDGE_OUT_MM)) {
    throw new Error(`a ${lip.baseplateThicknessMm} mm baseplate leaves the ridge's wedge no room over the wall's bottom (its foot ${RIDGE_OUT_MM} mm under the baseplate's top, the wall's bottom ${WALL_DESK_GAP_MM} mm over the floor)`);
  }
  const baseplateTopZ = floorZ + lip.baseplateThicknessMm;
  return {
    wallBottomZ: floorZ + WALL_DESK_GAP_MM,
    ridgeFootZ: baseplateTopZ - RIDGE_OUT_MM,
    baseplateTopZ,
    ridgeTopZ: baseplateTopZ + RIDGE_TALL_MM,
    baseTopZ: baseplateTopZ + RIDGE_CHAMFER_TOP_MM,
  };
}

/**
 * The ridge's faces. `outerTop` and `innerTop` are the vertex ids of the skins' last rows in ring order (at
 * `baseTopZ`, on the outer ring and the inner ring). Appends the new rings' vertices to `W.V`.
 * Each band is wound by its geometry: the outer face out, the wedge down and in, the inner face, the
 * ridge's face and the chamfer toward the cavity; the wall's bottom is zippered and wound against its
 * neighbours' edges as the plain floor is (`stitchFloor`). The build's edge check holds all of it to the skins.
 */
export function buildRidge(
  W: WallSoup,
  rings: RidgeRings,
  outerTop: number[],
  innerTop: number[],
  heights: RidgeHeights,
): { tris: CTri[]; floorTris: number } {
  const nO = rings.outerRing.length, nI = rings.innerRing.length;
  if (rings.ridgeRing.length !== nI || outerTop.length !== nO || innerTop.length !== nI) {
    throw new Error(`the ridge rings and the skins do not pair (rings ${nO} outer, ${nI} inner, ${rings.ridgeRing.length} ridge; skins ${outerTop.length} outer, ${innerTop.length} inner)`);
  }
  // One vertex per distinct point: a folded offset leaves runs of coincident points.
  const ring = (pts: Vec2[], z: number): number[] => {
    const ids: number[] = [];
    pts.forEach((p, k) => {
      const q = k > 0 ? pts[k - 1] : null;
      if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) <= COINCIDENT_MM) { ids.push(ids[k - 1]); return; }
      W.V.push(p[0], p[1], z);
      ids.push(W.V.length / 3 - 1);
    });
    const last = pts[pts.length - 1], first = pts[0];
    if (pts.length > 1 && Math.hypot(last[0] - first[0], last[1] - first[1]) <= COINCIDENT_MM) {
      const dup = ids[pts.length - 1];
      for (let k = pts.length - 1; k >= 0 && ids[k] === dup; k--) ids[k] = ids[0];
    }
    return ids;
  };
  const z0 = heights.wallBottomZ;
  const outerBottom = ring(rings.outerRing, z0);
  const innerBottom = ring(rings.innerRing, z0);
  const innerFoot = ring(rings.innerRing, heights.ridgeFootZ);
  const ridgeUnder = ring(rings.ridgeRing, heights.baseplateTopZ);
  const ridgeTop = ring(rings.ridgeRing, heights.ridgeTopZ);
  const tris: CTri[] = [];
  const push = (t: CTri): void => { if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) tris.push(t); };
  // A band between two CCW rings index for index, `lo` under `hi`: outward faces the rings' right-hand side.
  const band = (lo: number[], hi: number[], outward: boolean): void => {
    for (let a = 0; a < lo.length; a++) {
      const b = (a + 1) % lo.length;
      if (outward) { push([lo[a], lo[b], hi[b]]); push([lo[a], hi[b], hi[a]]); }
      else { push([lo[a], hi[b], lo[b]]); push([lo[a], hi[a], hi[b]]); }
    }
  };
  // The wedge: from the CCW ring `outer` (the inner ring at the ridge's foot) up and in to the CCW ring `inner` (the
  // ridge ring at the baseplate's top), index for index, facing down and in.
  const wedge = (outer: number[], inner: number[]): void => {
    for (let a = 0; a < outer.length; a++) {
      const b = (a + 1) % outer.length;
      push([outer[a], inner[a], outer[b]]);
      push([outer[b], inner[a], inner[b]]);
    }
  };
  band(outerBottom, outerTop, true);
  band(innerBottom, innerFoot, false);
  wedge(innerFoot, ridgeUnder);
  band(ridgeUnder, ridgeTop, false);
  band(ridgeTop, innerTop, false);
  // The wall's bottom: the outer loop against the inner loop, zippered (their counts differ) and wound
  // against the two faces' bottom edges.
  const distinct = (ids: number[]): number[] => ids.filter((id, k) => k === 0 || id !== ids[k - 1]).filter((id, k, a) => k < a.length - 1 || id !== a[0]);
  const edges = new Set<string>();
  for (const t of tris) {
    for (let e = 0; e < 3; e++) {
      const u = t[e], v = t[(e + 1) % 3];
      if (W.V[3 * u + 2] === z0 && W.V[3 * v + 2] === z0) edges.add(`${u}>${v}`);
    }
  }
  const floor = stitchFloor(W, distinct(innerBottom), distinct(outerBottom), edges);
  tris.push(...floor.tris);
  return { tris, floorTris: floor.tris.length };
}
