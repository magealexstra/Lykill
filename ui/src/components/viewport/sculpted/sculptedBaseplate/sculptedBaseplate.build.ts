/**
 * sculptedBaseplate.build.ts -- the baseplate of a sculpted half in the baseplate mounting mode,
 * and its fit check.
 *
 * Not a new generator: the flat engine's (`enclosure/baseplateGenerator.ts` `buildBaseplateGeometry`)
 * in its alignment-ledge style, then drilled by the flat engine's drill
 * (`manifold/manifoldBaseplate.ts` `buildDrilledBaseplateManifold`), as the flat hook does it. Its
 * footprint here is the wall's inner face at the floor (the walls' inner ring), and its edge is ONE inset from it
 * (`BaseplateLedgeInsets`): that face less the slip (`BASEPLATE_SLIP_MM`, 0.21 mm all round), under the ridge. As in
 * the flat engine, every ring is a single inset from the one source ring: the ridge's ring is the same inner ring
 * pulled in `RIDGE_OUT_MM` (`sculptedWalls/sculptedWalls.ridge.ts`), and the baseplate's edge is never made from the
 * ridge's, since a ring pulled in past a tight bend and pushed back out does not land on the face it left. The
 * baseplate's top outer edge takes the mirror of the ridge's wedge (`TOP_CHAMFER_MM`, the generator's top chamfer):
 * a 45-degree face on the wedge's plane but for the drill's weld (`SLOPE_SEAT_MM`), so the baseplate slides up into
 * the wedge and seats on it as modelled (a bolt pulls it no higher than that), and prints with no overhang either; the
 * slip (`BASEPLATE_SLIP_MM`) is the vertical edge's alone.
 * Its bottom is the floor (the desk plane), its top the wedge's apex, and the wall's bottom
 * stands `WALL_DESK_GAP_MM` over the desk; bump-ons go under the baseplate. The outer
 * floor loop cannot be the footprint: the sculpted walls' inner loop is not an inset of it (the outer loop
 * is the inner one offset Round and resampled). The screw holes are the bosses' centres (`sculptedWalls.bosses.ts`),
 * sized from the store's `baseplateScrewSize` (the baseplate joint's screw: boss, pilot and hole), each with the
 * baseplate's head recess from below (`shell/shellHeadRecess`), in the slab alone: a flat plate with holes, no column
 * on its top (the walls refuse a slab too thin for its hardware before anything is built, `sculptedJointColumnOf`,
 * `sculptedWalls/sculptedWalls.ridge.ts`; the case's default, `CASE_BASEPLATE_THICKNESS_MM`, holds a counterbored
 * M2). The feet are the flat engine's
 * (`enclosure/baseplateGenerator.legs.ts` `baseplateFeetOf`): with the feet on one at every hole, its bumpon pocket
 * (the Desk Interaction card's diameter and depth) cut by the drill over the head's recess, or over the magnet's
 * pocket; the half's placed feet; the mount leg at its place or the half's centre; each on a leg with the legs on, the
 * column then off under the screws. A bare pocket at a screw covers its hole and stands inside the plate's bottom face,
 * slid in off the screw where the screw is by the edge (`sculptedBaseplate.pockets.ts`). A foot standing where it cannot,
 * and a pocket that cannot do both, are built and named (`issues`). No tripod boss. The silicone bumpons are drawn from
 * the feet (`sculptedRubberFeetOf`), at the pocket where it slid, by the viewport's one hardware renderer.
 * With magnets at the joint every hole is the baseplate's magnet pocket
 * instead (`shell/shellCavity/shellCavity.magnet.ts`: through at the seat from the underside, the 45-degree lip at
 * the top), under the dactyl's magnet bosses.
 *
 * Its fit against the shell is checked at export: the volume the two share (0 expected).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { PlanHoleCut } from '../../holes/holes.cut';
import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { magnetSeatRadiusMm, resolveScrewHardware, type MagnetJoint } from '@/data/hardwareCatalog';
import {
  buildBaseplateGeometry,
  computeBaseplateRings,
  RIDGE_OUT_MM,
  type BaseplateLedgeInsets,
} from '../../enclosure/baseplateGenerator';
import {
  areaCentroidOf, baseplateFeetOf, feetIssuesOf, feetNumbersOf, holeDiscsOf, jointHardwareOf, screwsOnLegs, type FeetSettings,
} from '../../enclosure/baseplateGenerator.legs';
import { buildRubberFeetGeometry } from '../../enclosure/baseplateAccessories';
import { buildDrilledBaseplateManifold } from '../../manifold/manifoldBaseplate';
import { vertexCountOf } from '../../manifold/manifoldBufferGeometry';
import { solidFromArrays } from '../../manifold/manifoldMeshArrays';
import { disposeAll } from '../../shell/outline2d';
import { headRecessProfile } from '../../shell/shellHeadRecess';
import { BASEPLATE_SLIP_MM } from '../sculptedWalls';
import { slideBumponPockets } from './sculptedBaseplate.pockets';
import type { InsertBoreTolerances, ScrewHeadStyle, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import type { Foot, FootSpot } from '@/types/keyboardTypes.feet';
import { jointColumnFor, type BaseplateColumn } from '../../../../data/baseplateStack';

interface SculptedBaseplateMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

export interface SculptedBaseplate {
  mesh: SculptedBaseplateMesh;
  /** The feet it is built with (`baseplateFeetOf`). */
  feet: Foot[];
  /** The half's centre, its baseplate outline's area centroid, and the floor the baseplate's underside stands on. */
  centre: { x: number; y: number };
  floorZ: number;
  /** What stands where it cannot, one line each (`feetIssuesOf`). */
  issues: string[];
  ms: number;
  log: string[];
}

/** The feet: the Desk Interaction card's fields (`FeetSettings`), and the half's placed feet and its mount leg's place
 * (`placedFeet{Side}`, `mountLegAt{Side}`), in the build frame. */
export interface SculptedBaseplateFeetInput {
  settings: FeetSettings;
  placed: FootSpot[];
  mountAt: { x: number; y: number } | null;
}

export interface SculptedBaseplateVerdict {
  pass: boolean;
  issues: string[];
}

/** Above this a shared or probed volume is real, not float noise, mm3. */
const BASEPLATE_FIT_TOLERANCE_MM3 = 1e-3;

/** The baseplate's edge, from the wall's inner ring: that face less the slip, under the ridge. One inset from the
 * face it clears, so every edge of the baseplate runs beside its wall edge at the slip; the ridge's ring is that same
 * inner ring pulled in, and a ring pushed back out from it does not land on the wall's face at a tight bend. */
const WALL_INSETS: BaseplateLedgeInsets = { slabEdgeMm: BASEPLATE_SLIP_MM };

/** The top chamfer's face off the wedge's, square to both, mm: the drill welds the baseplate's vertices to a 0.01 mm
 * grid (`manifold/manifoldBufferGeometry.ts`), which moves a corner of the face up to 0.005 mm toward the wedge in plan
 * and 0.0035 by its height; this keeps the moved face off the wedge. A bolted baseplate seats 0.028 mm over the model,
 * a ninth of `WALL_DESK_GAP_MM`. */
const SLOPE_SEAT_MM = 0.02;

/** The top chamfer's width and depth, mm: the mirror of the ridge's wedge (`RIDGE_OUT_MM` wide and deep, from the
 * wall's inner face), its face `SLOPE_SEAT_MM` off the wedge's. The slab's edge stands the slip in from the wall's
 * inner face, where the wedge is the slip over its foot, so the wedge's plane meets the slab's edge `RIDGE_OUT_MM`
 * less the slip under the slab's top, the face sqrt 2 times its offset lower, and the slab's top as far in from its
 * edge (1.818 mm at 0.21). */
const TOP_CHAMFER_MM = RIDGE_OUT_MM - BASEPLATE_SLIP_MM + Math.SQRT2 * SLOPE_SEAT_MM;

/** The joint's column on a sculpted baseplate `baseplateThicknessMm` thick (`jointColumnFor`: none on legs). The walls
 * refuse one that stands over the slab's top (`sculptedWalls.ridge.ts` `refuseColumnsThroughRidge`), so the baseplate
 * built is a flat plate with holes. */
export function sculptedJointColumnOf(input: {
  screwSize: StandoffScrewSize;
  headStyle: ScrewHeadStyle;
  magnet: MagnetJoint | null;
  baseplateThicknessMm: number;
  feet: Pick<SculptedBaseplateFeetInput, 'settings'>;
}): BaseplateColumn {
  return jointColumnFor(jointHardwareOf(input.screwSize, input.headStyle, input.magnet), input.baseplateThicknessMm, screwsOnLegs(input.feet.settings));
}

/**
 * The baseplate under the walls' ridge: its edge from `innerRing` (the wall's inner face at the floor,
 * `SculptedLipResult`'s `innerRing`, CCW, in plan), with the screw holes at `holes` and a foot at each, and the
 * Cutter's base holes (`cutterHoles`) cut through the slab alone by the drill, before its columns and legs join it.
 * Throws when the drill returns no indexed mesh.
 */
export function buildSculptedBaseplate(input: {
  mf: ManifoldToplevel;
  innerRing: [number, number][];
  floorZ: number;
  baseplateThicknessMm: number;
  screwSize: StandoffScrewSize;
  holes: { x: number; y: number }[];
  /** Every screw's head recess from the underside. */
  headStyle: ScrewHeadStyle;
  /** The joint's magnet; every hole is its baseplate pocket. `null`: screws. */
  magnet: MagnetJoint | null;
  feet: SculptedBaseplateFeetInput;
  /** The Export tab's insert bore tolerances: the mount leg's bore. */
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
  /** The Cutter's base holes' cut loops, in plan; none: no hole. */
  cutterHoles?: readonly PlanHoleCut[];
}): SculptedBaseplate {
  const t0 = performance.now();
  const { mf, floorZ, baseplateThicknessMm: thick } = input;
  // Built on z 0 and lifted to the floor after: the drill welds its vertices on a 0.01 mm grid, which would move
  // a face at an arbitrary floor z off the wall's. On z 0 the bottom and the top are on the grid, and the lift
  // puts the bottom on the floor and the top on the wedge's apex exactly.
  const wallFace = input.innerRing.map((p) => ({ x: p[0], y: p[1] }));
  const { headStyle, magnet } = input;
  const recess = headRecessProfile(resolveScrewHardware(input.screwSize), headStyle);
  const hardware = jointHardwareOf(input.screwSize, headStyle, magnet);
  const { settings } = input.feet;
  const column = sculptedJointColumnOf({ screwSize: input.screwSize, headStyle, magnet, baseplateThicknessMm: thick, feet: input.feet });
  const numbers = feetNumbersOf(settings, hardware, thick, input.insertBoreToleranceMm);
  // The slab's edge as the generator builds it (the wall thickness is unread with the ledge's insets): the half's
  // centre and the outline the feet are checked on.
  const rings = computeBaseplateRings({ footprintPolygon: wallFace, plateThicknessMm: thick, wallThicknessMm: 0, ledgeInsets: WALL_INSETS });
  if (!rings) throw new Error(`baseplate: the inner ring has under three distinct points (${wallFace.length} given)`);
  const centre = areaCentroidOf(rings.slab);
  const holes = input.holes.map((h) => ({ x: h.x, y: h.y, style: magnet ? 'magnet' : 'screw' }));
  const holeDiscs = holeDiscsOf(holes, input.screwSize, headStyle, magnet);
  // The pockets at the screws stand where they cover the hole and clear the plate's bottom face (`sculptedBaseplate.pockets.ts`).
  const slid = slideBumponPockets({
    feet: baseplateFeetOf({ settings, numbers, screws: input.holes, placed: input.feet.placed, mountAt: input.feet.mountAt, centre }),
    numbers, holes: holeDiscs, edge: rings.bottomFace,
  });
  const feet = slid.feet;
  const issues = [...feetIssuesOf({ feet, numbers, outline: rings.slab, holes: holeDiscs }), ...slid.issues];
  const raw = buildBaseplateGeometry({
    footprintPolygon: wallFace,
    bottomZ: 0,
    ledgeInsets: WALL_INSETS,
    topChamferMm: TOP_CHAMFER_MM,
    baseplateThicknessMm: thick,
    hasTripodMount: false,
  });
  const generated = raw.baseplateGeometry;
  let drilled: THREE.BufferGeometry | null = null;
  try {
    drilled = buildDrilledBaseplateManifold(generated, mf, {
      fasteners: holes,
      screwSize: input.screwSize,
      headStyle,
      magnetJoint: magnet,
      baseplateThicknessMm: thick,
      zDeskBottom: 0,
      zDeskTop: thick,
      bumpons: feet,
      legWidthMm: numbers.legWidthMm,
      bumponDiameterMm: settings.bumponDiameterMm,
      bumponDepthMm: settings.bumponDepthMm,
      holes: input.cutterHoles ?? [],
    });
    const pos = drilled.getAttribute('position');
    const index = drilled.getIndex();
    if (vertexCountOf(drilled) === 0 || !index) throw new Error('baseplate: the drill returned no indexed mesh');
    const vertProperties = Float32Array.from(pos.array as ArrayLike<number>);
    for (let i = 2; i < vertProperties.length; i += 3) vertProperties[i] += floorZ;
    const mesh = { vertProperties, triVerts: Uint32Array.from(index.array as ArrayLike<number>) };
    const ms = performance.now() - t0;
    const recessLabel = magnet
      ? `${magnet.spec.size} magnet pockets, ${(2 * magnetSeatRadiusMm(magnet)).toFixed(2)} mm seat with the capture lip`
      : `${headStyle} ${(2 * recess.mouthRadiusMm).toFixed(1)} x ${recess.depthMm.toFixed(1)} mm`;
    const legs = feet.some((f) => f.legHeightMm > 0)
      ? `, legs ${numbers.legHeightMm.toFixed(2)} x ${numbers.legWidthMm.toFixed(1)} mm (floors ${numbers.legHeightFloorMm.toFixed(2)} x ${numbers.legWidthFloorMm.toFixed(1)})`
      : '';
    const slidPockets = slid.slides.filter((s) => s.slideMm > 0);
    const pockets = slidPockets.length > 0
      ? `, pockets slid in off screws ${slidPockets.map((s) => `${s.screwIndex + 1}: ${s.slideMm.toFixed(2)} mm${s.offEdgeMm > 0 ? ` (${s.offEdgeMm.toFixed(2)} mm into the edge margin)` : ''}`).join(', ')}`
      : '';
    return {
      mesh,
      feet,
      centre,
      floorZ,
      issues,
      ms,
      log: [`baseplate: the flat generator (its edge the wall's inner face less ${BASEPLATE_SLIP_MM.toFixed(2)} mm, under the ridge; its top edge cut ${TOP_CHAMFER_MM.toFixed(3)} mm at 45 degrees into the wedge) on the ${input.innerRing.length}-point inner ring, ${thick} mm, ${input.holes.length} ${input.screwSize} holes (${(2 * recess.clearanceRadiusMm).toFixed(1)} mm, ${recessLabel}) at the bosses, ${column.heightMm > 0 ? `each on a ${(2 * column.radiusMm).toFixed(1)} x ${column.heightMm.toFixed(2)} mm column` : 'no columns'}, ${feet.length} bumpons (${feet.map((f) => f.at).join(', ')})${pockets}${legs}; ${mesh.triVerts.length / 3} triangles; ${ms.toFixed(1)} ms`],
    };
  } finally {
    // The generator is given no feet and no tripod boss here (the feet are the drill's, and the viewport draws their
    // silicone from the published feet, `sculptedRubberFeetOf`), so it builds the slab alone.
    raw.baseplateGeometry.dispose();
    drilled?.dispose();
  }
}

/**
 * The silicone bumpons of a sculpted half's baseplate, for the viewport's one hardware renderer (`HardwareMeshes`): the
 * flat engine's display cones (`buildRubberFeetGeometry`), one at every foot but the mount leg, each hanging from its
 * desk face (the slab's underside `floorZ`, or its leg's bottom face), at the pocket's centre where the pocket was slid
 * off its screw (`pocketAt`), else at the foot. `feet` are the baseplate's own (`SculptedBaseplate.feet`, in the half's
 * frame); `bumponDiameterMm` is the Desk Interaction card's. Undefined with no bumpon; the caller disposes it.
 */
export function sculptedRubberFeetOf(feet: readonly Foot[], floorZ: number, bumponDiameterMm: number): THREE.BufferGeometry | undefined {
  const bumpons = feet.filter((f) => f.at !== 'mount');
  if (bumpons.length === 0) return undefined;
  return buildRubberFeetGeometry(
    bumpons.map((f) => {
      const at = f.at === 'screw' && f.pocketAt ? f.pocketAt : f;
      return { x: at.x, y: at.y, deskZ: floorZ - f.legHeightMm };
    }),
    bumponDiameterMm / 2,
  );
}

/** The baseplate's fit against the shell it goes into: the volume they share. */
export function checkSculptedBaseplate(input: {
  mf: ManifoldToplevel;
  baseplate: SculptedBaseplate;
  shell: SculptedBaseplateMesh;
}): SculptedBaseplateVerdict {
  const { mf, baseplate } = input;
  const handles: Array<Manifold | null> = [];
  try {
    const plate = solidFromArrays(mf, baseplate.mesh);
    handles.push(plate);
    const shell = solidFromArrays(mf, input.shell);
    handles.push(shell);
    const shared = mf.Manifold.intersection(shell, plate);
    handles.push(shared);
    const overlapWithShellMm3 = shared.getProperties().volume;
    const issues: string[] = [];
    if (overlapWithShellMm3 > BASEPLATE_FIT_TOLERANCE_MM3) issues.push(`the baseplate shares ${overlapWithShellMm3.toFixed(4)} mm3 with the walls`);
    return { pass: issues.length === 0, issues };
  } finally {
    disposeAll(...handles);
  }
}
