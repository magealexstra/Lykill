/**
 * baseplateZDatums.ts -- the flat case's Z stack, in the half frame the case bodies, the switches and the
 * PCB mesh are all drawn in (one frame, the rendered one).
 *
 * - PCB faces come from `resolveRenderedPcbDatum` (section 2): the PCB top is the switch housing bottom,
 *   the underside is top - board thickness (MX, 1.6 mm board: top 0.0, underside -1.6).
 * - The cavity floor: Z_floor = Z_pcb_underside - H_under_pcb, the baseplate face the PCB looks down at,
 *   so the space under the PCB is exactly `underPcbClearanceMm`; the desk: Z_desk = Z_floor - T_baseplate.
 * - The case floor datum (`floorDatumZ`, the wall bottom and the baseplate's `bottomZ`) from that stack,
 *   or on a handwired flat half from the space under the socket bodies (`resolveCaseFloorDatumZ`, section 3), with the walls kept tall enough for the screw bosses.
 * - The flat walls' top, the faceplate's underside (`resolveFlatWallTopZ`).
 *
 * Screw hardware dimensions live in `@/data/hardwareCatalog.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SwitchType, SocketVariant } from '@/types/keyboardTypes';
import { socketPlateHeightMmOf, switchGeometrySpecOf } from '@/data/switchGeometry';
import { computeDynamicFloorDatum } from './DynamicCavityEngine';
import { resolvePlateTopDatumZ } from '../shell/socketSolid/socketSolid.criticalPoints';
import { socketReachUnderSlabMm } from '../flat/flatPlate/flatPlate.types';
import { resolveFlatPlateRimMm } from '../flat/flatPlate/flatPlate.rim';
import { deepestKeySocketMm } from '../keyModels/keyModels.keyPart';

// ============================================================================
// 1. The Z stack
// ============================================================================

/**
 * The Z stack in the half frame:
 * - Z_pcb_bottom = resolveRenderedPcbDatum(switchType, pcbThicknessMm).undersideZ
 * - Z_floor = Z_pcb_bottom - H_under_pcb (the cavity floor: the baseplate face under the PCB)
 * - Z_desk = Z_floor - baseplate_thickness
 *
 * MX, 1.6 mm board, 3 mm baseplate, clearance 5.9 (the M2 heat-set PCB stack's floor):
 * -1.6 / -7.5 / -10.5.
 */
function computeBaseplateZDatums(options: {
  switchType: SwitchType;
  pcbThicknessMm: number;
  underPcbClearanceMm: number;
  baseplateThicknessMm: number;
}): { zPcbBottom: number; zFloor: number; zDesk: number } {
  const zPcbBottom = resolveRenderedPcbDatum(options.switchType, options.pcbThicknessMm).undersideZ;
  const zFloor = zPcbBottom - options.underPcbClearanceMm;
  const zDesk = zFloor - options.baseplateThicknessMm;
  return { zPcbBottom, zFloor, zDesk };
}

// ============================================================================
// 2. Rendered PCB datum
// ============================================================================

/**
 * Z of the rendered PCB's TOP face in the half frame, in mm: the face the switch housing seats on.
 *
 * In PCB mode a switch GLB is mounted at its key node's flat datum (Z = 0) plus
 * `glbModelOriginOffsetZMm` (`keyModels.switchAndKeycap.tsx`), and the registry puts the housing
 * bottom `housingBottomOffsetBelowPlateMm` below that origin. So the PCB top is
 * `glbModelOriginOffsetZMm - housingBottomOffsetBelowPlateMm` (0.00 for every registered family).
 *
 * The PCB GLB is authored with its UNDERSIDE at Z = 0 (`Scripts/board_import/board_import_model.py`), so
 * it is mounted at the underside's Z (`resolveRenderedPcbDatum`), one board thickness under this top.
 */
function computeRenderedPcbTopZ(switchType: SwitchType): number {
  const spec = switchGeometrySpecOf(switchType);
  return spec.glbModelOriginOffsetZMm - spec.housingBottomOffsetBelowPlateMm;
}

/** The two PCB faces a standoff column can meet, in the half frame. */
export interface RenderedPcbDatum {
  /** PCB top Z: the switch housing bottom (the faceplate-mount column end). */
  topZ: number;
  /** PCB underside Z = top - board thickness (the baseplate-mount column top). */
  undersideZ: number;
  /** Board thickness (the board file's `geometry.dimensions[side].thicknessMm`). */
  thicknessMm: number;
}

/**
 * The rendered PCB datum. `RealisticPCBSubstrate` mounts the PCB mesh (underside at Z = 0 in its
 * own file) at `undersideZ`, and the standoff columns end at `undersideZ` / `topZ`, so the mesh
 * and the columns agree by construction. Only meaningful when a PCB is rendered
 * (`selectIsPcbRendered`); the column builder receives `null` otherwise.
 */
export function resolveRenderedPcbDatum(
  switchType: SwitchType,
  pcbThicknessMm: number,
): RenderedPcbDatum {
  const topZ = computeRenderedPcbTopZ(switchType);
  return { topZ, undersideZ: topZ - pcbThicknessMm, thicknessMm: pcbThicknessMm };
}

// ============================================================================
// 3. Case floor datum
// ============================================================================

/**
 * The case floor datum `floorDatumZ` from the Z stack: the Z the wall bottom sits at and the Z
 * `buildBaseplateGeometry` receives as `bottomZ`. The plate rises from `bottomZ` to `bottomZ + thickness`
 * inside the wall's alignment ledge (`zDeskBottom = bottomZ`, `zDeskTop = bottomZ + thickness`), so
 * `bottomZ = zDesk` and the baseplate top face is `zFloor`.
 *
 * The one floor rule `CaseMeshRenderer` applies per half. One height control, `underPcbClearanceMm` (the
 * Under-PCB Cavity Clearance slider), read per stack (its floor is `underPcbClearanceMinFor`):
 * - a PCB is rendered (`selectIsPcbRendered`): the Z stack above, in the rendered frame, for this half's
 *   board thickness. The space under the PCB is exactly `underPcbClearanceMm`.
 * - no PCB, on a flat half (`wallTopZ` given: `resolveFlatWallTopZ`, which the callers pass for a
 *   coplanar key field only): the space under the plate's socket bodies, which hang
 *   `socketReachUnderSlabMm` under the wall top (0 for the MX `mx` body: the plate is the body's
 *   full depth without a PCB), is `underPcbClearanceMm`; the reach is the deepest of the half's keys' own sockets
 *   (`deepestKeySocketMm`).
 * - no PCB otherwise (a curved half, or a caller without the wall top): the dynamic floor,
 *   `computeDynamicFloorDatum` (the lowest socket point, each socket's bottom collar, less
 *   `minCavityHeightMm`).
 * The first two go to the desk datum, the wall's bottom.
 * Given `wallTopZ` and `wallHeightMinMm` (the bosses' own floor, `wallHeightMinFor`), never so high that
 * the baseplate's top stands less than `wallHeightMinMm` under the wall top: the store keeps the clearance
 * at its floor, and this is the rule's own guard.
 */
export function resolveCaseFloorDatumZ(options: {
  isPcbRendered: boolean;
  nodes: Parameters<typeof computeDynamicFloorDatum>[0];
  switchType: SwitchType;
  pcbThicknessMm: number;
  underPcbClearanceMm: number;
  baseplateThicknessMm: number;
  minCavityHeightMm: number;
  socketVariant: SocketVariant;
  wallTopZ?: number;
  wallHeightMinMm?: number;
}): number {
  const { baseplateThicknessMm, switchType, socketVariant } = options;
  let floorZ: number;
  if (options.isPcbRendered) {
    const zDatums = computeBaseplateZDatums({
      switchType: options.switchType,
      pcbThicknessMm: options.pcbThicknessMm,
      underPcbClearanceMm: options.underPcbClearanceMm,
      baseplateThicknessMm,
    });
    floorZ = zDatums.zDesk;
  } else if (typeof options.wallTopZ === 'number') {
    const reachMm = socketReachUnderSlabMm(
      deepestKeySocketMm(options.nodes, { switchType, socketVariant }),
      socketPlateHeightMmOf(socketVariant, switchType),
    );
    const zFloor = options.wallTopZ - reachMm - options.underPcbClearanceMm;
    floorZ = zFloor - baseplateThicknessMm;
  } else {
    floorZ = computeDynamicFloorDatum(options.nodes, { minCavityHeightMm: options.minCavityHeightMm, switchType, socketVariant });
  }
  if (typeof options.wallTopZ === 'number' && typeof options.wallHeightMinMm === 'number') {
    // The baseplate's top stands over the floor by its thickness.
    floorZ = Math.min(floorZ, options.wallTopZ - options.wallHeightMinMm - baseplateThicknessMm);
  }
  return floorZ;
}

/**
 * The flat walls' top, the faceplate's underside, in the half frame: the
 * plate's top face (`resolvePlateTopDatumZ`, the board socket's top) less the plate's thickness at the wall,
 * where the plate's edge rests: the socket zone (the socket's own plate height, with a PCB as without) or, with no
 * PCB, the rim thickness (`resolveFlatPlateRimMm`: the wall keeps its shape and its height and
 * its top goes down by the extra). The same Z `useEnclosureGeometries` gives the wall as
 * `faceplateZDatums.ringZBot`: 0.30 on an MX PCB board with the `mx` socket, 4.70 under the collar without a
 * PCB and no rim.
 */
export function resolveFlatWallTopZ(options: {
  useStandardPcb: boolean;
  switchType: SwitchType;
  plateZDelta: number;
  socketVariant?: SocketVariant | string | null;
  /** The store's `rimThicknessMm`: the plate's edge thickness, ignored with a PCB. */
  rimThicknessMm?: number | null;
}): number {
  const { switchType } = options;
  const plateTopZ = resolvePlateTopDatumZ(options.useStandardPcb, switchType, options.socketVariant, options.plateZDelta);
  return plateTopZ - resolveFlatPlateRimMm({
    plateHeightMm: socketPlateHeightMmOf(options.socketVariant, switchType),
    hasPcb: options.useStandardPcb,
    storedRimMm: options.rimThicknessMm,
  });
}
