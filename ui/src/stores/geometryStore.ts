import { create } from 'zustand';
import type { HalfFastenerLayout, PlateOutline, WallBottomOutline } from '@/components/viewport/flat/flatEdits/flatEdits.types';
import type { Foot } from '@/types/keyboardTypes.feet';
import type { ScrewCountRead } from '@/components/viewport/shell/shellScrews';
import type { OutlineGrowthNeed } from '@/components/viewport/flat/flatEdits/flatEdits.outlineGrowth';
import type { LoopPoint } from '@/components/viewport/shell/shellEdits/shellEdits.types';
import type { CaseFailure, ClearanceValidationReport } from '@/components/viewport/validation/types';
import type { PerimeterPoint } from '@/components/viewport/sculpted/sculptedPlate/sculptedPlate.types';
import {
  NO_FACEPLATE_PARTS, NO_WALL_PART_REPORTS, type FaceplatePartReports, type WallPartReports, type WallsMesh,
} from '@/components/viewport/mountToWall/mountToWall.types';
/** Which of the three paths a half takes (`CaseMeshRenderer` `selectHalfEngine`, whose `HalfEngine` this is). */
export type CaseHalfEngine = 'sculpted' | 'prebuilt' | 'flat';

/** A flat half's keep-out check of its first plan as the store holds it (`flatScrewShort{Side}`): under the first
 * meet's key, the drop more its bosses ask on its met floor, and its need on the meet again. */
export interface FlatScrewShort {
  key: string;
  shortMm: number;
  needMm: number;
}

/** Where a half's feet stand (`feetFrame{Side}`). */
interface FeetFrame {
  floorZ: number;
  centre: { x: number; y: number };
}

/** One height band of a sculpted half's plan footprint: the outer hull of the case's vertices in that band, in the
 * half's own frame, with the height it stands at (`sculptedShell.footprint.ts`, walked in the worker). */
export interface SculptedFootprintLoop {
  z: number;
  points: LoopPoint[];
}

/** A sculpted half's walls' bottom outer loop in plan, with the floor it stands on (`sculptedWallsOutline{Side}`). */
export interface SculptedWallsOutline {
  floorZ: number;
  /** How high the walls stand over the floor at the front-most point of the case (toward the user), mm. */
  frontHeightMm: number;
  points: LoopPoint[];
}

interface GeometryState {
  // A flat half's plate outline -- the edited outer loop the plate section and the walls were built from, the derived
  // loop the dot edits are measured against, and that derivation's key. Published by the half's
  // `useEnclosureGeometries`, read by the dots and screw gizmos (`flat/flatEdits`). `null` on a half the flat engine
  // does not build.
  plateOutlineLeft: PlateOutline | null;
  plateOutlineRight: PlateOutline | null;
  // The plate outline a flat half is built on, with the wall's steps round the bosses (`buildSideEnclosure`'s
  // `plateOuter`); the plate dots stand on it. `null` with no step.
  plateBuiltOuterLeft: LoopPoint[] | null;
  plateBuiltOuterRight: LoopPoint[] | null;
  // A flat half's wall-bottom loop -- the edited bottom outer loop the walls, the baseplate and the bumpons are built
  // on, the derived loop (the plate outline carried down by the draft) the wall-bottom dots are measured against, and
  // its key. Published by the half's `useEnclosureGeometries`, read by the dots gizmo. `null` with no wall.
  wallBottomOutlineLeft: WallBottomOutline | null;
  wallBottomOutlineRight: WallBottomOutline | null;
  // The socket footprints the flat plate section cut, from the socket body (`shell/socketSolid`'s
  // `socketBodyFootprint`). The screw gizmo refuses a boss disc that touches one. `null` until the half's plate has
  // built.
  plateSocketFootprintsLeft: LoopPoint[][] | null;
  plateSocketFootprintsRight: LoopPoint[][] | null;
  // True when this side is a real KiCad-backed PCB board with zero real mounting-hole data, so
  // the PCB-column fastener builder (pcbColumnGenerator.ts) built no columns for it. Surfaced in the collisions bar
  // (`GeometryHealthBanner`).
  mountingHolesMissingLeft: boolean;
  mountingHolesMissingRight: boolean;
  // What a half's finished case fails (the cap strikes, the broken solid, the fit, the variant's collision,
  // the walls' issues, the baseplate's verdict), for the collisions bar (`validation/caseFailures.ts`); empty while the
  // half has none or no checked case of its own.
  caseFailuresLeft: CaseFailure[];
  caseFailuresRight: CaseFailure[];
  // How far each flat half's outline must grow for its screws in Grow Outline mode
  // (`flatEdits.outlineGrowth.ts`), with the board it was found on. Both halves grow by the larger
  // (`boardOutlineGrowthMm`); the Border Sculpting card shows it. `null` on a half the flat engine does not build.
  outlineGrowthNeedLeft: OutlineGrowthNeed | null;
  outlineGrowthNeedRight: OutlineGrowthNeed | null;
  // How far each flat half's floor stands under the floor rule's, lowered for its
  // bosses (`SideEnclosureResult.wallRaiseMm`); the desk lift and the gizmos' floor read it. 0 with no raise.
  wallRaiseMmLeft: number;
  wallRaiseMmRight: number;
  // The raise each half's own parts and bosses asked for (with its encoders' drop), before it is lifted to meet the
  // other half: the halves compare these, never the built raises, so a need that drops lets the other half drop with
  // it. A half whose need is more than 1 mm under the other's builds at the other's need. 0 with no need.
  wallRaiseNeedMmLeft: number;
  wallRaiseNeedMmRight: number;
  // The lowest z each half's built case reaches (its floor, the feet if built; at the plate stage the
  // plate), in the scene before the desk lift, published by the half's mesh (`usePublishCaseLowestZ`); the desk lift
  // stands it on the grid. Kept when the half builds nothing, so the lift holds; `null` until a half first builds.
  caseLowestZLeft: number | null;
  caseLowestZRight: number | null;
  // Each half's parts on its walls (the MCU, the TRRS) as its engine built them (`mountToWall.rule.ts`), by
  // kind: the seat each stands on, the floor datum, the pads that reached and whether it is mounted; the part nodes and
  // the gizmo read them. A kind left out: none built.
  wallMountsLeft: WallPartReports;
  wallMountsRight: WallPartReports;
  // The bare walls each half's parts were seated on, in the half's own frame, once a half: what the drag's snap casts
  // its rays on (`WallsMesh`). `null` where the half built no part on walls.
  partWallsLeft: WallsMesh | null;
  partWallsRight: WallsMesh | null;
  // Each half's parts set in the faceplate as its engine resolved them (`mountToWall.faceplate.ts`), by the instance's
  // id: the seat each stands on and the faceplate's plane under it; the part nodes and the gizmo read them.
  faceplatePartsLeft: FaceplatePartReports;
  faceplatePartsRight: FaceplatePartReports;
  // True when this side's flat plate solid is on screen with the socket bodies
  // unioned into it, so the per-key socket GLB must not be drawn a second time on top of it
  // (`keyModels.socketLoader.tsx`). False on every other half and while a plate is still building or
  // failed to build -- then the GLBs are the only sockets there are and they still render.
  plateHoldsSocketBodiesLeft: boolean;
  plateHoldsSocketBodiesRight: boolean;
  // The engine that builds each half (`useHalfEngine`, published where the half is mounted); `null` while no case is
  // mounted for the half. Read through `sculptedShell.halfEngine.ts`, the one place.
  halfEngineLeft: CaseHalfEngine | null;
  halfEngineRight: CaseHalfEngine | null;
  // Each flat half's keep-out check of its first plan on its met floor (`useEnclosureGeometries.fastenerPublish.ts`),
  // under the key of the board, the settings both halves are given, the growth, the placement and the two halves'
  // needs it was made for: where either asks more drop, the halves meet again on these needs. `null` until published
  // and with no flat half there; a `failure` in place of the value: the half could not make its plan, and why.
  flatScrewShortLeft: FlatScrewShort | { key: string; failure: string } | null;
  flatScrewShortRight: FlatScrewShort | { key: string; failure: string } | null;
  // What the screw rule placed by itself on the left sculpted half's lip, and the lip's perimeter: the Attachment card's
  // count reads it. Published by the left half's `useSculptedShell`; `null` in flange mode, off a sculpted board, and
  // until the left has built.
  sculptedScrewCountLeft: ScrewCountRead | null;
  // A flat half's screw holes -- the anchors chosen on the unedited
  // outline, the default faceplate holes after the plate edits, the baseplate holes before any
  // wall-bottom edit, and the boss sizes. The screw gizmo reads the defaults; the dots gizmo refuses a
  // drag that would bring two holes within a boss diameter. `null` on a half the flat engine does not build.
  fastenerLayoutLeft: HalfFastenerLayout | null;
  fastenerLayoutRight: HalfFastenerLayout | null;
  // Each half's feet as its baseplate is built with them (at the screws, placed, the mount leg; both engines), for the
  // parts count and the feet's gizmo; `null` on a half with no baseplate.
  feetLeft: Foot[] | null;
  feetRight: Foot[] | null;
  /** Where each half's feet stand, as its baseplate was built: the baseplate's underside (the floor, in the half's
   * frame) and the half's centre (its baseplate outline's area centroid, where the mount leg stands by default and a
   * new placed foot is added); `null` with no baseplate. */
  feetFrameLeft: FeetFrame | null;
  feetFrameRight: FeetFrame | null;
  // A sculpted half's plan footprint as drawn (the shell, the plate alone below Walls, or the finished case): the outer
  // hull of its vertices per height band, in the half's own frame. The viewport spaces the halves by
  // it, as it does by a flat half's outline. Published by `useSculptedShell`; `null` while the half has nothing drawn
  // and on a half the sculpted engine does not build (the flat engine's outline fields are that half's).
  sculptedFootprintLeft: SculptedFootprintLoop[] | null;
  sculptedFootprintRight: SculptedFootprintLoop[] | null;
  // A sculpted half's walls' bottom outer loop and the floor it stands on, in the half's own frame: the wrist rest is
  // built from it, as from a flat half's `bottomOuterContour`. Published by `useSculptedShell`; `null` with no walls.
  sculptedWallsOutlineLeft: SculptedWallsOutline | null;
  sculptedWallsOutlineRight: SculptedWallsOutline | null;
  // How high a half's walls stand over its floor at the case's front-most point, mm, from either engine (a sculpted
  // half's walls' skin, a flat half's wall top); `null` with no walls. The wrist rest's back starts at it.
  caseFrontHeightLeft: number | null;
  caseFrontHeightRight: number | null;
  // A sculpted half's plate perimeter as the shell on screen built it, in the half's own frame: each point's top,
  // bottom and the socket it stands on, for the dev API's perimeter read. Published by `useSculptedShell`.
  sculptedPerimeterLeft: PerimeterPoint[] | null;
  sculptedPerimeterRight: PerimeterPoint[] | null;
  // A sculpted half's build log as the shell on screen built it (the plate's joins and lean, the walls, the hardware),
  // for the dev API's `buildLog` read. Published by `useSculptedShell`.
  sculptedBuildLogLeft: string[] | null;
  sculptedBuildLogRight: string[] | null;
  // The header's stage pills, [Walls] [Hardware], one state both engines read.
  // The plate is always built. `caseLive` is the checked boxes as one level (they cascade, so the checked stages are
  // always the first ones); `caseOnce` the stage a pill's name built once for the board as it stands, which the next
  // edit of the design drops (`dropCaseOnce`, called by `projectStore.ts` on a change of a project field outside the app settling itself). What a half builds is the higher of
  // the two (`caseBuildStage`). `caseRequest` counts the clicks, so a failed build is tried again by the next one.
  // Unticking a box drops its stage from the screen as well: the halves rebuild at the stage
  // below. Session state: not persisted, not in undo; a board switch and a project load reset it (`resetCaseStages`).
  caseLive: CaseStage | null;
  caseOnce: CaseStage | null;
  caseRequest: number;
  // An export is waiting for its case (`production.finishBeforeExport.ts`): while it is, a sculpted half shows and binds
  // only a finished case its worker built from scratch, reusing no stored stage, and a flat half builds every stage
  // again for exactly its inputs. Transient: not persisted, not in undo.
  caseFromScratch: boolean;
  setCaseFromScratch: (on: boolean) => void;
  // What each half has on screen (`CaseShown`), published by its engine's hook; `null` on a half neither engine
  // builds, and on a side that stands on no body of the board (`sideHasBody`: nothing is mounted for it). The pills and
  // the case export read the halves that are not `null`.
  caseShownLeft: CaseShown | null;
  caseShownRight: CaseShown | null;
  // The viewport drag in progress, set when a gizmo drag starts and cleared
  // when it ends (`SelectionGizmo/SelectionGizmo.dragSignal.ts`). A sculpted half starts nothing heavy during any
  // drag; its frames follow a key drag, and a part drag rebuilds nothing until the drop (`sculptedShell.hook.ts`).
  // Transient: not persisted, not in undo.
  activeDrag: ViewportDrag | null;
  setActiveDrag: (drag: ViewportDrag | null) => void;
  /** The viewport's latest clearance report (the collisions bar's), published by the canvas's validation for the
   * dev channel to read; null before the first. Transient: not persisted, not in undo. */
  validationReport: ClearanceValidationReport | null;
  /** The bar's board warnings beside the report (a load error, a half with no keymap, missing mounting holes, a
   * socket the switch type has no model for), published with it for the dev channel. Transient. */
  boardWarnings: readonly string[];
  /** The dev channel is polling the server (`lykillApi.loop.ts`); off in an outage or while the page is hidden. */
  devChannelUp: boolean;
  /** A pill's name: `stage` and every stage before it built once for the board as it stands. */
  buildCaseStageOnce: (stage: CaseStage) => void;
  /** A pill's box. Checked, `stage` and the stages before it join the live set. Unchecked, `stage` and the stages
   * after it leave it AND leave the screen: the once-built stage drops to the
   * stage below the box, so the halves rebuild there, as the HUD's Walls button does. */
  setCaseStageLive: (stage: CaseStage, on: boolean) => void;
  dropCaseOnce: () => void;
  /** Drops every stage: the once-built one and the live box, so the halves rebuild at the plate. A board switch and a
   * project load call it, and so does the HUD's Walls button going off (the way back a step). */
  resetCaseStages: () => void;
  setCaseShown: (side: 'left' | 'right', shown: CaseShown | null) => void;
  setGeometryData: (data: Partial<GeometryState>) => void;
}

/** A case stage after the plate, in build order: the walls on the plate's edge, then the
 * hardware (the mounting: bosses, baseplate and feet; on a sculpted half the finish pass after it). */
export type CaseStage = 'walls' | 'hardware';
/** How far a half is built: the plate alone, or the plate and the stages up to the one named. */
export type CaseBuildStage = 'plate' | CaseStage;

const STAGE_ORDER: Record<CaseBuildStage, number> = { plate: 0, walls: 1, hardware: 2 };

/** Whether a build up to `built` includes `stage`. */
export const caseStageReaches = (built: CaseBuildStage, stage: CaseBuildStage): boolean => STAGE_ORDER[built] >= STAGE_ORDER[stage];

const higherStage = <S extends CaseBuildStage>(a: S | null, b: S | null): S | null =>
  (a === null ? b : b === null ? a : STAGE_ORDER[a] >= STAGE_ORDER[b] ? a : b);
/** The lower of two stages; `null` (the plate) is lower than any. */
const lowerStage = <S extends CaseBuildStage>(a: S | null, b: S | null): S | null =>
  (a === null || b === null ? null : STAGE_ORDER[a] <= STAGE_ORDER[b] ? a : b);

/** What a half builds now: the plate, and the higher of the live set and the once-built stage. */
export function caseBuildStage(st: Pick<GeometryState, 'caseLive' | 'caseOnce'>): CaseBuildStage {
  return higherStage(st.caseLive, st.caseOnce) ?? 'plate';
}

/** Whether any half has the walls on screen (Walls or Hardware built): what the HUD's Walls button can show. */
/** The case's front height the one wrist rest follows: the left half's, or the right's where only it is built. */
export function caseFrontHeightMm(st: Pick<GeometryState, 'caseFrontHeightLeft' | 'caseFrontHeightRight'>): number | null {
  return st.caseFrontHeightLeft ?? st.caseFrontHeightRight;
}

export function caseWallsShown(st: Pick<GeometryState, 'caseShownLeft' | 'caseShownRight'>): boolean {
  return [st.caseShownLeft, st.caseShownRight].some((h) => h !== null && !h.failed && caseStageReaches(h.stage, 'walls'));
}

/** What a half has on screen for its current inputs. */
export interface CaseShown {
  engine: 'sculpted' | 'flat';
  /** The last stage on screen (on a sculpted half, `hardware` is the finished case). */
  stage: CaseBuildStage;
  /** A build toward the stage asked for is under way. */
  building: boolean;
  /** The last build toward the stage asked for failed: the sculpted finish (the next click tries it again), or the
   * sculpted walls could not be built (the plate alone on screen, the issue named). */
  failed: boolean;
}

/** A viewport drag: the selection gizmo moving keys, the selection gizmo moving a set that holds a part (`parts`: the
 * case is frozen until the drop), the dots gizmo moving a wall (or border) dot, or the selection gizmo moving a craft's
 * part on its panel. */
export type ViewportDrag = 'keys' | 'parts' | 'wallDots' | 'craftParts';

/**
 * What the flat engine's hook publishes for a half, as the store holds it when no flat half stands there: the patch a
 * half that leaves the flat engine sets (`CaseMeshRenderer.flatHalf.tsx`). The right half also carries its keep-outs
 * for the board's screws, and the left half the board's screw set.
 */
export function flatHalfDataCleared(side: 'left' | 'right'): Partial<GeometryState> {
  return side === 'right'
    ? {
      plateOutlineRight: null, plateBuiltOuterRight: null, wallBottomOutlineRight: null, caseFrontHeightRight: null, plateSocketFootprintsRight: null,
      mountingHolesMissingRight: false, outlineGrowthNeedRight: null, wallRaiseMmRight: 0, wallRaiseNeedMmRight: 0,
      wallMountsRight: NO_WALL_PART_REPORTS, partWallsRight: null, faceplatePartsRight: NO_FACEPLATE_PARTS, fastenerLayoutRight: null, feetRight: null, feetFrameRight: null,
      flatScrewShortRight: null,
    }
    : {
      plateOutlineLeft: null, plateBuiltOuterLeft: null, wallBottomOutlineLeft: null, caseFrontHeightLeft: null, plateSocketFootprintsLeft: null,
      mountingHolesMissingLeft: false, outlineGrowthNeedLeft: null, wallRaiseMmLeft: 0, wallRaiseNeedMmLeft: 0,
      wallMountsLeft: NO_WALL_PART_REPORTS, partWallsLeft: null, faceplatePartsLeft: NO_FACEPLATE_PARTS, fastenerLayoutLeft: null, feetLeft: null, feetFrameLeft: null,
      flatScrewShortLeft: null,
    };
}

export const useGeometryStore = create<GeometryState>((set) => ({
  plateOutlineLeft: null,
  plateOutlineRight: null,
  plateBuiltOuterLeft: null,
  plateBuiltOuterRight: null,
  wallBottomOutlineLeft: null,
  wallBottomOutlineRight: null,
  plateSocketFootprintsLeft: null,
  plateSocketFootprintsRight: null,
  mountingHolesMissingLeft: false,
  mountingHolesMissingRight: false,
  caseFailuresLeft: [],
  caseFailuresRight: [],
  outlineGrowthNeedLeft: null,
  outlineGrowthNeedRight: null,
  wallRaiseMmLeft: 0,
  wallRaiseMmRight: 0,
  wallRaiseNeedMmLeft: 0,
  wallRaiseNeedMmRight: 0,
  caseLowestZLeft: null,
  caseLowestZRight: null,
  wallMountsLeft: NO_WALL_PART_REPORTS,
  wallMountsRight: NO_WALL_PART_REPORTS,
  partWallsLeft: null,
  partWallsRight: null,
  faceplatePartsLeft: NO_FACEPLATE_PARTS,
  faceplatePartsRight: NO_FACEPLATE_PARTS,
  plateHoldsSocketBodiesLeft: false,
  plateHoldsSocketBodiesRight: false,
  halfEngineLeft: null,
  halfEngineRight: null,
  flatScrewShortLeft: null,
  flatScrewShortRight: null,
  sculptedScrewCountLeft: null,
  fastenerLayoutLeft: null,
  fastenerLayoutRight: null,
  feetLeft: null,
  feetRight: null,
  feetFrameLeft: null,
  feetFrameRight: null,
  sculptedFootprintLeft: null,
  sculptedFootprintRight: null,
  sculptedWallsOutlineLeft: null,
  sculptedWallsOutlineRight: null,
  caseFrontHeightLeft: null,
  caseFrontHeightRight: null,
  sculptedPerimeterLeft: null,
  sculptedPerimeterRight: null,
  sculptedBuildLogLeft: null,
  sculptedBuildLogRight: null,
  caseLive: null,
  caseOnce: null,
  caseRequest: 0,
  caseFromScratch: false,
  setCaseFromScratch: (on) => set((state) => (state.caseFromScratch === on ? state : { ...state, caseFromScratch: on })),
  caseShownLeft: null,
  caseShownRight: null,
  activeDrag: null,
  setActiveDrag: (drag) => set((state) => (state.activeDrag === drag ? state : { ...state, activeDrag: drag })),
  validationReport: null,
  boardWarnings: [],
  devChannelUp: false,
  buildCaseStageOnce: (stage) => set((state) => ({ ...state, caseOnce: higherStage(state.caseOnce, stage), caseRequest: state.caseRequest + 1 })),
  setCaseStageLive: (stage, on) => set((state) => {
    if (on) return { ...state, caseLive: higherStage(state.caseLive, stage) };
    if (state.caseLive === null || STAGE_ORDER[state.caseLive] < STAGE_ORDER[stage]) return state;
    // Unticking drops the stage from the screen too: the once-built stage falls to the stage below the box.
    const below: CaseStage | null = stage === 'hardware' ? 'walls' : null;
    return { ...state, caseLive: below, caseOnce: lowerStage(state.caseOnce, below) };
  }),
  dropCaseOnce: () => set((state) => (state.caseOnce === null ? state : { ...state, caseOnce: null })),
  resetCaseStages: () => set((state) => (state.caseLive === null && state.caseOnce === null ? state : { ...state, caseLive: null, caseOnce: null })),
  setCaseShown: (side, shown) => set((state) => {
    const key = side === 'right' ? 'caseShownRight' : 'caseShownLeft';
    const prev = state[key];
    const same = prev === shown || (prev !== null && shown !== null && prev.engine === shown.engine && prev.stage === shown.stage
      && prev.building === shown.building && prev.failed === shown.failed);
    return same ? state : { ...state, [key]: shown };
  }),
  setGeometryData: (data) => set((state) => ({ ...state, ...data })),
}));
