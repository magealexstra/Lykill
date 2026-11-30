/**
 * useEnclosureGeometries.sideBuilder.types.ts -- what one flat half's walls, bosses and columns are built from
 * (`SideEnclosureInput`), what the build returns (`SideEnclosureResult`), and the wall's rings and screw frame the
 * pre-build read works on.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HoleRecord } from '@/types/keyboardTypes.holes';
import type { EnclosureGeometryResult, RenderedPcbDatum, CaseFastenerLocation, PcbBoundaryResult } from '../../../enclosure';
import type { LykillBoard } from '@/types/lykillBoard';
import type { PcbMountDestination, ScrewPerimeterMode, SwitchType } from '@/types/keyboardTypes';
import type { HalfFastenerLayout, PlateEditFastenerInput } from '../../../flat/flatEdits/flatEdits.types';
import type { LoopEdits, LoopPoint } from '../../../shell/shellEdits';
import type { ManifoldToplevel } from 'manifold-3d';
import type { MagnetJoint, ScrewHardwareSpec } from '@/data/hardwareCatalog';
import type { WallStep } from '../../../flat/flatEdits/flatEdits.wallSteps';
import type { MountToWallInput, MountToWallReport, WallsMesh, PcbBoxCut } from '../../../mountToWall/mountToWall.types';
import type { KeepOutPrism } from '../../../shell/shellKeepOut';
import type { ScrewEncoder } from '../../../shell/shellScrews';
import type { FaceplateHeadPad } from '../../../flat/flatPlate/flatPlate.headPad';
import type { CapRuleStrike, KeyCapFloor } from './useEnclosureGeometries.sideBuilder.capRule';
import type { InsertBoreTolerances, StandoffScrewSize } from '@/types/keyboardTypes.fastenerMode';
import type * as THREE from 'three';
import type { resolveWallBottomRings } from '../../../flat/flatEdits/flatEdits.wallBottom';
import type { HiddenScrewRule, HiddenScrewRun } from '../../../flat/flatEdits/flatEdits.hiddenScrews';
import type { flatRidgeHeights } from '../useEnclosureGeometries.sidewallLoft';
import type { insertHoleProfile, CavityProfile } from '../../../shell/shellCavity';
import type { BossColumnSpec } from '../../../flat/flatEdits/flatEdits.bossFit';
import type { BaseplateColumn } from '../../../../../data/baseplateStack';

/** One line of a half's boss checks for the collisions bar, and the part instance it is about (`partId`; absent on a
 * line that names no one part), so a click on the bar's line selects it. */
export interface BossLine {
  message: string;
  partId?: string;
}

/** `buildSideEnclosure`'s result: the enclosure, and what the half publishes of its holes and its build. */
export type SideEnclosureResult = EnclosureGeometryResult & {
  /** What the half publishes for the two gizmos; `null` with no outline. */
  fastenerLayout: HalfFastenerLayout | null;
  /** The plate outline with the wall's steps, which the plate is built from; `null` with no step. */
  plateOuter: LoopPoint[] | null;
  wallSteps: WallStep[];
  /** The bosses not built (no place keeps them in the wall, or their boss would cut into the PCB), the bosses built
   * short of the PCB's clearance, left on a socket or without a web, the screws merged, and the defects the half was
   * built with (a screw with no clear position, two holes closer than a boss, a faceplate boss built whole into the
   * baseplate), one line each, for the collisions bar. */
  bossFailures: BossLine[];
  /** The keys whose cap box reaches the case (THE CAP RULE, `useEnclosureGeometries.sideBuilder.capRule.ts`), for the
   * collisions bar; none or empty: no key does. */
  capStrikes?: CapRuleStrike[];
  /** The floor the half was built on (lower than asked by the read's drop) and the drop. */
  floorDatumZ?: number; wallRaiseMm?: number;
  /** The hidden screws' numbers the stadiums were built with (the plate's inserts read the same flat), `null` or none
   * with top screws. */
  hiddenScrews?: HiddenScrewFrame | null;
  /** What the mount rule did with each part on the walls (the MCU, the TRRS), one report per part; empty or none: no
   * part, or no walls built. */
  mounts?: MountToWallReport[];
  /** The walls in plan the mount rule read those seats on (`SeatWalls.mesh`), once a half; none with no part. */
  mountWalls?: WallsMesh;
  /** What the PCB's parts cut in the walls (`wallsWithPcbCuts`), one line per cut, for the log; none below Hardware. */
  pcbCutLines?: string[];
};

/** The wall-bottom edits of a half and the key of the plate outline its bottom loop is carried down from: the plate's
 * derivation key with its edits' signature; and the dot count, the grid the eased field is defined on. */
interface WallBottomEditsInput {
  edits: LoopEdits | null;
  plateDerivationKey: string;
  dotCount: number;
}

/**
 * What one half's walls, bosses and columns are built from, one options object.
 */
export interface SideEnclosureInput {
  side: 'left' | 'right';
  wallThicknessMm: number;
  draftAngleDeg: number;
  switchType: SwitchType;
  /** The wall bottom and the baseplate's `bottomZ` (`resolveCaseFloorDatumZ`): the floor the read is asked for. */
  floorDatumZ: number;
  /** The Cavity Depth slider's setting over its minimum (`underPcbClearanceMinFor`), mm: the parts' room is read on
   * the floor this much over `floorDatumZ`, so the slider deepens the case past the parts' need. None: 0. */
  depthOverMinimumMm?: number;
  boardMetadata?: LykillBoard | null;
  socketMountZ: number;
  /** The plate outline, the wall's outer face at its top. None: the half builds nothing. */
  faceplateContour2D?: Array<{ x: number; y: number }>;
  faceplateBottomZ: number;
  faceplateTopZ: number;
  /** The half's wall-bottom edits. */
  wallBottom?: WallBottomEditsInput | null;
  /** The user's placement of the plate's screw holes; none: the solved set. */
  fasteners?: CaseFastenerLocation[];
  /** The user's placement of the baseplate's screw holes; none: the default set. */
  baseplateFasteners?: CaseFastenerLocation[];
  /** The baseplate's thickness: with an alignment ledge the wall's ridge bears on the baseplate's top this far over
   * the floor, and the baseplate bosses sit on it. */
  baseplateThicknessMm: number;
  /** A leg stands under every baseplate screw of the joint (`screwsOnLegs`): the joint's interior column is off, the
   * leg supplying the depth (`jointColumnFor`), and the baseplate bosses seat over the slab. */
  baseplateScrewsOnLegs: boolean;
  pcbBoundary?: PcbBoundaryResult;
  pcbMountDestination: PcbMountDestination;
  /** Each joint's screw, sizing its own plate's bosses. */
  faceplateScrewSize: StandoffScrewSize;
  baseplateScrewSize: StandoffScrewSize;
  /** The Export tab's insert bore tolerances, per screw size: every insert hole the half cuts (`resolveInsertHardware`). */
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
  /** The pad the plate grows under each faceplate screw where it is too thin to hold the head
   * (`flat/flatPlate/flatPlate.headPad.ts`): the walls take its pocket and the faceplate bosses open under it. None:
   * the plate holds the head. */
  faceplateHeadPad?: FaceplateHeadPad | null;
  /** The rendered PCB datum when a PCB is rendered, `null` when none is (no columns). */
  pcbColumnDatum: RenderedPcbDatum | null;
  /** The socket footprints in plan, so no boss lands on a switch or socket; none builds without the check (the half
   * rebuilds once the socket body has loaded). A key on its own socket (an encoder) has its keep-out box's plan: the
   * socket's, the part's and its board's outlines together (`encoderKeepOutPlan`), not the socket's plate footprint. */
  socketFootprints?: Array<Array<{ x: number; y: number }>> | null;
  /** Per footprint in `socketFootprints`, the bottom Z (half frame) of that key's own keep-out box where the key takes
   * its own socket (an encoder's box); `null` or none: the switch's box. Read with a PCB rendered, where the PCB's
   * underside is kept out under every other footprint. */
  socketKeepOutBottomZs?: ReadonlyArray<number | null> | null;
  /** The half's encoders, each its box in plan (`screwEncodersOf`: every socket of a rotary part, its top collar): the
   * screw rule stands an encoder's screw on its jut where its wall stands on the band. */
  screwEncoders: readonly ScrewEncoder[];
  /** Every key's keep-out tiers at its pose (`halfKeepOutPrisms`), which the baseplate bosses' keep-out raise
   * (handwired) and the parts' room read; `null` until the sockets are in. */
  keepOutPrisms: ReadonlyArray<KeepOutPrism> | null;
  /** Every key's swept cap box floor in the half's frame (`keyCapFloorsOf`), which THE CAP RULE at the walls step reads;
   * `null` until the sockets are in. */
  capFloors: ReadonlyArray<KeyCapFloor> | null;
  /** The derived (unedited) outline and the plate edits' signature. The holes are chosen on the derived outline and
   * follow the edited one; none treats the outline as unedited. */
  plateEdit?: PlateEditFastenerInput | null;
  /** The radius of the head recess the baseplate's holes are drilled with, at the baseplate's underside. None: the
   * standoff screw's default recess. */
  baseplateRecessMouthRadiusMm?: number;
  /** That screw head's diameter, which places the holes (the head rule, `baseplateHoleInsetMm`). None: the standoff
   * screw's default head. */
  baseplateHeadDiameterMm?: number;
  /** That recess's depth, which sets the screw's column on the baseplate. None: the standoff screw's default recess. */
  baseplateRecessDepthMm?: number;
  /** The baseplate joint's magnet (magnets mode): every baseplate boss is the magnet boss with the case pocket, on the
   * magnet's column, at the magnet's ring rule. None: screws at the joint. */
  magnetJoint?: MagnetJoint | null;
  /** The WASM module the wall's steps, the parts' seats, the webs and the cuts are made with (none: no step, no part
   * seated, no web, and a boss in the PCB is skipped). */
  mf?: ManifoldToplevel | null;
  /** The socket whose keep-out box the bosses clear. */
  socketVariant: string;
  /** How far the half's deepest socket body reaches under the plate's top, mm: its keys' own sockets
   * (`deepestKeySocketMm`). The faceplate bosses widen past the bodies' hang below the wall top. */
  socketDepthMm: number;
  /** How the case makes room for the screws. `'grow'` (the default): the outline was grown for them before this
   * build; `'bump'`: the screws stand where Grow puts them (`screwOuter`) and the wall takes a round bump at each one
   * it does not hold (`flat/flatEdits/flatEdits.screwBumps.ts`). Nothing slides along the wall for a socket in either. */
  screwPerimeterMode?: ScrewPerimeterMode;
  /** Bump at Screws: the unedited line the screws are chosen on, the derived outline grown as Grow Outline grows it
   * (`useHalfOutlineGrowth`), so a mode switch moves no screw. Absent: the case's own outline. */
  screwOuter?: readonly LoopPoint[] | null;
  /** Why the outline was not grown for the screws (`growFlatOutline`): named in the half's collisions. None: it was. */
  outlineGrowthFailure?: string | null;
  /** The faceplate's screws hidden: each faceplate boss is a stadium the screw comes up through from the open bottom
   * into the plate's insert (`flat/flatEdits/flatEdits.hiddenScrews.ts`). Off: top screws. */
  hiddenFaceplateScrews?: boolean;
  /** The least screws the user asks for (`fastenerMinCount`, 0 asks nothing): the screw rule adds past its own, each at
   * the midpoint of the longest run. */
  fastenerMinCount?: number;
  /** The stage pills: `false` builds the walls alone (no screw solve, bosses, columns, steps, keep-out raise or keyed
   * ridge); unset or `true`, the whole half. */
  hardware?: boolean;
  /** The parts on the walls (the MCU, the TRRS), each seated by the mount rule
   * (`useEnclosureGeometries.sideBuilder.mount.ts`); empty or none: no part. */
  mounts?: MountToWallInput[];
  /** The cuts of the parts rigid on the PCB's top face (`mountToWall.pcbCut.ts`, the half's frame): at the Hardware
   * stage the walls they reach are cut by their boxes and their ports' cutters, and the screws keep their bosses' boxes
   * off their boxes' plans and their ports' cutter runs (`pcbCutKeepOuts`) as off a wall part's box. */
  pcbCuts?: readonly PcbBoxCut[];
  /** The half's wall holes (`types/keyboardTypes.holes.ts`): cut from the walls in the walls step, before any boss or
   * part joins them, and kept off by the screws' bosses as a part's box is. */
  wallHoles?: readonly HoleRecord[];
}

/** The wall's rings of a half at one floor on one outline (`halfRingsAt`). */
export interface HalfRings {
  /** The half's screw frame at this floor (`resolveHalfScrewFrame`): the wall's top, its thickness, the draft's push. */
  frame: HalfScrewFrame;
  floorDatumZ: number;
  /** The outline the rings stand on (the plate outline with the wall's steps), as given. */
  contour: LoopPoint[];
  /** The top outer ring, cleaned, and the bottom outer ring the draft carries down from it before any bottom edit. */
  outerContour: THREE.Vector2[];
  derivedBottomContour: THREE.Vector2[];
  /** The paired rings the wall is lofted between, the bottom edited (`resolveWallBottomRings`). */
  rings: ReturnType<typeof resolveWallBottomRings>;
}

/** A half's hidden-screw numbers (`flat/flatEdits/flatEdits.hiddenScrews.ts`): the rule, the flat the insert opens on
 * and the stadium's top meets, and the run the wall is read for. */
export interface HiddenScrewFrame {
  rule: HiddenScrewRule;
  flatZ: number;
  run: HiddenScrewRun;
}

/** What sizes and places one half's wall bosses (`resolveHalfScrewFrame`). */
export interface HalfScrewFrame {
  /** The faceplate's bosses' spec (its screw, no override), and the baseplate screw's (the user's diameter overrides
   * applied), which its bosses and the PCB columns on the baseplate read. */
  bossSpec: ScrewHardwareSpec;
  baseScrewSpec: ScrewHardwareSpec;
  /** The wall top (the faceplate's underside). */
  topZ: number;
  /** Where a faceplate boss opens: the wall top, or under the plate's head pad where it grows one
   * (`flat/flatPlate/flatPlate.headPad.ts`). */
  faceBossTopZ: number;
  /** The least screws the user asks for (`SideEnclosureInput.fastenerMinCount`; 0 asks nothing). */
  askedScrewCount: number;
  /** The wall's thickness, floored by the screw (`wallThicknessMinFor`). */
  wallThicknessMm: number;
  /** The height the draft spreads over: the wall top to the ridge chamfer's top (`flatDraftDropMm`). */
  draftDropMm: number;
  /** How far the bottom loop stands out of the top loop: the draft over `draftDropMm`. */
  draftExpansionMm: number;
  tanDraft: number;
  baseplateThicknessMm: number;
  /** The baseplate joint's column on the slab: the screw's, or with magnets the magnet's. */
  baseplateScrewColumn: BaseplateColumn;
  baseplateSeatMm: number;
  ridge: ReturnType<typeof flatRidgeHeights>;
  baseplateTopZ: number;
  baseplateBossAnchorZ: number;
  columnHeightMm: number;
  availableBossSpanMm: number;
  /** The faceplate bosses' inset from the top loop, and the baseplate holes' from the bottom loop. */
  bossInsetMm: number;
  baseplateInsetMm: number;
  bossRadiusMm: number;
  /** How far a faceplate hole and its baseplate twin stand apart at least (0 where the bosses stack). */
  twinSeparationMm: number;
  /** The twins' two boss radii together, mm: the screw boss's diameter, or with magnets the
   * faceplate boss's radius and the magnet boss's; a split pair stands this plus `WALL_BOSS_SPLIT_CLEARANCE_MM`
   * apart, so the two never meet and close a loop through the wall. */
  twinSpanMm: number;
  /** The twins' reaches along the wall, mm: the faceplate boss's cone depth and the baseplate boss's cap top added;
   * whether the two stack is read on it (`wallBossPairsCollide`). */
  twinReachMm: number;
  cavity: ReturnType<typeof insertHoleProfile>;
  /** The baseplate joint's boss: the screw's (`bossSpec`, `cavity`), or with magnets the magnet
   * boss with the case pocket (`shell/shellCavity/shellCavity.magnet.ts`). The faceplate's bosses are the screw's. */
  baseBossSpec: ScrewHardwareSpec;
  baseCavity: CavityProfile;
  baseBossRadiusMm: number;
  baseColumnHeightMm: number;
  baseColumn: BossColumnSpec;
  faceColumn: BossColumnSpec;
  /** A faceplate boss's radius where the socket bodies hang: its column's, widened by the draft. */
  socketClearRadiusMm: number;
  /** The hidden-screw faceplate, `null` with top screws. With it the faceplate "boss" is the
   * stadium and the plate's column (`bossInsetMm`, `bossRadiusMm`, `faceColumn` and `socketClearRadiusMm` are theirs:
   * the axis off the wall by the run, the plan disc), and every faceplate hole stands apart from its baseplate twin. */
  hidden: HiddenScrewFrame | null;
}
