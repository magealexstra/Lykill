/**
 * flatEdits.caseStack.ts -- what a flat case's height and perimeter must hold for its screws: the wall's height
 * floor (`wallHeightMinFor`) and the flat half's Cavity Depth floor and top per stack (a PCB board's column
 * stack, a handwired board's bosses), the PCB Margin's floor that keeps every boss clear of the PCB when the
 * outline grows (`ScrewPerimeterMode`), the faceplate-mounted PCB's fit rule, and the floor's drop for encoders.
 * The store clamps to these, the sliders show them as their minimums, and a new board opens at them.
 *
 * Every height is measured from the baseplate's top. A baseplate boss stands on its screw's column there
 * (`baseplateBossSeatMm`), so the column raises every floor the boss sets.
 *
 * What the case keeps from a key is the switch's box and nothing else (`shell/shellKeepOut`, the tiers both engines
 * and the boss placement read): its bottom may stand on the baseplate's top, on a PCB board as on a handwired one
 * (with a PCB the box reaches through it, its pins and hot-swap sockets inside). Under a PCB the space holds the
 * deepest of the switch box's reach under it, the fasteners' stack and every part mounted on the PCB's underside by
 * its own box (`partsUnderPcbOf`). The floor holds that and what the bosses and columns need to fit between the
 * baseplate and the plate, nothing more: a boss is not held under the keep-out everywhere. A boss, its web or its
 * 45 that meets a keep-out box raises the wall for that boss when the half is built (`enclosure/wallBossGenerator/`
 * `baseplateBossWebs`).
 *
 * Pure functions of the store's own fields and the parts under a PCB the callers read off the board.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  resolveInsertHardware,
  type InsertBoreTolerances,
  type ScrewHardwareSpec,
  type ScrewHeadStyle,
  type StandoffScrewSize,
} from '@/data/hardwareCatalog';
import { socketModelHeightMmOf, socketPlateHeightMmOf, switchGeometrySpecOf } from '@/data/switchGeometry';
import { headRecessProfile } from '../../shell/shellHeadRecess';
import { cavityClearanceEnvelope, insertHoleProfile } from '../../shell/shellCavity';
import { socketKeepOutBox } from '../../shell/shellKeepOut';
import { flatDraftDropMm, screwHeadDiameterMm } from '../../enclosure/baseplateGenerator';
import { socketReachUnderSlabMm } from '../flatPlate/flatPlate.types';
import { faceplateHeadPadFor, type FaceplateHeadPadSizing } from '../flatPlate/flatPlate.headPad';
import { DEFAULT_PCB_THICKNESS_MM } from '../../enclosure/pcbBoundaryExtractor';
import type { FastenerMode, PcbMountDestination, ScrewPerimeterMode, SwitchType } from '@/types/keyboardTypes';
import { bossWidestDiscMm } from './flatEdits.pcbClearance';
import { baseplateHoleInsetMm, baseplateScrewCounts, wallThicknessMinFor, type WallBossSizing } from './flatEdits.fasteners';
import { hiddenScrewPcbMarginFaceMm } from './flatEdits.hiddenScrews';
import { BOSS_BOX_MM } from '../../shell/shellScrews/shellScrews.types';
import { bossSeatOverBaseplateMm } from '../../enclosure/baseplateGenerator.columns';
import { screwsOnLegs, type FeetSettings } from '../../enclosure/baseplateGenerator.legs';
import type { PartUnderPcb } from './flatEdits.partsUnderPcb';
import { jointColumnFor, FASTENER_PLASTIC_MM } from '../../../../data/baseplateStack';

/** What sizes the insert columns and the baseplate boss's seat: each joint's screw, the faceplate's for its bosses and
 * the plate's PCB columns, the baseplate's for its bosses and the PCB columns on it, each insert cut as the bosses cut
 * it (`specOf`: the catalog's pocket and melt well, the M3 pocket at the Export tab's M3 Insert Length); the baseplate
 * screw's head style, the baseplate its column is read from, and the feet's legs, which switch the column off; and the
 * switch and socket whose keep-out box the height keeps clear of. Field names are the store's. */
export interface InsertColumnSizing extends Pick<FaceplateHeadPadSizing, 'faceplateScrewHeadStyle' | 'useStandardPcb' | 'rimThicknessMm' | 'hiddenFaceplateScrews'>,
  Pick<FeetSettings, 'hasRubberFeet' | 'legsEnabled'> {
  faceplateScrewSize: StandoffScrewSize;
  baseplateScrewSize: StandoffScrewSize;
  /** The Export tab's insert bores and M3 length (the store's; unset: the catalog's). */
  insertBoreToleranceMm?: InsertBoreTolerances;
  baseplateScrewHeadStyle: ScrewHeadStyle;
  baseplateThicknessMm: number;
  switchType: SwitchType;
  socketVariant: string;
  /** The baseplate boss's drafted column and its cap are read from this and the catalog's boss for the screw. */
  draftAngle: number;
  /** Where the PCB is screwed: hung from the faceplate where the switch's stack holds the insert
   * (`pcbMountedToFaceplate`), else on the baseplate's columns. */
  pcbMountDestination: PcbMountDestination;
  /** The baseplate joint's fastener: with `pcbMountDestination` it says whether the baseplate's screw counts in the
   * wall and PCB Margin floors (`baseplateScrewCounts`). */
  baseplateFastenerMode: FastenerMode;
}

/** A joint's screw with its insert as the bosses cut it (`resolveInsertHardware`: the bore at the Export tab's
 * tolerance, the M3 pocket at its M3 Insert Length): the spec every floor here reads, as the side builder does. */
function specOf(sizing: Pick<InsertColumnSizing, 'insertBoreToleranceMm'>, screwSize: StandoffScrewSize): ScrewHardwareSpec {
  return resolveInsertHardware(screwSize, sizing.insertBoreToleranceMm);
}

/** Whether the faceplate-mounted PCB fits a switch, and `reason`, for the control, where it does not fit: the switch's
 * plate top face to the PCB's top (`housingBottomOffsetBelowPlateMm`) against the insert's pocket and
 * `FASTENER_PLASTIC_MM` over its end. */
export interface FaceplatePcbMountFit {
  fits: boolean;
  reason: string | null;
}

/**
 * The faceplate-mounted PCB's fit rule. The column stands on the PCB's top face,
 * so the insert's whole hole is in the switch's own stack, plate top face to PCB top: the pocket (`pilotDepth`) and
 * `FASTENER_PLASTIC_MM` of plate over the pocket's end (the melt chamber inside that cap), the faceplate's insert as
 * cut (`specOf`). M2, 3.0 + 1.2 = 4.2: MX 5.00 fits; Choc v2 2.50 and Choc v1 2.20 do not. M3 fits MX at its 3 mm
 * insert alone (4.2; 5.2 at 4 mm). The control and the build both read it; where it does not fit the control is
 * disabled with the reason and the build is the baseplate mount.
 */
export function faceplateMountFit(sizing: Pick<InsertColumnSizing, 'switchType' | 'faceplateScrewSize' | 'insertBoreToleranceMm'>): FaceplatePcbMountFit {
  const spec = specOf(sizing, sizing.faceplateScrewSize);
  const stackMm = switchGeometrySpecOf(sizing.switchType).housingBottomOffsetBelowPlateMm;
  const needMm = spec.pilotDepth + FASTENER_PLASTIC_MM;
  const fits = stackMm >= needMm - 1e-6;
  return {
    fits,
    reason: fits
      ? null
      : `This switch is ${stackMm.toFixed(1)} mm from the plate's top to the PCB's top; the ${spec.screwSize} insert needs `
        + `${needMm.toFixed(1)} mm (its ${spec.pilotDepth.toFixed(1)} mm pocket and ${FASTENER_PLASTIC_MM.toFixed(1)} mm of plate over it).`,
  };
}

/** Whether the PCB hangs from the faceplate: the option (`pcbMountDestination`) on a switch the faceplate's screw
 * fits (`faceplateMountFit`); else it stands on the baseplate's columns. */
export function pcbMountedToFaceplate(
  sizing: Pick<InsertColumnSizing, 'pcbMountDestination' | 'switchType' | 'faceplateScrewSize' | 'insertBoreToleranceMm'>,
): boolean {
  return sizing.pcbMountDestination === 'faceplate' && faceplateMountFit(sizing).fits;
}

const ceilTenth = (mm: number): number => Math.ceil(mm * 10 - 1e-9) / 10;

/**
 * A baseplate boss's column top radius (mm): its base radius widened by the draft over the column's length
 * (`insertColumnLengthMm`). The 45-degree cap over the column's top starts at this radius and is this high
 * (`buildWallBossGeometry`'s apex: `hCol + rBoss + hCol * tanDraft`).
 */
function bossColumnTopRadiusMm(sizing: InsertColumnSizing): number {
  const spec = specOf(sizing, sizing.baseplateScrewSize);
  const radius = spec.bossOuterDiameter / 2;
  const tanDraft = Math.tan((sizing.draftAngle * Math.PI) / 180);
  return radius + insertColumnLengthMm(spec) * tanDraft;
}

/**
 * How far the switch's keep-out hangs under the plate's slab (mm), with a PCB as without: its deepest tier's bottom
 * under the socket's top face (`socketKeepOutBox`: the switch's body 5 mm past its base, or the board's socket's
 * hanging body where that is deeper) less the slab's depth (the socket's own plate height). MX `mx` 5.30
 * (10.00 - 4.70), Choc V2 `direct_solder` 5.30 (7.50 - 2.20).
 */
function keepOutReachUnderSlabMm(sizing: Pick<InsertColumnSizing, 'switchType' | 'socketVariant'>): number {
  const { switchType, socketVariant } = sizing;
  return socketKeepOutBox(switchType, socketVariant).bottomMm - socketPlateHeightMmOf(socketVariant, switchType);
}

/**
 * The PCB under the wall top (mm): its top face is the switch's base (`housingBottomOffsetBelowPlateMm` under the
 * plate's top), so the slab's underside stands over it by what the base is deeper than the plate, and the board's
 * thickness is under that. MX `mx` 1.90 (5.00 - 4.70 + 1.60).
 */
function pcbStackUnderSlabMm(sizing: Pick<InsertColumnSizing, 'switchType' | 'socketVariant'>): number {
  const { switchType, socketVariant } = sizing;
  return switchGeometrySpecOf(switchType).housingBottomOffsetBelowPlateMm - socketPlateHeightMmOf(socketVariant, switchType)
    + DEFAULT_PCB_THICKNESS_MM;
}

/**
 * An insert column's length, opening face to its closed end (mm): the insert's hole and the end clearance
 * beyond it (`shell/shellCavity`'s `cavityClearanceEnvelope`), for the insert as cut (`specOf`). Both kinds of flat
 * wall boss (`computeWallBossColumnHeight`) and the PCB standoff column are this long, each for its joint's screw.
 * Heat-set: M2 5.0; M3 6.0 at its card's 4 mm insert, 5.0 and 7.0 at 3 and 5.
 */
function insertColumnLengthMm(spec: ScrewHardwareSpec): number {
  return cavityClearanceEnvelope(insertHoleProfile(spec)).floorDepthMm;
}

/**
 * A baseplate boss's seat over the baseplate's top (mm): its screw's column on the slab (`jointColumnFor`, from the
 * head's recess; none on legs) and the boss's box on its attachment face over it (`bossSeatOverBaseplateMm`).
 * Counterbored on the 4 mm slab: M2 1.0, M3 1.4 (on 3 mm, 1.4 and 2.4).
 */
function baseplateBossSeatMm(sizing: InsertColumnSizing): number {
  const recess = headRecessProfile(specOf(sizing, sizing.baseplateScrewSize), sizing.baseplateScrewHeadStyle);
  return bossSeatOverBaseplateMm(jointColumnFor({ kind: 'screw', recess }, sizing.baseplateThicknessMm, screwsOnLegs(sizing)));
}

/**
 * What must stand under a PCB, the baseplate's top to the PCB's underside (mm). With the baseplate mount, the
 * baseplate boss on its seat with its 45-degree cap and the boss's box over the cap (`BOSS_BOX_MM.side`), the standoff
 * column (a whole insert column) beside it. With the PCB mounted to the faceplate (`pcbMountedToFaceplate`) the screws
 * come up from under the PCB into the plate's inserts, so only their heads (`socketHeadHeightMm`, the faceplate's
 * screw) stand under it: M2 2.0; the PCB's own underside is the switch box's (`wallHeightMinFor`). The baseplate
 * mount's stack is the baseplate's screw.
 */
function pcbStackUnderPcbMm(sizing: InsertColumnSizing): number {
  if (pcbMountedToFaceplate(sizing)) {
    return specOf(sizing, sizing.faceplateScrewSize).socketHeadHeightMm;
  }
  return baseplateBossSeatMm(sizing) + insertColumnLengthMm(specOf(sizing, sizing.baseplateScrewSize)) + bossColumnTopRadiusMm(sizing) + BOSS_BOX_MM.side;
}

/**
 * The wall's height floor: the least height from the baseplate's top to the faceplate's underside (the wall top),
 * rounded up to 0.1 mm, at which
 *   - the switch's box stands on the baseplate's top and no lower (`keepOutReachUnderSlabMm` under the wall top), with
 *     a PCB as without: the box reaches through the PCB;
 *   - the bosses and their boxes fit between the baseplate and the plate (`BOSS_BOX_MM`): a faceplate boss opens the
 *     box's attachment face under the plate (under the plate's head pad where the plate grows one,
 *     `flatPlate.headPad.ts`) and its column ends the box's side over the baseplate (its underside ramps to the wall
 *     or is clipped flat at that plane); a baseplate boss, seated on its column (`baseplateBossSeatMm`), stands whole
 *     under the ceiling its cap is clipped at, the box's side under the plate;
 *   - with a PCB on the baseplate, the baseplate boss, its 45-degree cap and its box stand wholly under the PCB's
 *     bottom (the case is taller rather than wider, so the boss never needs room beside the PCB's edge and the PCB
 *     Margin floor, `pcbMarginMinFor`, is the faceplate boss's); the cap is as high as the column's top radius, and
 *     its clip under the plate is above the PCB's bottom, so it never lowers the cap's top under it; the standoff
 *     column stands under the PCB too. With the PCB on the faceplate only the screws' heads stand under it
 *     (`pcbStackUnderPcbMm`).
 * Heat-set, counterbored on the 4 mm slab, MX `mx`: handwired M2 7.0, M3 8.4 (the baseplate boss under its ceiling;
 * 7.4 and 9.4 at the 3 and 5 mm M3 inserts); on the faceplate M2 7.0. Choc `direct_solder` handwired M2 8.2, its box's
 * reach. The floor rule's own guard (`resolveCaseFloorDatumZ`) reads it.
 * The baseplate's screw enters only while `baseplateScrewCounts` (the callers pass `baseplateFastenerMode`, the store's
 * `fastenerMode`, and `pcbMountDestination`); magnets with the PCB on the faceplate read the faceplate's screw alone.
 */
export function wallHeightMinFor(requested: InsertColumnSizing & { hasPcb: boolean }): number {
  // The baseplate's screw counts only while something is screwed with
  // it (`baseplateScrewCounts`, as in `wallThicknessMinFor` and `pcbMarginMinFor`); magnets on the baseplate with the
  // PCB on the faceplate: the faceplate's screw alone sizes the stack. `underPcbClearanceMinFor` reads this.
  const sizing = baseplateScrewCounts(requested)
    ? requested
    : { ...requested, baseplateScrewSize: requested.faceplateScrewSize };
  // Each boss's column is its own joint's screw.
  return ceilTenth(Math.max(
    keepOutReachUnderSlabMm(sizing),
    BOSS_BOX_MM.screwFace + insertColumnLengthMm(specOf(sizing, sizing.faceplateScrewSize)) + BOSS_BOX_MM.side + (faceplateHeadPadFor(sizing)?.dropMm ?? 0),
    baseplateBossSeatMm(sizing) + insertColumnLengthMm(specOf(sizing, sizing.baseplateScrewSize)) + BOSS_BOX_MM.side,
    // With a PCB the baseplate boss and its cap stand wholly under the PCB's bottom (a boss beside the PCB's edge
    // would raise the PCB Margin floor). The cap rises a top radius over the column; its clip, the box's side under
    // the wall top, is over the PCB's bottom, so the whole cap counts.
    // The standoff column stands under the PCB with it. With the PCB mounted to the faceplate nothing stands under
    // it but the screws' heads (`socketHeadHeightMm`); the baseplate bosses keep their own terms above, and their caps
    // may stand in the PCB's heights.
    sizing.hasPcb ? pcbStackUnderPcbMm(sizing) + pcbStackUnderSlabMm(sizing) : 0,
  ));
}

/**
 * How far a flat half's floor drops for its keys on their own sockets (mm; the board grows in height to accommodate
 * them): the baseplate's top is never above such a key's keep-out box's bottom (an encoder's, `encoderKeepOutBox`; a
 * switch's, `switchKeyKeepOutBox`), each given here as that Z. 0 on a half with no such key, or where the floor the
 * switches, the bosses and (with a PCB) the PCB already set is deep enough: the deeper requirement wins.
 * Both Zs in the half frame. The side builder builds on the floor this much lower, and the half publishes it with its
 * bosses' raise (`geometryStore.wallRaiseMm{Side}`), so everything that reads the floor rule and adds the raise follows it.
 */
export function encoderFloorDropMm(baseplateTopZ: number, keepOutFloorZs: readonly number[]): number {
  if (keepOutFloorZs.length === 0) return 0;
  return Math.max(0, baseplateTopZ - Math.min(...keepOutFloorZs));
}

/** The flat half's Cavity Depth slider's usual top (mm), and the least range it keeps above a floor that
 * reaches it: the PCB stack's floor, with its boss caps under the PCB, is near 10 mm on M2 and over it on M3. */
const UNDER_PCB_CLEARANCE_MAX_MM = 10.0;
const UNDER_PCB_CLEARANCE_RANGE_MIN_MM = 20.0;

/** The clearance slider's top for a floor: 10 mm, or `UNDER_PCB_CLEARANCE_RANGE_MIN_MM` over the floor where the
 * floor is within that of 10, so the slider always has room above the floor. The store's setter clamps to it. */
export const underPcbClearanceMaxFor = (floorMm: number): number =>
  Math.max(UNDER_PCB_CLEARANCE_MAX_MM, floorMm + UNDER_PCB_CLEARANCE_RANGE_MIN_MM);

/**
 * The height control's floor (the store's `underPcbClearanceMm`, the flat half's Cavity Depth slider: a floor per
 * stack, any height above it, a new board opening at it), rounded up to 0.1 mm:
 *   - with a PCB, the deepest thing below it: the switch box's reach under it, the fasteners' stack (on the
 *     baseplate a whole insert column, `insertColumnLengthMm`, never a shortened bore, and the baseplate bosses on
 *     their columns with their caps, wholly under the PCB; on the faceplate the screws' heads, the baseplate bosses
 *     under their own ceiling), and every part on the PCB's underside by its box (`partsUnderPcbOf`, given as
 *     `partsUnderPcb`). Heat-set, counterbored on the 4 mm slab, MX `mx`, nothing under the PCB: on the baseplate M2
 *     10.5; on the faceplate M2 5.1 (the baseplate boss under its ceiling);
 *   - handwired, the space under the socket bodies (`resolveCaseFloorDatumZ`): the wall's floor
 *     (`wallHeightMinFor`) less the bodies' reach. MX `mx`: M2 6.7, M3 8.1 (7.1 and 9.1 at the 3 and 5 mm M3 inserts).
 */
export function underPcbClearanceMinFor(sizing: InsertColumnSizing & { hasPcb: boolean; partsUnderPcb?: readonly PartUnderPcb[] }): number {
  const { switchType, socketVariant } = sizing;
  const handwiredReachMm = socketReachUnderSlabMm(socketModelHeightMmOf(socketVariant, switchType), socketPlateHeightMmOf(socketVariant, switchType));
  if (!sizing.hasPcb) return ceilTenth(wallHeightMinFor(sizing) - handwiredReachMm);
  const partsMm = (sizing.partsUnderPcb ?? []).flatMap((part) => (part.reachMm === null ? [] : [part.reachMm]));
  return ceilTenth(Math.max(wallHeightMinFor(sizing) - pcbStackUnderSlabMm(sizing), ...partsMm));
}

/** What sets the PCB Margin's floor: the mode, the boss (screw, insert, the boss override), the wall, the
 * baseplate and its screws' head style, and the height. Field names are the store's. */
export interface PcbMarginSizing extends InsertColumnSizing, WallBossSizing {
  screwPerimeterMode: ScrewPerimeterMode;
  wallThicknessMm: number;
  underPcbClearanceMm: number;
  /** The faceplate's screws hidden (the store's field). */
  hiddenFaceplateScrews: boolean;
}

/** The PCB Margin slider's own lower bound (mm). */
const PCB_MARGIN_MIN_MM = 0.5;

/** The PCB Margin's upper bound (mm), the slider's and the setter's: M3 hidden faceplate screws need 10.3. */
export const PCB_MARGIN_MAX_MM = 20;

/** The PCB edge's tolerance (mm): the least PCB Margin a board opens with. */
const PCB_EDGE_TOLERANCE_MM = 4.0;

/** The PCB Margin's default (mm): its floor (`pcbMarginMinFor`), never under the PCB edge's tolerance. A new board
 * opens at it and the slider marks it. */
export const pcbMarginDefaultFor = (sizing: PcbMarginSizing): number => Math.max(PCB_EDGE_TOLERANCE_MM, pcbMarginMinFor(sizing));

/**
 * The PCB Margin's floor (mm). In `'grow'` mode the least margin, rounded up
 * to 0.1 mm, at which every flat wall boss keeps its box's side (`BOSS_BOX_MM.side`) from the PCB's outline, so no
 * screw steps the wall; in `'bump'` mode the slider's own `PCB_MARGIN_MIN_MM`.
 *
 * The derived outline holds the PCB's outline grown by the margin and the wall (`flat/flatOutline`), so a
 * point `d` in from the wall's top outer ring stands at least `margin + wall - d` from the PCB (farther
 * where the sockets set the outline). At the heights of the PCB's slab, each boss reaches with the widest disc its
 * silhouette holds there (`flatEdits.pcbClearance.ts` `bossWidestDiscMm`, the parts the reach measures):
 *   - a faceplate boss (`computeWallBossPerimeterInsetMm` in from the top loop): its column, widened by the draft
 *     down to the slab's underside, the PCB under the wall top (`pcbStackUnderSlabMm`);
 *   - a baseplate boss (`baseplateHoleInsetMm` in from the bottom loop): its column where that stands over the PCB's
 *     underside, its 45-degree cap over the column's top (radius falling from the top's, 1 mm per mm, clipped under
 *     the plate), and the web's width, wherever it stands in the slab's heights. With
 *     the column's top just under the PCB's underside (the clearance floor) it is the cap that reaches, at nearly the
 *     column's top radius. The bottom loop is the top loop carried out by the draft over the wall's drop, the
 *     wall top to the ridge chamfer's top where the loft ends (`flatDraftDropMm`, `buildSideEnclosure`'s
 *     `draftExpansionMm`), so the boss stands that far less in from the top loop; the ridge's vertical foot below
 *     it does not move the two loops.
 * The web toward the wall is read as its disc on the axis: on a straight wall it stands on the wall's side of the boss;
 * the reach (`bossPcbReachMm`) reads its band along the line and can only be nearer.
 * At the clearance floor with the PCB on the baseplate the floor is the faceplate boss's term. At that floor the baseplate boss's cap stands wholly under the PCB (`wallHeightMinFor`), so
 * `baseDisc` is -Infinity and `base` drops out; on a taller clearance nothing of the boss stands in the slab's heights
 * but the web. With the PCB on the faceplate the floor is the screws' heads, lower:
 * the baseplate boss and its cap stand in the PCB's heights and `base` sets the floor.
 */
export function pcbMarginMinFor(sizing: PcbMarginSizing): number {
  if (sizing.screwPerimeterMode === 'bump') return PCB_MARGIN_MIN_MM;
  // The face term from the faceplate's screw, the base term from the baseplate's, which counts only
  // while something is screwed with it (`baseplateScrewCounts`); else the faceplate's screw sets the base term too.
  const baseplateCounts = baseplateScrewCounts(sizing);
  const baseSizing: PcbMarginSizing = baseplateCounts ? sizing : { ...sizing, baseplateScrewSize: sizing.faceplateScrewSize };
  const faceSpec = specOf(sizing, sizing.faceplateScrewSize);
  const spec = specOf(baseSizing, baseSizing.baseplateScrewSize);
  const faceRadius = faceSpec.bossOuterDiameter / 2;
  const radius = spec.bossOuterDiameter / 2;
  const faceInset = faceSpec.countersunkDiameter / 2 + faceSpec.exteriorClearanceMm;
  const inset = spec.countersunkDiameter / 2 + spec.exteriorClearanceMm;
  const wall = Math.max(wallThicknessMinFor(sizing), sizing.wallThicknessMm);
  const tanDraft = Math.tan((sizing.draftAngle * Math.PI) / 180);
  const faceColumn = insertColumnLengthMm(faceSpec);
  const column = insertColumnLengthMm(spec);
  const clearance = sizing.underPcbClearanceMm;
  // The stack over the baseplate's top: the PCB from `clearance` to `clearance + DEFAULT_PCB_THICKNESS_MM`, the
  // wall top `pcbStackUnderSlabMm` over its underside; the silhouette of each boss over the PCB's heights is the
  // one the reach measures (`bossWidestDiscMm`).
  const wallTopZ = clearance + pcbStackUnderSlabMm(sizing);
  const pcbBand = { lo: clearance, hi: clearance + DEFAULT_PCB_THICKNESS_MM };
  // Where the plate grows a head pad that reaches down into the PCB's heights, the pad's disc reaches too.
  const headPad = faceplateHeadPadFor({ ...sizing, useStandardPcb: true });
  const faceDisc = Math.max(
    bossWidestDiscMm({ openZ: wallTopZ - BOSS_BOX_MM.screwFace, dir: -1, heightMm: faceColumn, radiusMm: faceRadius, tanDraft }, pcbBand.lo, pcbBand.hi),
    headPad && wallTopZ - headPad.dropMm < pcbBand.hi ? headPad.radiusMm : -Infinity,
  );
  // Hidden faceplate screws stand their plan disc (stadium and plate column) further in, off the wall by their run
  // (`flatEdits.hiddenScrews.ts`); M2 8.4.
  const face = sizing.hiddenFaceplateScrews
    ? hiddenScrewPcbMarginFaceMm(faceSpec, BOSS_BOX_MM.side)
    : faceInset + faceDisc - wall + BOSS_BOX_MM.side;
  const baseDisc = bossWidestDiscMm({
    openZ: baseplateBossSeatMm(baseSizing), dir: 1, heightMm: column, radiusMm: radius, tanDraft,
    flare: { capCeilingZ: wallTopZ - BOSS_BOX_MM.side },
  }, pcbBand.lo, pcbBand.hi);
  let base = -Infinity;
  if (baseDisc > -Infinity) {
    // The draft's drop between the two loops: the wall top to the ridge chamfer's top, where the loft ends.
    const drop = flatDraftDropMm(wallTopZ);
    const baseInset = baseplateHoleInsetMm({
      bossInsetMm: inset,
      wallThicknessMm: wall,
      bossDiameterMm: 2 * radius,
      headDiameterMm: screwHeadDiameterMm(spec, sizing.baseplateScrewHeadStyle),
    });
    base = baseInset - drop * tanDraft + baseDisc - wall + BOSS_BOX_MM.side;
  }
  return Math.max(PCB_MARGIN_MIN_MM, ceilTenth(Math.max(face, base)));
}
