/**
 * A switch standard's figures under the names the engines read (`SwitchGeometrySpec`), laid out from the catalog on
 * each read, and the rules that read them: the keep-out under a switch, the keycap's skirt datum, the socket heights,
 * and the model's turn. The figures themselves live in the catalog: each standard's folder under
 * `assets/peripherals/switches/` declares its part (kind `keySwitch`, `KEY_PARTS` in `partCatalog.ts`) with every
 * figure in its `key` block and the figure's source noted beside it.
 *
 * Strict pure ASCII. Zero emojis.
 */

import { SwitchType, SocketVariant } from '@/types/keyboardTypes';
import { resolveSocketBandHeightMm, resolveSocketModelHeightMm } from '@/data/socketVariants';
import { keySwitchPartOf } from '@/data/partCatalog';
import type { KeySwitchOption } from '@/data/partCatalog.keyParts';
import type { LedSide, SwitchFamily } from '@/types/keyboardTypes.catalogEnums';

/** A switch standard's figures, mm, z up from the plate's top (the switch's seating flange) unless named otherwise. */
export interface SwitchGeometrySpec {
  /** The standard. */
  family: SwitchFamily;

  /** The plate cutout. `npm run sockets:measure` writes the folder's `key.cutoutMm` off the standard's parent socket
   * model: the socket models are what the engines build around, so no sheet figure is checked against it. */
  cutoutWidthXMm: number;
  cutoutLengthYMm: number;

  /** The plate stock the switch's own clips catch on. It is not the faceplate's thickness at a socket (the socket's,
   * `resolveSocketPlateThicknessMm`); it matters on a board with no sockets, where the plate thickness stays the
   * user's. */
  plateThicknessNominalMm: number;

  /** The plate's top to the PCB's top. */
  plateToPcbGapMm: number;
  /** The housing's base under the plate's top. */
  housingBottomOffsetBelowPlateMm: number;
  /** How far a PCB board lifts the switch model, whose origin is the seating flange (the folder's `pcbLiftMm`). */
  glbModelOriginOffsetZMm: number;

  /** How far the centre post and the solder pins reach under the PCB's top. */
  centerPinDepthBelowPcbMm: number;
  solderPinDepthBelowPcbMm: number;

  /** The travel to the bottom. */
  totalTravelMm: number;
  /** Heights above the plate's top: the upper housing's top, the stem's top at rest. */
  upperHousingHeightAbovePlateMm: number;
  stemHeightAtRestAbovePlateMm: number;

  /** The housing's flange in plan. */
  flangeWidthXMm: number;
  flangeLengthYMm: number;
  /** The socket model's outer footprint in plan, under the plate: not the flange, not the cutout. The socket's
   * critical points (`socketSolid.criticalPoints.ts`) put the top collar's corners on it. Only a standard whose
   * folder measures it has one. */
  socketCollarOuterWidthMm?: number;
  socketCollarOuterLengthMm?: number;

  /** The socket top's z for a hand-wired socket and for a PCB's SMD socket, about the plate's top. Nothing reads
   * them: they hold the socket top for the PCB sockets' placement. */
  handwireSocketTopDatumMm: number;
  pcbSocketTopDatumMm: number;

  /** The socket LED side the model's pins are drawn for; over a socket with the other, the model is turned 180 degrees
   * about its axis (`isSwitchModelTurned`). null: the model is never turned. */
  pinsForLed: LedSide | null;
}

/** A standard's figures, from its folder's `key` block. */
function specOf(part: KeySwitchOption): SwitchGeometrySpec {
  const k = part.key;
  return {
    family: part.id,
    cutoutWidthXMm: k.cutoutMm.x,
    cutoutLengthYMm: k.cutoutMm.y,
    plateThicknessNominalMm: k.plateThicknessNominalMm,
    plateToPcbGapMm: k.datums.plateToPcbGapMm,
    housingBottomOffsetBelowPlateMm: k.housingBottomBelowPlateMm,
    glbModelOriginOffsetZMm: k.datums.pcbLiftMm,
    centerPinDepthBelowPcbMm: k.pinsBelowPcbMm.centre,
    solderPinDepthBelowPcbMm: k.pinsBelowPcbMm.solder,
    totalTravelMm: k.travel.totalMm,
    upperHousingHeightAbovePlateMm: k.datums.upperHousingAbovePlateMm,
    stemHeightAtRestAbovePlateMm: k.datums.stemAtRestAbovePlateMm,
    flangeWidthXMm: k.flangeMm.x,
    flangeLengthYMm: k.flangeMm.y,
    ...(k.socketCollarMm ? { socketCollarOuterWidthMm: k.socketCollarMm.x, socketCollarOuterLengthMm: k.socketCollarMm.y } : {}),
    handwireSocketTopDatumMm: k.datums.handwireSocketTopMm,
    pcbSocketTopDatumMm: k.datums.pcbSocketTopMm,
    pinsForLed: k.pinsForLed,
  };
}

/**
 * A switch type's spec, laid out from its standard's folder (`keySwitchPartOf`) on each call. Throws, naming it, for a
 * standard no switch folder declares.
 */
export function switchGeometrySpecOf(switchType: SwitchType): SwitchGeometrySpec {
  return specOf(keySwitchPartOf(switchType));
}

/** A switch's body under the plate as its folder has it, mm. */
interface SwitchBodyUnderPlate {
  /** The body's width and length (`key.bodyMm`: the measured body, calipers, where there is one, else the cutout). */
  widthXMm: number;
  lengthYMm: number;
  /** The switch's base under the plate's top (`key.housingBottomBelowPlateMm`). */
  baseBelowPlateTopMm: number;
}

/**
 * The switch's body under the plate, from ITS FOLDER (not the model, not the spec sheet: the folder where every figure
 * was measured): the `key` block of the standard's part (`KEY_PARTS`). Never `cutoutWidthXMm` above
 * (`npm run sockets:measure` writes that off the socket model's opening). Throws, named, when no folder declares the
 * standard.
 */
function switchBodyUnderPlate(switchType: SwitchType): SwitchBodyUnderPlate {
  const { key } = keySwitchPartOf(switchType);
  return { widthXMm: key.bodyMm.x, lengthYMm: key.bodyMm.y, baseBelowPlateTopMm: key.housingBottomBelowPlateMm };
}

/** How far past the switch's base the keep-out under the switch reaches, mm: one pin box for every switch, the pins
 * inside it (MX 3.3, Choc V1, V2 and KS-33 3.0, every tip 1.7 or more inside). */
const SWITCH_KEEP_OUT_BELOW_BASE_MM = 5;

/** The keep-out under a switch, centred on its axis, mm. */
export interface SwitchKeepOutUnderPlate {
  /** The switch's body in plan (`switchBodyUnderPlate`). */
  widthXMm: number;
  lengthYMm: number;
  /** How far under the plate's top it ends: the switch's base plus `SWITCH_KEEP_OUT_BELOW_BASE_MM`. */
  bottomBelowPlateTopMm: number;
}

/**
 * THE KEEP-OUT UNDER A SWITCH, the one rule: the switch's measured body in plan (`switchBodyUnderPlate`, the catalog),
 * down to `SWITCH_KEEP_OUT_BELOW_BASE_MM` past its base (MX 14.0 x 14.0 to 10.0, Choc V1 13.8 x 13.8 to 7.2). Both
 * readers take it from here: the case engines' tier (`socketKeepOutBox`, `shell/shellKeepOut`) and the pose's body
 * under each key (`resolveKeepOutSpec`, `boardWellPose.bodies.ts`).
 */
export function switchKeepOutUnderPlate(switchType: SwitchType): SwitchKeepOutUnderPlate {
  const body = switchBodyUnderPlate(switchType);
  return {
    widthXMm: body.widthXMm,
    lengthYMm: body.lengthYMm,
    bottomBelowPlateTopMm: body.baseBelowPlateTopMm + SWITCH_KEEP_OUT_BELOW_BASE_MM,
  };
}

/** The LED side of a key's socket: the board's LED orientation when set, else the side
 * rule (a right half north, a left half south). The one rule: the socket's file (`resolveSocketModelPath`, every
 * variant with an LED side) and the switch model's turn (`isSwitchModelTurned`) both read it.
 * On a PCB board rendered as the PCB, `footprintPinsLed` (the switch's recorded
 * `pinsLed`, the side its footprint drills the pins on) is the answer, over both; the rule above is the hand-wired
 * boards' only. */
export function resolveEffectiveLedOrientation(
  side: 'left' | 'right' | string = 'left',
  ledOrientation: 'auto_hand' | 'north' | 'south' = 'auto_hand',
  footprintPinsLed?: LedSide,
): LedSide {
  if (footprintPinsLed !== undefined) return footprintPinsLed;
  if (ledOrientation === 'north' || ledOrientation === 'south') return ledOrientation;
  const s = (side || 'left').toLowerCase().trim();
  return s === 'right' || s === 'r' || s === 'rh' ? 'north' : 'south';
}

/** Whether a switch's model is drawn turned 180 degrees about its axis over a socket whose LED is on `socketLed`: its
 * pins are drawn for the other side. The model (`keyModels.switchLoader.tsx`) turns by this. */
export function isSwitchModelTurned(switchType: SwitchType, socketLed: LedSide | undefined): boolean {
  const { pinsForLed } = switchGeometrySpecOf(switchType);
  return pinsForLed !== null && socketLed !== undefined && socketLed !== pinsForLed;
}

/**
 * The keycap's skirt bottom above the key's node, mm: the PCB lift (on a PCB board) plus the stem's top at rest, less
 * the cap's insertion, the stem's reach above the upper housing. The cap seats on the housing's top (the folder's
 * `upperHousingAbovePlateMm`), not on the floor of its own stem socket: on MX the XDA cap's socket floor stands about
 * 0.4 mm clear of the stem's tip. The stem's keycap datum (the folder's `keycapDatumAbovePlateMm`) is not the seat.
 *
 * `skirtZ = pcbLiftMm + stemHeightAtRestAbovePlateMm - (stemHeightAtRestAbovePlateMm - upperHousingHeightAbovePlateMm)`
 *
 * One function for everything that places or clears a cap, so they cannot drift apart: the cap drawn
 * (`keyModels.switchAndKeycap.tsx`), the well pose's body under each key (`resolveKeepOutSpec`,
 * `boardWellPose.bodies.ts`), the cap-strike check (`shellChecks.capStrike.ts`) and the stem offset of the validation
 * figures (`validation/types.ts`).
 */
export function resolveKeycapSkirtDatumZ(
  switchType: SwitchType,
  useStandardPcb: boolean
): number {
  const spec = switchGeometrySpecOf(switchType);
  const pcbLiftMm = useStandardPcb ? spec.glbModelOriginOffsetZMm : 0;
  const stemTopAbovePlateMm = spec.stemHeightAtRestAbovePlateMm;
  const capInsertionDepthMm = stemTopAbovePlateMm - spec.upperHousingHeightAbovePlateMm;
  return pcbLiftMm + stemTopAbovePlateMm - capInsertionDepthMm;
}

/**
 * A socket model's height, mm, from its top collar to its bottom face, at this switch type: the catalog socket's
 * `modelHeightMm` (`resolveSocketModelHeightMm`, `socketVariants.ts`). With no socket given (undefined or null: a PCB
 * board's switch, a board with none) it is this switch's own plate-to-PCB gap. Throws, named, for a socket id the
 * catalog does not declare or a socket with no figure for this switch type.
 */
export function socketModelHeightMmOf(
  socketVariant: string | null | undefined,
  switchType: SwitchType
): number {
  if (socketVariant == null) return switchGeometrySpecOf(switchType).plateToPcbGapMm;
  return resolveSocketModelHeightMm(socketVariant, switchType);
}

/**
 * A socket's PLATE HEIGHT, mm: its own scanned band height (`resolveSocketBandHeightMm`, `socketVariants.ts`), at this
 * switch type, the thickness of the plate built round the socket's whole body; what a deeper body has below it hangs
 * under the plate. With no socket given (undefined or null) it is this switch's own plate-to-PCB gap. Throws, named,
 * for a socket id the catalog does not declare or a socket with no band row.
 */
export function socketPlateHeightMmOf(
  socketVariant: string | null | undefined,
  switchType: SwitchType
): number {
  if (socketVariant == null) return switchGeometrySpecOf(switchType).plateToPcbGapMm;
  const resolved = resolveSocketBandHeightMm(socketVariant, switchType);
  if (typeof resolved !== 'number') {
    throw new Error(`socket '${socketVariant}' has no plate height for switch type '${switchType}' (its band row, socketVariants.ts)`);
  }
  return resolved;
}

/**
 * The plate's socket-zone thickness for the board's current socket variant and switch standard: the socket's
 * plate height (`socketPlateHeightMmOf`: its own band height), not the socket body's own depth (a socket deeper than
 * its plate hangs below it). The plate tab's read-only row shows it (`SwitchPlateSubtab.tsx`).
 */
export function resolveSocketPlateThicknessMm(state: {
  socketVariant: SocketVariant;
  switchType: SwitchType;
}): number {
  return socketPlateHeightMmOf(state.socketVariant, state.switchType);
}
