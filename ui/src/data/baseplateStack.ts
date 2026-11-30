/**
 * baseplateStack.ts -- the baseplate's stack as pure numbers from the catalog, read by the keyboard's engines and by the
 * craft box's joinery (`smidLoader.blocks.ts`): a screw's head recess as numbers, the slab's thickness, the plastic round
 * a fastener, the wall's gap off the desk and the baseplate's slip inside the wall, and the column a screw or magnet
 * stands on over the slab (`baseplateColumnFor`). The ridge's relief round a column and a boss's seat on it are
 * `viewport/enclosure/baseplateGenerator.columns.ts`'s; the recess's cutter is `viewport/shell/shellHeadRecess/`'s.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  COUNTERBORE_RADIAL_CLEARANCE_MM,
  HEAD_RECESS_BELOW_FLUSH_MM,
  MAGNET_CAPTURE_LIP_MM,
  MAGNET_SEAT_RADIAL_CLEARANCE_MM,
  type ScrewHardwareSpec,
  type ScrewHeadStyle,
} from './hardwareCatalog';

/** A head recess's numbers, from the panel face the head enters. */
export interface HeadRecessDims {
  style: ScrewHeadStyle;
  /** The shaft's clearance hole through the rest of the panel, mm (the catalog's `plateDiameter`). */
  clearanceRadiusMm: number;
  /** The recess's radius at the face, mm. */
  mouthRadiusMm: number;
  /** How deep the recess runs at `mouthRadiusMm` before the cone (the whole recess when counterbored), mm. */
  straightDepthMm: number;
  /** Face to the recess's bottom, where only the clearance hole goes on, mm. */
  depthMm: number;
}

/** The recess of one screw in one style, as numbers. */
export function headRecessDims(spec: ScrewHardwareSpec, style: ScrewHeadStyle): HeadRecessDims {
  const clearanceRadiusMm = spec.plateDiameter / 2;
  if (style === 'countersunk') {
    return {
      style,
      clearanceRadiusMm,
      mouthRadiusMm: spec.countersunkDiameter / 2,
      straightDepthMm: HEAD_RECESS_BELOW_FLUSH_MM,
      depthMm: spec.countersinkDepth + HEAD_RECESS_BELOW_FLUSH_MM,
    };
  }
  const depthMm = spec.socketHeadHeightMm + HEAD_RECESS_BELOW_FLUSH_MM;
  return {
    style,
    clearanceRadiusMm,
    mouthRadiusMm: spec.socketHeadDiameterMm / 2 + COUNTERBORE_RADIAL_CLEARANCE_MM,
    straightDepthMm: depthMm,
    depthMm,
  };
}

/** The least baseplate slab the keyboard's slider offers, mm: the screw's head recess, the plastic over it and the
 * bumpon pocket stack to no more (a screw or magnet that needs more stands on a column on the slab's top). A box's
 * baseplate is this thickness always, and the calibration gauge's slab is this or its magnet's seat, the thicker. */
export const BASEPLATE_THICKNESS_MM = 3;

/** The keyboard case's baseplate slab where its file's `case` block names none, mm, one figure for both engines (the
 * store's initial `baseplateThicknessMm`): thick enough that a counterbored M2 head sits in the slab with no column
 * (its recess and the plastic over it stack to 3.4; the slider's whole step over that is 4; M3 keeps 0.4), and that a
 * standing part's insert (a 3 mm insert and its expansion gap, 3.4 mm) is blind in it. */
export const CASE_BASEPLATE_THICKNESS_MM = 4;

/** THE PLASTIC ROUND A FASTENER, one number, mm: over a screw's head in a baseplate column, round a column's hole, over
 * a hidden insert to the plate's top, under a head recess in the plate's pad and round the pad's mouth. */
export const FASTENER_PLASTIC_MM = 1.2;

/** What a column stands for: a screw by its head recess, or a magnet by its size. */
export type BaseplateColumnHardware =
  | { kind: 'screw'; recess: Pick<HeadRecessDims, 'mouthRadiusMm' | 'depthMm'> }
  | { kind: 'magnet'; diameterMm: number; thicknessMm: number; seatClearanceMm?: number };

/** A hardware column on the slab's top. */
export interface BaseplateColumn {
  kind: BaseplateColumnHardware['kind'];
  /** The column's radius, mm: the relief's plus `FASTENER_PLASTIC_MM`. */
  radiusMm: number;
  /** How far the column stands over the slab's top, mm; 0: the slab gives enough, no column. */
  heightMm: number;
}

/** Column heights are rounded to this, mm: 2.2 + 1.2 - 3 is 0.4, not 0.40000000000000036 (a counterbored M2 on the
 * least slab). */
const COLUMN_ROUND_MM = 1e-6;

/** What one screw or magnet is set in: the relief's radius (the recess's mouth, or the magnet's seat), the seat's
 * depth from the face it enters (the recess's, or the magnet's thickness) and what must stand over it
 * (`FASTENER_PLASTIC_MM` over a recess, the capture lip over a magnet), mm. The columns and the legs' floors
 * (`baseplateGenerator.legs.ts`) read it. */
export function hardwareStackOf(hardware: BaseplateColumnHardware): { reliefRadiusMm: number; seatMm: number; overMm: number } {
  return hardware.kind === 'screw'
    ? { reliefRadiusMm: hardware.recess.mouthRadiusMm, seatMm: hardware.recess.depthMm, overMm: FASTENER_PLASTIC_MM }
    : { reliefRadiusMm: hardware.diameterMm / 2 + (hardware.seatClearanceMm ?? MAGNET_SEAT_RADIAL_CLEARANCE_MM), seatMm: hardware.thicknessMm, overMm: MAGNET_CAPTURE_LIP_MM };
}

/** `mm` rounded to the columns' grid (`COLUMN_ROUND_MM`) and never under 0. */
export const roundStackMm = (mm: number): number => Math.max(0, Math.round(mm / COLUMN_ROUND_MM) * COLUMN_ROUND_MM);

/** The column one screw or magnet needs on a slab `slabMm` thick (see `FASTENER_PLASTIC_MM`). */
export function baseplateColumnFor(hardware: BaseplateColumnHardware, slabMm: number): BaseplateColumn {
  const { reliefRadiusMm, seatMm, overMm } = hardwareStackOf(hardware);
  return { kind: hardware.kind, radiusMm: reliefRadiusMm + FASTENER_PLASTIC_MM, heightMm: roundStackMm(seatMm + overMm - slabMm) };
}

/** The column under a baseplate screw or magnet of the keyboard's joint: none where a leg stands under it (`onLeg`:
 * the leg supplies the depth, its height floored at the stack, `baseplateGenerator.legs.ts`), else
 * `baseplateColumnFor`'s. Every reader of the joint's column (the drill, the wall bosses' seat, the case's floors)
 * reads this one. */
export function jointColumnFor(hardware: BaseplateColumnHardware, slabMm: number, onLeg: boolean): BaseplateColumn {
  const column = baseplateColumnFor(hardware, slabMm);
  return onLeg ? { ...column, heightMm: 0 } : column;
}

/** How far the wall's skin stands off the desk plane, mm: the ridge's underside is the baseplate's
 * thickness less this over the wall's bottom, so the wall rests on the baseplate, never on the desk. */
export const WALL_DESK_GAP_MM = 0.25;

/** The sideways clearance between an alignment-ledge baseplate's edge and the wall's inner face, mm. The
 * flat side builder reads it to place the baseplate's screws (`baseplateHoleInsetMm`). */
export const BASEPLATE_EDGE_SLIP_MM = 0.15;
