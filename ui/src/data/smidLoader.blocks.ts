/**
 * smidLoader.blocks -- THE BOX'S JOINERY AS NUMBERS: where the corner blocks stand and how big they are, their heat-set
 * inserts, where the lower blocks stand off the walls' bottom, and the screw holes the left, the right and the top take
 * into them. Pure numbers from the box's size, screw size and head style; the loader checks the joinery fits the box
 * with them, and the builders (`viewport/CraftCanvas/craftBox.joinery.ts`, `craftPanel.build.ts`,
 * `craftBox.baseplate.ts`) place the solids and the holes by them, so a hole is never typed by the user.
 *
 * THE BLOCKS. Each of the four corners inside the walls, against the inner faces of the front or back and of the left
 * or right, carries two: an upper block under the top panel's underside and a lower block on the baseplate. The rest
 * of the corner is open, so the face between them is free for parts. The CARRIERS (`SMID_BLOCK_CARRIER_FACES`, the one
 * declaration every reader follows) are the front and the back: each carries its four blocks unioned on (a front or
 * back and its blocks print as one piece); the left, the right, the top and the baseplate screw into them. So the
 * screws are on the sides, the top and the underside, and the front, the face most seen, has none.
 *
 * THE INSERTS AND THE BLOCKS ARE FIXED: a size and a place per screw size (`smidJoineryOf`), never computed from a panel
 * or the box's size. Each block takes two, both blind and of the catalog's insert hole: one in its end on its axis (the
 * top screws into an upper block's end, the baseplate into a lower block's), and one in the face that looks at the left
 * or right panel, directly inside the end insert, a wall's thickness past that insert's floor. A block is as tall as
 * those two inserts with a wall past the side insert. So every face screwed on takes a screw in each of its four
 * corners.
 *
 * THE BASEPLATE sits inside the walls' perimeter, as a keyboard's does: its edge a slip inside the walls' inner faces,
 * its underside the keyboard's wall gap below the walls' bottom, so the walls rest on it through the lip along their
 * foot and never on the desk. The lower blocks stand on it: recessed from the walls' bottom by the baseplate's top, and
 * by the column a counterbored head needs on the slab (the keyboard's rule, `baseplateColumnFor`). A block's square
 * holds that column under it in either head style, so the block is one size per screw.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSmid, SmidBoxFace, SmidMountingHole, SmidScrewSize } from '../types/lykillSmid';
import type { ScrewHeadStyle } from '../types/keyboardTypes.fastenerMode';
import { resolveScrewHardware } from './hardwareCatalog';
import { SMID_PANEL_THICKNESS_MM } from './smidLoader.extent';
import {
  BASEPLATE_EDGE_SLIP_MM, BASEPLATE_THICKNESS_MM, WALL_DESK_GAP_MM, baseplateColumnFor, headRecessDims, type BaseplateColumn,
} from './baseplateStack';

/** The wall round an insert, and between two inserts' holes, mm: a designed feature is 2 mm by the print rules. */
const SMID_BLOCK_WALL_MM = 2;

/** The faces that carry the corner blocks, built on them: the one declaration of which face does. */
const SMID_BLOCK_CARRIER_FACES: readonly SmidBoxFace[] = ['front', 'back'];

/** Whether `face` carries the corner blocks (a box's front and back); the other faces are screwed into them. */
export function smidFaceCarriesBlocks(face: SmidBoxFace): boolean {
  return SMID_BLOCK_CARRIER_FACES.includes(face);
}

/** A box: the kind that has blocks. */
type SmidBox = Extract<LykillSmid, { kind: 'box' }>;

/** One corner of the box, where its two blocks stand: which corner, and its centre on the plan (the box centred on x and y). */
export interface SmidBlockCorner {
  /** `-1` on the left, `1` on the right. */
  signX: -1 | 1;
  /** `-1` at the front, `1` at the back. */
  signY: -1 | 1;
  xMm: number;
  yMm: number;
}

/** The fixed joinery of one screw size. */
interface SmidJoinery {
  /** The insert's hole as the keyboard's bosses cut it: the catalog's pilot diameter, the pocket and its melt chamber. */
  insert: { diameterMm: number; depthMm: number };
  /** A block's square in plan, mm. */
  blockSquareMm: number;
  /** A block's height from its end, mm: its end insert, a wall, its side insert and a wall. */
  blockHeightMm: number;
  /** From a block's end to the axis of its side insert, mm. */
  sideInsertFromEndMm: number;
}

/** The baseplate's top over the walls' bottom, mm: the slab less the gap the walls stand off the desk by. */
export const SMID_BASEPLATE_TOP_MM = BASEPLATE_THICKNESS_MM - WALL_DESK_GAP_MM;

/** The column a screw of `screwSize` with a `style` head needs on the baseplate's slab (none where the slab holds the
 * head, a countersunk one), the keyboard's rule. */
function smidBaseplateColumnOf(screwSize: SmidScrewSize, style: ScrewHeadStyle): BaseplateColumn {
  return baseplateColumnFor({ kind: 'screw', recess: headRecessDims(resolveScrewHardware(screwSize), style) }, BASEPLATE_THICKNESS_MM);
}

/** A length rounded up to the next tenth of a millimetre. */
const upToTenth = (mm: number): number => Math.ceil(mm * 10 - 1e-9) / 10;

/**
 * The fixed joinery of `screwSize`: its insert; its block's square (the insert's hole and a wall each side, or the
 * counterbored head's baseplate column and the baseplate's slip each side, whichever is larger); the side insert's place
 * (the end insert's depth, a wall, and the side insert's radius in from the block's end); and the block's height (the
 * side insert's place, its radius and a wall).
 */
export function smidJoineryOf(screwSize: SmidScrewSize): SmidJoinery {
  const spec = resolveScrewHardware(screwSize);
  const insert = { diameterMm: spec.pilotDiameter, depthMm: spec.pilotDepth + spec.meltReservoirDepth };
  const column = smidBaseplateColumnOf(screwSize, 'counterbored');
  const sideInsertFromEndMm = insert.depthMm + SMID_BLOCK_WALL_MM + insert.diameterMm / 2;
  return {
    insert,
    blockSquareMm: upToTenth(Math.max(insert.diameterMm + 2 * SMID_BLOCK_WALL_MM, 2 * (column.radiusMm + BASEPLATE_EDGE_SLIP_MM))),
    blockHeightMm: upToTenth(sideInsertFromEndMm + insert.diameterMm / 2 + SMID_BLOCK_WALL_MM),
    sideInsertFromEndMm,
  };
}

/** Where a box's lower blocks stand over the walls' bottom, mm: on the baseplate, or on the column its head style needs. */
export function smidBlockFootMm(craft: SmidBox): number {
  return SMID_BASEPLATE_TOP_MM + smidBaseplateColumnOf(craft.screwSize, craft.screwHeadStyle).heightMm;
}

/** The four corners of `craft` that carry blocks, front-left, front-right, back-left, back-right; none for a Panel. */
export function smidBlockCornersOf(craft: LykillSmid): SmidBlockCorner[] {
  if (craft.kind !== 'box') return [];
  const { lengthMm, widthMm } = craft.size;
  const square = smidJoineryOf(craft.screwSize).blockSquareMm;
  const x = lengthMm / 2 - SMID_PANEL_THICKNESS_MM - square / 2;
  const y = widthMm / 2 - SMID_PANEL_THICKNESS_MM - square / 2;
  return ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([signX, signY]) => ({ signX, signY, xMm: signX * x, yMm: signY * y }));
}

/**
 * Where a carrying face's blocks stand across it, on its own plane (seen from outside, x right): the middle of the
 * block at each end of its inner face, so the two places `-x` and `x`. Alike on the front and the back, the back's x
 * running against the world's.
 */
export function smidBlockEndsMm(craft: SmidBox): [number, number] {
  const x = Math.abs(smidBlockCornersOf(craft)[0].xMm);
  return [-x, x];
}

/**
 * The side inserts of a corner on a carrying face's own plane (y up, the origin at the middle of the wall): the upper block's
 * below the wall's top, the lower block's above its foot.
 */
export function smidSideInsertHeights(craft: SmidBox): { upperMm: number; lowerMm: number } {
  const { heightMm } = craft.size;
  const fromEnd = smidJoineryOf(craft.screwSize).sideInsertFromEndMm;
  return { upperMm: heightMm / 2 - fromEnd, lowerMm: -heightMm / 2 + smidBlockFootMm(craft) + fromEnd };
}

/**
 * The screw holes of `face` of `craft` into the blocks, on the panel's own plane (seen from outside, x right, y up, the
 * origin at the middle of the panel's rectangle): the top at the four upper blocks' ends, the left and right at their
 * corners' side inserts, the upper block's and the lower's, so in each of the four corners but the `joined` ones, where
 * the two panels print as one piece and no screw joins them. The faces that carry the blocks take none; neither does a
 * Panel.
 */
export function smidBlockScrewHolesOf(
  craft: LykillSmid, face: SmidBoxFace, joined: readonly Pick<SmidBlockCorner, 'signX' | 'signY'>[] = [],
): SmidMountingHole[] {
  if (craft.kind !== 'box') return [];
  const all = smidBlockCornersOf(craft);
  const blockCorners = face === 'top' ? all : all.filter((c) => !joined.some((j) => j.signX === c.signX && j.signY === c.signY));
  const { upperMm, lowerMm } = smidSideInsertHeights(craft);
  const corners = (xs: number[]): SmidMountingHole[] => xs.flatMap((x) => [{ x, y: upperMm }, { x, y: lowerMm }]);
  if (face === 'top') return blockCorners.map((c) => ({ x: c.xMm, y: c.yMm }));
  if (smidFaceCarriesBlocks(face)) return [];
  // The left's x runs against the world's y (seen from outside, its right is toward the front); the right's runs along
  // it (its right is toward the back). Each side takes the corners at its own end of the box.
  return face === 'left'
    ? corners(blockCorners.filter((c) => c.signX === -1).map((c) => -c.yMm))
    : corners(blockCorners.filter((c) => c.signX === 1).map((c) => c.yMm));
}

/**
 * The plain lines for a box whose joinery does not fit it, none when it does (and none for a Panel). A corner's two side
 * inserts need a wall between their holes; on a box shorter than two blocks the upper and the lower block overlap and
 * are one solid.
 */
export function smidBlockFitLines(craft: LykillSmid): string[] {
  if (craft.kind !== 'box') return [];
  const { lengthMm, widthMm, heightMm } = craft.size;
  const { insert, blockSquareMm: square, sideInsertFromEndMm } = smidJoineryOf(craft.screwSize);
  const lines: string[] = [];
  const cornerMm = heightMm - smidBlockFootMm(craft);
  const neededMm = 2 * sideInsertFromEndMm + insert.diameterMm + SMID_BLOCK_WALL_MM;
  if (cornerMm < neededMm - 1e-9) {
    lines.push(`the ${craft.screwSize} inserts do not fit the corner blocks: a corner stands ${cornerMm.toFixed(1)} mm from the lower block's foot to the top and needs ${neededMm.toFixed(1)} mm, a box ${(neededMm + heightMm - cornerMm).toFixed(1)} mm tall`);
  }
  const betweenMm = 2 * square;
  if (lengthMm - 2 * SMID_PANEL_THICKNESS_MM < betweenMm - 1e-9 || widthMm - 2 * SMID_PANEL_THICKNESS_MM < betweenMm - 1e-9) {
    lines.push(`the ${square.toFixed(1)} mm corner blocks do not fit the box: its length and width, less the two panels each, must be at least ${betweenMm.toFixed(1)} mm`);
  }
  return lines;
}
