/**
 * flatEdits.hiddenScrews.ts -- the hidden-screw faceplate's rule (flat engine only): the
 * numbers every part of it reads (the case's stadiums, the plate's insert columns, the screw solve, the PCB
 * Margin's floor, the wall-bottom dots' refusal).
 *
 * With the option on, the faceplate's top stays clean. The heat-set insert sits in the plate's underside and the
 * screw comes up from below, through a stadium standing proud of the wall's inner face, its head on the stadium's
 * underside. Service order: the baseplate off, then the stadium screws.
 *   - The insert's hole (`insertHoleProfile`, the catalog's pilot and melt chamber) opens on a flat at `flatZ`
 *     (`hiddenScrewFlatZ`): the wall's top (the plate's underside where it rests on the wall) when the plate is thick
 *     enough there for the pocket and `FASTENER_PLASTIC_MM` over the pocket's end (the melt chamber inside that cap);
 *     else lower, where that cap holds, the plate hanging a column down to it (`flatPlate.insertColumns.ts`). Either
 *     way the column's flat bottom is the flat; where the rim is thick enough the column stands wholly inside the plate (the insert is in the rim).
 *   - The stadium (`enclosure/wallBossGenerator/wallBossGenerator.stadium.ts`) stands under that flat by the boss's
 *     box on its attachment face (`hiddenStadiumTopZ`: the air gap the screw pulls the plate across),
 *     `HIDDEN_STADIUM_THICKNESS_MM` thick, `HIDDEN_STADIUM_MATERIAL_MM` of material round the screw's clearance hole
 *     (the catalog's panel clearance), from the hole to the middle of the wall. No head recess: the head bears on
 *     the stadium's flat underside with the whole thickness over it (the app's one 2 mm head
 *     rule). Toward the wall the underside falls at 45 degrees from the run's edge, so the
 *     stadium prints without support and nothing of it enters the run. Where the flat stands under the wall's top
 *     (a hanging column) the stadium's top is chamfered up to the wall (`hiddenStadiumChamfer`).
 *   - The run (the head and the tool going straight up from the case's open bottom): a cylinder round the screw's
 *     axis of `runRadiusMm`, the larger of the head's counterbore radius (`socketHeadDiameterMm` / 2 plus
 *     `COUNTERBORE_RADIAL_CLEARANCE_MM`, ISO 4762's counterbore row: what a head passes through) and the hex key's
 *     across-corners radius (`SOCKET_HEAD_HEX_KEY_MM`). The axis stands `axisOffWallMm` in from the wall's inner face
 *     at its top: the run's radius plus `RIDGE_OUT_MM`, so the run passes the alignment ledge's ridge at the wall's
 *     foot (the wall's draft only widens the gap going down). M2: run 2.2 (head 1.9 + 0.3; key 0.87), axis 4.2 in.
 *   - In plan the screw keeps clear of the sockets and the PCB with `planRadiusMm`: the larger of the stadium's and
 *     the plate column's radius (the catalog boss), the run lying inside both.
 *
 * Pure functions; the store's PCB Margin floor reads `hiddenScrewPcbMarginFaceMm` (no viewport kinematics here).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  COUNTERBORE_RADIAL_CLEARANCE_MM,
  SOCKET_HEAD_HEX_KEY_MM,
  type ScrewHardwareSpec,
} from '@/data/hardwareCatalog';
import { RIDGE_OUT_MM } from '../../enclosure/baseplateGenerator';
import { insertHoleProfile, type CavityProfile } from '../../shell/shellCavity';
import { BOSS_BOX_MM } from '../../shell/shellScrews/shellScrews.types';
import { FASTENER_PLASTIC_MM } from '../../../../data/baseplateStack';

/** The stadium's thickness under the flat, mm. */
const HIDDEN_STADIUM_THICKNESS_MM = 3.0;

/** The stadium's material round the screw's clearance hole, mm (about 2 mm). */
const HIDDEN_STADIUM_MATERIAL_MM = 2.0;

/** One board's hidden-screw numbers, mm, for its screw (`hiddenScrewRule`). */
export interface HiddenScrewRule {
  /** The straight run the head (`dk max` / 2) and the hex key (its across-corners radius) need from the case's open
   * bottom up to the stadium. */
  runRadiusMm: number;
  /** The axis in from the wall's inner face at its top, and in from its outer face (the solve's inset). */
  axisOffWallMm: number;
  insetMm: number;
  /** The screw's clearance hole through the stadium (the catalog's panel clearance). */
  clearanceRadiusMm: number;
  /** The stadium's round end and its thickness, all of it over the head (no head recess). */
  stadiumRadiusMm: number;
  thicknessMm: number;
  /** The plate's insert column (the catalog boss), its hole (the insert's installation hole) and the hole's pocket
   * (the insert's own length, `pilotDepth`: the cap is measured from its end). */
  columnRadiusMm: number;
  cavity: CavityProfile;
  pocketDepthMm: number;
  /** What keeps clear of the sockets and the PCB in plan: the larger of the stadium and the column. */
  planRadiusMm: number;
}

/** The hidden-screw numbers for a screw `spec` (with the user's boss overrides applied, as the bosses read it) on a
 * wall `wallThicknessMm` thick. See the file header for each rule and its source. */
export function hiddenScrewRule(spec: ScrewHardwareSpec, wallThicknessMm: number): HiddenScrewRule {
  const headRadiusMm = spec.socketHeadDiameterMm / 2;
  const toolRadiusMm = SOCKET_HEAD_HEX_KEY_MM[spec.screwSize] / (2 * Math.cos(Math.PI / 6));
  const runRadiusMm = Math.max(headRadiusMm + COUNTERBORE_RADIAL_CLEARANCE_MM, toolRadiusMm);
  const axisOffWallMm = RIDGE_OUT_MM + runRadiusMm;
  const clearanceRadiusMm = spec.plateDiameter / 2;
  const stadiumRadiusMm = clearanceRadiusMm + HIDDEN_STADIUM_MATERIAL_MM;
  const columnRadiusMm = spec.bossOuterDiameter / 2;
  return {
    runRadiusMm,
    axisOffWallMm,
    insetMm: wallThicknessMm + axisOffWallMm,
    clearanceRadiusMm,
    stadiumRadiusMm,
    thicknessMm: HIDDEN_STADIUM_THICKNESS_MM,
    columnRadiusMm,
    cavity: insertHoleProfile(spec),
    pocketDepthMm: spec.pilotDepth,
    planRadiusMm: Math.max(stadiumRadiusMm, columnRadiusMm),
  };
}

/** The flat the insert's hole opens on (z, mm): the wall's top `wallTopZ` where the plate holds the insert's pocket
 * and `FASTENER_PLASTIC_MM` over the pocket's end from its top `plateTopZ` (the melt chamber inside that cap), else
 * that much lower. M2: 4.2 under the plate's top. */
export function hiddenScrewFlatZ(plateTopZ: number, wallTopZ: number, pocketDepthMm: number): number {
  return Math.min(wallTopZ, plateTopZ - FASTENER_PLASTIC_MM - pocketDepthMm);
}

/** The stadium's top (z, mm): the boss's box on its attachment face under the flat the plate's insert column ends on. */
export const hiddenStadiumTopZ = (flatZ: number): number => flatZ - BOSS_BOX_MM.screwFace;

/** The least thickness of the stadium's chamfer wedge, mm (a 1 mm wall does not print on a 0.4 mm nozzle; the
 * print rules' 2 mm for a designed feature). */
const HIDDEN_CHAMFER_MIN_MM = 2.0;

/** The chamfer over a stadium whose top (the flat) stands under the wall's top (built in
 * `wallBossGenerator.stadium.ts`). A hanging column puts the flat `gapMm` under the wall's top; in
 * the case's top-down print that top faces the bed unsupported, so a solid wedge fills from it up to the wall's top.
 * The wedge is `baseMm` thick at the stadium's far edge (the gap itself where that is under
 * `HIDDEN_CHAMFER_MIN_MM`, never a knife edge) and rises at 45 degrees toward the wall to the wall's top; from there to
 * the wall it is the full gap. Both zero where the flat is the wall's top. */
export interface HiddenStadiumChamfer {
  gapMm: number;
  baseMm: number;
}

export function hiddenStadiumChamfer(flatZ: number, wallTopZ: number): HiddenStadiumChamfer {
  const gapMm = Math.max(0, wallTopZ - flatZ);
  return { gapMm, baseMm: Math.min(gapMm, HIDDEN_CHAMFER_MIN_MM) };
}

/** The stadium's underside under the head (z, mm): its top (`hiddenStadiumTopZ`) less its thickness; the run starts
 * here. */
export const hiddenScrewRunTopZ = (flatZ: number, rule: Pick<HiddenScrewRule, 'thicknessMm'>): number => hiddenStadiumTopZ(flatZ) - rule.thicknessMm;

/** What the wall-bottom dots and the build read a hidden screw's run against (`readHiddenRunOnWall`): the run's top,
 * its radius, and the ridge's reach at the wall's foot (0 without a ridge). */
export interface HiddenScrewRun {
  topZ: number;
  radiusMm: number;
  ridgeOutMm: number;
}

/** The PCB Margin floor's faceplate term with hidden screws, before the board-level rounding: the plan disc
 * (`planRadiusMm`) at the axis `axisOffWallMm` in from the wall's inner face, `clearanceMm` off the PCB. The
 * derived outline holds the PCB grown by the margin and the wall, so this is the margin the disc needs. */
export function hiddenScrewPcbMarginFaceMm(spec: ScrewHardwareSpec, clearanceMm: number): number {
  const rule = hiddenScrewRule(spec, 0);
  return rule.axisOffWallMm + rule.planRadiusMm + clearanceMm;
}
