/**
 * baseplateGenerator.columns.ts -- the baseplate's hardware columns, both engines': the keyed relief a column cuts in
 * the ridge (`columnKeyRelief`), the cone relief and the column's cut under a wall boss (`bossColumnRelief`) and the
 * boss's seat on it (`bossSeatOverBaseplateMm`). The column a screw or magnet stands on over the slab's top
 * (`baseplateColumnFor`) is `data/baseplateStack.ts`'s. The slab, the ridge's numbers and the screw placement
 * rules are `baseplateGenerator.ts`'s.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { bossFaceGapMm } from '../shell/shellScrews/shellScrews.types';
import type { BaseplateColumn } from '@/data/baseplateStack';

/**
 * The hardware columns. The slab is the board's `baseplateThicknessMm`
 * (4 mm on a new board, `CASE_BASEPLATE_THICKNESS_MM`; the slider goes to 3); hardware set into it that needs more
 * stands on a column on the slab's top, one per screw or magnet, both engines:
 *   - a screw: the head enters the underside, and its recess's floor (the face the head seats on) keeps
 *     `FASTENER_PLASTIC_MM` of plastic to the column's top. Counterbored (the recess is the head's height
 *     and `HEAD_RECESS_BELOW_FLUSH_MM` deep): M2 2.2 + 1.2, none on a 4 mm slab and 0.4 mm proud of a 3 mm one;
 *     M3 3.2 + 1.2, 0.4 and 1.4. Countersunk M2 (1.2 deep) and M3 (1.7) need none;
 *   - a magnet: inserted from underneath and captured by the brim in the slab's top face, the catalog's
 *     45-degree lip `MAGNET_CAPTURE_LIP_MM` tall over the magnet (`shell/shellCavity/shellCavity.magnet.ts`
 *     cuts the pocket). A column only where the magnet's thickness and the lip exceed the slab (6x3 and 8x3 on a
 *     3 mm slab: 0.6 mm), the lip then on the column.
 * The column's radius is the relief's (the recess's mouth, or the magnet's seat at the joint's clearance) plus
 * `FASTENER_PLASTIC_MM`.
 * Where a column stands in the ridge's footprint it is the ridge's cutting tool: a relief the column's
 * shape grown by `COLUMN_KEY_CLEARANCE_MM` all round (its side and its top) is cut out of the ridge
 * (`columnKeyRelief`), so the baseplate keys into the ridge at every screw; the ridge bears on the brim
 * everywhere else. A wall boss keeps its length and moves to its column: its seat is the boss's box on its
 * attachment face over the column's top (`bossFaceGapMm`): a bolt boss 1 mm, the air gap the screw pulls the baseplate
 * across; a magnet boss flush on it (`bossSeatOverBaseplateMm`). With no column the seat is over the slab's top the
 * same way.
 */

/** The keyed relief's clearance round a column, side and top, mm. */
const COLUMN_KEY_CLEARANCE_MM = 0.5;

/** The keyed relief a column cuts in the ridge: its radius, and its top over the slab's top (the ridge's
 * underside), mm. `null` with no column. */
export function columnKeyRelief(column: BaseplateColumn): { radiusMm: number; topOverBaseplateMm: number } | null {
  if (column.heightMm <= 0) return null;
  return { radiusMm: column.radiusMm + COLUMN_KEY_CLEARANCE_MM, topOverBaseplateMm: column.heightMm + COLUMN_KEY_CLEARANCE_MM };
}

/**
 * The relief under a boss and the column's corner cut. Under a
 * boss the ridge's relief is a 45-degree cone: its rim at the slab's top (the ridge's underside) is the keyed
 * relief's radius (the column's base radius plus `COLUMN_KEY_CLEARANCE_MM`), and it narrows upward until it meets
 * the boss's side; where the boss's seat stands higher than that (a tall column) the relief runs on up at the
 * boss's radius to the seat. The cone is fixed by the boss and the ridge; the column yields: it keeps its base
 * radius at the slab's top and its outer top corner is cut back at 45 degrees only as far as keeps its face
 * `COLUMN_KEY_CLEARANCE_MM` inside the relief at every height, above the slab's top only. The column's wall
 * (`FASTENER_PLASTIC_MM`) holds at the head's relief; the cut top may be thinner. A column with no boss over it keeps
 * the plain relief (`columnKeyRelief`).
 */
export interface BossColumnRelief {
  /** The cone's rim at the slab's top, and the boss's radius it narrows to, mm. */
  rimRadiusMm: number;
  bossRadiusMm: number;
  /** Over the slab: where the cone meets the boss's side, and the relief's top (the cone's, or the seat). */
  coneTopMm: number;
  topOverBaseplateMm: number;
  /** The column after its cut: where the 45-degree cut ends over the slab, and its radius from there up. */
  cutTopMm: number;
  columnTopRadiusMm: number;
}

/** The cone relief and the column's cut under a boss of radius `bossRadiusMm` on `column` (see
 * `BossColumnRelief`); `null` with no column. */
export function bossColumnRelief(column: BaseplateColumn, bossRadiusMm: number): BossColumnRelief | null {
  if (column.heightMm <= 0) return null;
  const rimRadiusMm = column.radiusMm + COLUMN_KEY_CLEARANCE_MM;
  const coneTopMm = Math.max(0, rimRadiusMm - bossRadiusMm);
  // The column's face at height z stands the clearance inside the relief: min(base, max(boss, rim - z) - 0.5).
  const cutTopMm = Math.min(column.heightMm, Math.max(0, column.radiusMm - (bossRadiusMm - COLUMN_KEY_CLEARANCE_MM)));
  return {
    rimRadiusMm, bossRadiusMm, coneTopMm,
    topOverBaseplateMm: Math.max(coneTopMm, bossSeatOverBaseplateMm(column)),
    cutTopMm,
    columnTopRadiusMm: column.radiusMm - cutTopMm,
  };
}

/** A wall boss's seat over the slab's top, mm: the column's top, then the boss's box on its attachment face
 * (`bossFaceGapMm`: 1 mm for a bolt boss, flush for a magnet boss). */
export function bossSeatOverBaseplateMm(column: BaseplateColumn): number {
  return column.heightMm + bossFaceGapMm(column.kind);
}
