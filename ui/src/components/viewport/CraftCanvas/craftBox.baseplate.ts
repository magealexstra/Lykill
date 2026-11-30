/**
 * craftBox.baseplate -- THE BOX'S BASEPLATE. The keyboard's baseplate builder (`enclosure/baseplateGenerator.ts`,
 * `buildBaseplateGeometry`) on the box's footprint, inside its walls as a keyboard's sits inside its walls: the slab's
 * edge the wall's thickness and the keyboard's slip in from the footprint, square corners, the keyboard's one slab
 * thickness and bottom bevel; then drilled as the keyboard's is (`manifold/manifoldBaseplate.ts`): a clearance hole with
 * the box's head recess from the underside under each corner (the baseplate screws into the lower blocks' ends), on the
 * column a counterbored head needs on the slab (the lower block stands on it, `data/smidLoader.blocks.ts`), and a blind pocket in
 * the underside for each foot. It is a lid: nothing is mounted to it.
 *
 * The feet follow the four corner screws (`enclosure/baseplateAccessories.ts` `feetAtScrews`): a foot at each, its pocket
 * over the head's recess, cut to the project's one bump-on figure (`bumponPocketOf`).
 *
 * The baseplate is built in the assembled box's frame: centred on x and y, its top face where the walls' lip bears on it
 * (`SMID_BASEPLATE_TOP_MM` over the walls' bottom on z 0) and its underside the keyboard's wall gap below z 0, which is
 * where the box stands it.
 *
 * Pure but for the Manifold module.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import { SMID_BASEPLATE_TOP_MM, smidJoineryOf, smidBlockCornersOf } from '@/data/smidLoader.blocks';
import { SMID_PANEL_THICKNESS_MM } from '@/data/smidLoader.extent';
import type { LykillSmid } from '@/types/lykillSmid';
import { buildBaseplateGeometry, bumponPocketOf, feetAtScrews } from '../enclosure';
import { buildDrilledBaseplateManifold } from '../manifold/manifoldBaseplate';
import { BASEPLATE_THICKNESS_MM } from '@/data/baseplateStack';
import { clearanceReadsShort } from '../validation/clearanceReading';

/** The slab a foot's pocket leaves under it at the least, mm: four 0.2 mm layers, a lying slab's floor by the print rules. */
const FOOT_FLOOR_MIN_MM = 0.8;

/** One built baseplate. */
export interface CraftBaseplateBuild {
  /** The solid the scene draws and the export writes, in the assembled box's frame. */
  geometry: THREE.BufferGeometry;
  /** The genus the printed baseplate stands at: a through hole per corner; the feet's pockets are blind. */
  expectedGenus: number;
  /** What the numbers could not do, one line each, for the collisions bar. */
  lines: string[];
}

/**
 * The baseplate of box `craft`, built and drilled, its feet's pockets cut to the bump-on figure `cut`. Throws, naming what is wrong, for a craft that is not a box, a
 * footprint with no ring or a drill that leaves nothing.
 */
export function buildCraftBaseplate(
  mf: ManifoldToplevel, craft: LykillSmid, cut: { bumponDiameterMm?: number; bumponDepthMm?: number },
): CraftBaseplateBuild {
  if (craft.kind !== 'box') throw new Error('only a box has a baseplate');
  const { lengthMm, widthMm } = craft.size;
  const thicknessMm = BASEPLATE_THICKNESS_MM;
  const topZ = SMID_BASEPLATE_TOP_MM;
  const bottomZ = topZ - thicknessMm;
  // The walls' bottom outer ring: the slab stands inside the walls by their thickness and the slip, as a keyboard's.
  const footprintPolygon = [
    { x: -lengthMm / 2, y: -widthMm / 2 }, { x: lengthMm / 2, y: -widthMm / 2 },
    { x: lengthMm / 2, y: widthMm / 2 }, { x: -lengthMm / 2, y: widthMm / 2 },
  ];
  const wallThicknessMm = SMID_PANEL_THICKNESS_MM;

  const holes = smidBlockCornersOf(craft).map((p) => ({ x: p.xMm, y: p.yMm }));
  // A foot at each corner screw, its pocket over the head's recess.
  const feet = feetAtScrews(holes);

  const lines: string[] = [];
  const pocketDepthMm = bumponPocketOf(cut).depthMm;
  if (clearanceReadsShort(thicknessMm - pocketDepthMm, FOOT_FLOOR_MIN_MM)) {
    lines.push(`the bumpons' ${pocketDepthMm} mm pockets leave ${(thicknessMm - pocketDepthMm).toFixed(1)} mm of a ${thicknessMm} mm baseplate, under the ${FOOT_FLOOR_MIN_MM} mm a lying slab needs`);
  }

  const solid = buildBaseplateGeometry({
    footprintPolygon, baseplateThicknessMm: thicknessMm, bottomZ, wallThicknessMm,
  }).baseplateGeometry;
  const drilled = buildDrilledBaseplateManifold(solid, mf, {
    fasteners: holes.map((h) => ({ ...h, style: 'screw' })),
    screwSize: craft.screwSize,
    headStyle: craft.screwHeadStyle,
    // The lower block over each column: its square holds the column (`smidJoineryOf`).
    wallBossRadiusMm: smidJoineryOf(craft.screwSize).blockSquareMm / 2,
    baseplateThicknessMm: thicknessMm,
    zDeskBottom: bottomZ,
    zDeskTop: topZ,
    bumpons: feet,
    bumponDiameterMm: cut.bumponDiameterMm,
    bumponDepthMm: cut.bumponDepthMm,
  });
  solid.dispose();
  // Per-face normals: the baseplate stays flat-shaded, as the keyboard's does.
  const flat = drilled.toNonIndexed();
  drilled.dispose();
  flat.computeVertexNormals();
  return { geometry: flat, expectedGenus: holes.length, lines };
}
