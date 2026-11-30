/**
 * Types and constants for the collisions bar's validation: key-pair collisions, case failures, thin webbing, the
 * export rule's kinds. The switch and keycap dimensions the clearance math reads are `data/switchGeometry.figures.ts`.
 */

import type { KeyBodyObb } from '../boardWellPose/boardWellPose.bodies';
import type { SquareBarName } from '@/types/keyboardTypes.sculptedEdits';
import type { LykillSwitch } from '@/types/lykillBoard';
import type { KeycapProfile, SwitchType } from '@/types/keyboardTypes';
import type { LykillBoxClearance } from '@/types/lykillBoard.partSeat';

/** What a craft hands the pair solver so its lines read as the craft's own (`ValidationEngineOptions.craftWords`). */
export interface CraftWords {
  /** The name of the craft: the header of each card's side, where a keyboard's reads LEFT or RIGHT. */
  place: string;
  /** What a part or key is called, by the id the solver holds it under: a phrase that carries its own article (the MX
   * switch on the top panel), standing in every line for the bare id. */
  labelOf: (id: string) => string;
  /** The second clause of a strike's recommendation, after the move of the struck part (or yours); with no end stop. */
  strikeElse: string;
}

/** The faces of a box's clearance a key's keep-out box takes (`ValidationEngineOptions.keyClearance`): it has no wall end. */
export type KeyBoxClearance = Pick<LykillBoxClearance, 'sides' | 'below' | 'over'>;

// =============================================================================
// Constants & Physical Sizing Standards
// =============================================================================

export const CLEARANCE_SAFETY_BUFFER_MM = 0.5; // 0.5mm minimum safe spatial clearance

/** A key's keep-out box against a part on a wall, mm: 0. The part's room (`partRoomRaiseMm`) lowers the floor until the
 * part's box top stands flush under the lowest key keep-out piece over it, rounded up to 0.01 mm, so the default gap is
 * 0 and any larger figure warns at every default seat; only a strike is held against it. */
export const PART_KEY_CLEARANCE_MM = 0;

// =============================================================================
// Validation Type Definitions
// =============================================================================

export type ClearanceCollisionType =
  | 'rest_intersection'
  | 'clearance_deficit'
  | 'move_held'
  | CaseCollisionType;

/** The failures of a half's finished case, each a kind of its own in the bar. Their `keyIdA`
 * and `keyIdB` are the one first key the check names (empty when it names none). Red: a cap striking the plate or a
 * wall (`checkCapStrikes`); a broken solid (genus, self-intersections); walls that failed to build (`walls_failed`, the
 * half's plate drawn alone); any other stage of the case that threw on the board's own geometry (`build_failed`: the
 * case frame, the Hardware mounting, the socket template, the export's solid, the flat plate, outline, baseplate, tenting
 * wedge or wall join; the half has none of it); a case part that failed its own checks, or a stage whose worker was lost, and is left out (`component_withheld`, counted as an error like the rest); a PCB board whose PCB file (its pads and holes) could not be read (`pcb_unread`, `pcb/pcbZones.hooks.ts`); a thin wall; the sculpted
 * baseplate's fit; a placed screw hole whose boss stands on a socket or the PCB, or a flat board screw whose boss still asks more floor than the halves met at after they met again (`screw_blocked`, drawn where it stands); a foot or a leg off the baseplate, over another or over a hole of it (`foot_blocked`, built where it stands, `enclosure/baseplateGenerator.legs.ts`); a Cutter's hole that cuts nothing, off its surface (`hole_uncut`, drawn where it stands, `holes/holes.issues.ts`); a craft's part that a line of the craft names (over a corner block, off its panel, a model that does not draw: `part_failed`, drawn where it stands, `CraftCanvas/CraftCanvas.tsx`); a flat hand the Hand Pose does not place, its assignment lacking the pointer home key or the primary thumb key (`assignment_gap`, it stops no export);
 * a key in no group of a welled board's assignment, left at its flat seat (`key_no_group`, it stops no export); a key whose keycap profile is not one of the
 * app's, which is drawn with no cap (it stops no export: a cap is no part of the case). Amber (never blocks an export): the socket variant colliding with the case; a key already on the board whose switch axis leans past the limit (`key_past_lean`, `keyLean.ts`: named so a case that fails there says why; a case that builds sound at that lean exports, and one that does not is stopped by its own failure); a wall built with a
 * defect; a case built, but not as asked, the setting named (`plate_degraded`: a plate edge built smaller than asked or
 * left square, a stored rim ignored or held); a part that reaches no wall (the MCU's mount, fewer than two pads on a wall; not blocking); a mounted part whose band the wall under it is too low to hold, so it stands proud of the wall, with the wall's and the band's heights and how far it stands proud (`part_proud`, listed with the other part-on-a-wall lines at the Hardware stage, it stops no export); a mounted part that does not fit where it stands (taller than its cavity, or an opening that faces no wall); a part set in the faceplate that stands nearer a key than its keep-out box allows, has no place clear of every key, or meets another part's band (`faceplate_misfit`: built into the plate all the same, listed at every build stage, it stops no export); a key's or a part's model that did not load, drawn as its box (`keyModels.loadBoundary.tsx`); a thumb cluster asked for and not shown, the board's own drawn in its place (a refused swap, an id that names no valid file); a Group act the selection was refused, nothing written; a plus whose new key the layout shown does not place, offered all the same (`act_refused`, `AdjacencyOverlay.freeDirections.ts`); a key add refused whole for a new key that stands in no cell of the table, nothing written (`act_refused`, `addRefusal.ts`); a Save or Save As that was refused or failed, nothing written (`save_refused`); a Save that wrote an assignment with a gap, written all the same (`save_warned`); a welled board's assignment lacking a pointer column or a column's home key, the slot the pose derives in its place (`assignment_derived`); a keymap edit that was refused, nothing written (`keymap_refused`); a wrist rest end wall too low for its weight bar, none cut there (`weight_pocket_omitted`); a half's faceplate test fit
 * that could not be finished, nothing written for it (`faceplate_unfinished`: a print aid, so it stops no export); the
 * Assign act waiting for a yes (`assign_ask`: what it renames and the gaps it opens, with Go ahead and Cancel on the
 * line), why the last Assign act did not happen (`assign_refused`) and the thumb keys the last Assign act moved when its
 * change of primary thumb did not hold them where they stood (`assign_moved`, the keys lit), and a board height a move
 * left under the least the board needs or past its slider's range (`move_unheld`, the move named), none of which stops
 * an export. */
export type CaseCollisionType =
  | 'cap_against_case'
  | 'key_past_lean'
  | 'broken_solid'
  | 'thin_wall'
  | 'baseplate_fit'
  | 'walls_issue'
  | 'plate_degraded'
  | 'walls_failed'
  | 'build_failed'
  | 'component_withheld'
  | 'pcb_unread'
  | 'part_unmounted'
  | 'part_misfit'
  | 'part_proud'
  | 'faceplate_misfit'
  | 'parts_same_face'
  | 'link_not_needed'
  | 'assignment_gap'
  | 'assignment_derived'
  | 'key_no_group'
  | 'cap_unknown_profile'
  | 'socket_unknown'
  | 'encoder_no_part'
  | 'model_unloaded'
  | 'thumb_cluster_refused'
  | 'act_refused'
  | 'screw_blocked'
  | 'foot_blocked'
  | 'hole_uncut'
  | 'part_failed'
  | 'save_refused'
  | 'save_warned'
  | 'keymap_refused'
  | 'weight_pocket_omitted'
  | 'wrist_rest_building'
  | 'tenting_wedge_building'
  | 'faceplate_unfinished'
  | 'assign_ask'
  | 'assign_refused'
  | 'assign_moved'
  | 'move_unheld';

const CASE_COLLISION_TYPES: ReadonlySet<ClearanceCollisionType> = new Set<CaseCollisionType>([
  'cap_against_case', 'key_past_lean', 'broken_solid', 'thin_wall', 'baseplate_fit', 'walls_issue', 'plate_degraded', 'walls_failed', 'build_failed', 'component_withheld', 'pcb_unread',
  'part_unmounted', 'part_misfit', 'part_proud', 'faceplate_misfit', 'parts_same_face', 'link_not_needed', 'assignment_gap', 'assignment_derived', 'key_no_group', 'cap_unknown_profile', 'socket_unknown', 'encoder_no_part', 'model_unloaded',
  'thumb_cluster_refused', 'act_refused', 'screw_blocked', 'foot_blocked', 'hole_uncut', 'part_failed', 'save_refused', 'save_warned', 'keymap_refused',
  'weight_pocket_omitted', 'wrist_rest_building', 'tenting_wedge_building', 'faceplate_unfinished', 'assign_ask', 'assign_refused', 'assign_moved', 'move_unheld',
]);
/** THE EXPORT RULE, a property of the kind: a kind listed here, standing in the bar on a half
 * being exported, blocks the export. Red kinds: key against key (`rest_intersection`), cap against case, a broken solid,
 * a thin wall, the baseplate's fit, walls that failed to build, any other stage that threw on the board's
 * geometry, a case part that failed its checks or whose model is not there and is withheld, a PCB board whose PCB file
 * could not be read (`pcb_unread`), a placed screw on a
 * socket or the PCB, a foot standing where it cannot, a hole that cuts nothing, a part left out of the plate or off its
 * panel (`part_failed`). Never blocking: the near-miss key gap (`clearance_deficit`), the walls' issues, the webbing throat (not a
 * collision kind). A kind not listed does not block: it is a caution, drawn aurora (`isCautionKind`). */
const EXPORT_BLOCKING_TYPES: ReadonlySet<ClearanceCollisionType> = new Set<ClearanceCollisionType>([
  'rest_intersection', 'cap_against_case', 'broken_solid', 'thin_wall', 'baseplate_fit', 'walls_failed', 'build_failed', 'component_withheld', 'pcb_unread',
  'screw_blocked', 'foot_blocked', 'hole_uncut', 'part_failed',
]);

/** The kinds of a part on a wall's lines, which the bar lists at the Hardware stage only: the part is hardware, drawn and
 * moved there, and before it the bar says nothing of it. */
const HARDWARE_STAGE_TYPES: ReadonlySet<ClearanceCollisionType> = new Set<ClearanceCollisionType>(['part_unmounted', 'part_misfit', 'part_proud']);

/** Whether a collision of this kind is listed at the Hardware stage only. */
export const isHardwareStageKind = (type: ClearanceCollisionType): boolean => HARDWARE_STAGE_TYPES.has(type);

/** Whether a collision of this kind stops an export of its half. */
export const blocksExport = (type: ClearanceCollisionType): boolean => EXPORT_BLOCKING_TYPES.has(type);

/** A move the stop held short (`move_held`: a key or part move, a screw slide), the pair it is held against and how far
 * apart they stand: a line of its own in the bar, never a collision, and it blocks no export. */
export const isHeldLine = (type: ClearanceCollisionType): boolean => type === 'move_held';

/** A failure of the half's finished case, not of a pair of keys. */
export const isCaseCollision = (type: ClearanceCollisionType): type is CaseCollisionType => CASE_COLLISION_TYPES.has(type);
/** THE BAR'S TIERS follow the export rule, nothing else: a kind that blocks an export is red (coral) and counted in
 * `totalErrors`; a kind that blocks nothing is a caution, drawn aurora and counted in `totalDeficits`. The held move
 * (`isHeldLine`) is a line of its own in amber. */
export const isCautionKind = (type: ClearanceCollisionType): boolean => !blocksExport(type);

/** What fixes a line, as data; the card draws the button for the fix the line carries. `undo` takes back the last step
 * (named on the button); `ask` is an act waiting for a yes, Go ahead or Cancel, with every key it renames (old id to
 * new) behind the line's info; `push_clear` slides the thumb cluster of `hand`, as it stands with its moves, along the
 * thumb's line until it clears every finger key (`pushClear.ts`), on a pair's line between a thumb key and a finger key
 * where the hand carries a saved thumb move; `ease_bar` moves the Fine Tune easing of Square the Top's `bar` one step
 * toward the bar's own place (`easeBarActionsOf`), on a line about that one bar; `none` is a line no act in the app
 * fixes (the 3D engine that did not load, a PCB file that could not be read), which carries no button, its kind's
 * included. A line that names a key or a part is focused through its key ids and part id, not here. */
export type LineFix =
  | { kind: 'none' }
  | { kind: 'undo' }
  | { kind: 'ask'; renames: ReadonlyArray<readonly [string, string]> }
  | { kind: 'push_clear'; hand: 'left' | 'right' }
  | { kind: 'ease_bar'; bar: SquareBarName };

/** One failure a half's finished case carries (`caseFailures.ts`), the store's form of a case collision: the line, and
 * the bodies it is between, keys and parts by the names the report lists them (lit by its colour; none for a failure of
 * the solid or the walls). */
export interface CaseFailure {
  kind: CaseCollisionType;
  message: string;
  keyIds: string[];
  /** What fixes the line, where its own differs from its kind's (`CASE_FIXES`). Absent: the kind's. */
  fix?: LineFix;
  /** The one part instance (its id; the line's half is its side) a part's line is about, so a click on the line selects it
   * where it has no drawn body (`collisionLinePick`). Absent on a line that names no part. */
  partId?: string;
  /** The Cutter hole (its id; the line's half is its side) a hole's line is about, so the hole's dot reads the line by
   * it. Absent on a line that names no Cutter hole. */
  holeId?: string;
  /** A cap strike's depth, mm. */
  depthMm?: number;
  /** The figure a caution's line measures (`CautionFigure`), where it measures one; an acceptance holds it there. */
  figure?: CautionFigure;
  /** What to do, where the line's own words differ from its kind's (`CASE_RECOMMENDATIONS`): a half's stage that failed
   * to build (`withheldStageLine`, `socketGlbFailureLine`). Absent: the kind's. */
  recommendation?: string;
}

export interface KeycapCollisionResult {
  keyIdA: string;
  keyIdB: string;
  labelA: string;
  labelB: string;
  side: 'left' | 'right';
  /** The place the card's side header reads in place of the half's name (`CraftWords.place`); absent on a keyboard's line. */
  placeName?: string;
  colA?: number;
  rowA?: number;
  colB?: number;
  rowB?: number;
  clearanceMm: number; // Positive if gap, negative if penetrating
  penetrationDepthMm: number; // Measured intersection overlap depth
  clearanceDeficitMm: number; // Deficit below 0.5mm threshold
  collisionType: ClearanceCollisionType;
  message: string;
  recommendation: string;
  /** What fixes the line (`CaseFailure.fix`); on a pair's line, only the Push clear (`withPushClearFixes`). */
  fix?: LineFix;
  /** Every body a case failure's line names, keys by id and parts by the name the report lists them (`keyIdA` and
   * `keyIdB` hold the first alone). Absent on a pair's line, whose two bodies are `keyIdA` and `keyIdB`. */
  bodyNames?: string[];
  /** The part instance a part's line is about (`CaseFailure.partId`), on the line's `side`. */
  partId?: string;
  /** The Cutter hole a hole's line is about (`CaseFailure.holeId`), on the line's `side`. */
  holeId?: string;
  /** The key of the pair the user added (the one to move), with the distance its `recommendation` asks for. */
  addedKeyId?: string;
  addedKeyMoveMm?: number;
  /** The figure the line measures where it is a caution that measures one (`CautionFigure`): the quantity that fell short
   * (a pair's box clearance, its plan gap, a part's), the figure a case caution carries (`CaseFailure.figure`). Every
   * `clearance_deficit` line carries one. Absent: the line is accepted by its words. */
  figure?: CautionFigure;
  /** The user accepted this caution at its figure (`acceptedCautions.ts`): listed, marked, counted apart, no key lit. */
  accepted?: true;
}

export interface ThinWebbingWarning {
  keyIdA: string;
  keyIdB: string;
  labelA: string;
  labelB: string;
  side: 'left' | 'right';
  throatThicknessMm: number;
  minRequiredMm: number; // SOCKET_WEB_MIN_MM
  deficitMm: number;
  bridgeType: 'column' | 'row' | 'corner' | 'tray_to_thumb';
  message: string;
  recommendation: string;
  /** The user accepted this web at its throat (`acceptedCautions.ts`): listed, marked, counted apart, no key lit. */
  accepted?: true;
}

/** The figure a caution measures, mm, and which way it reads worse: a web or a clearance is worse thinner (`less`). */
export interface CautionFigure {
  mm: number;
  worseWhen: 'less' | 'more';
  /** `plan_web`: the figure is a pair's plan gap between socket placeholders, not its keep-out boxes' clearance, so an
   * acceptance of one is never read against the other (`acceptedCautions.ts`). Absent: the line's own kind's figure. */
  quantity?: 'plan_web';
}

export interface ClearanceValidationReport {
  isValid: boolean;
  hasCollisions: boolean;
  /** Real penetrations only (`collidingKeyIds`, drawn red): the HUD's collision count. */
  totalErrors: number;
  /** Close-but-not-touching pairs (`deficitKeyIds`, drawn amber): counted apart from `totalErrors`. The cautions
   * standing: an accepted one is counted in `totalAccepted` alone. */
  totalDeficits: number;
  /** The thin webs standing (an accepted one is counted in `totalAccepted` alone). */
  totalWarnings: number;
  /** The accepted cautions, lines and webs, one each (`acceptedCautions.ts`); absent: none. */
  totalAccepted?: number;
  collisions: KeycapCollisionResult[];
  thinWebs: ThinWebbingWarning[];
  /** The moves the stop held short (`move_held`, `SelectionGizmo.stopLines.ts`), one line each while they stand: listed
   * apart, never counted in `totalErrors` or `totalDeficits`, never among `collisions`, never a cause of `isValid`
   * false or `hasCollisions`. Absent: none. */
  held?: KeycapCollisionResult[];
  /** Keys of `rest_intersection` pairs (real body penetrations), painted red. */
  collidingKeyIds: Set<string>;
  /** Keys of `clearance_deficit` pairs (close, not touching), and the bodies of a held move while they are lit
   * (`SelectionGizmo.stopLines.ts`), painted amber; disjoint from `collidingKeyIds`. */
  deficitKeyIds: Set<string>;
  thinWebKeyIds: Set<string>;
  summary: string;
  evaluatedPairsCount: number;
  executionTimeMs: number;
  /**
   * The pose's own lines, read off the nodes: one per half whose thumb cluster the -Y clearance step moved ("left:
   * thumb cluster moved 3.0 mm proximal to clear Super x B"), or that hit the 40mm cap without clearing
   * (`thumbClearance`); and one per extended column Edge Meet placed a key of at its turn limit (`atTurnLimit`).
   * Informational, not a collision.
   */
  poseNotes?: string[];
  /** The lines as the bar draws them, one card a fault (`barCards.ts`): a line and its twin on the other half one card.
   * Absent: a report made for no board's halves (a craft's), each line its own card. */
  cards?: BarCards;
}

/** One card of the bar: a line on one half, or a line and its twin on the other (the twin rule, `twinLineOf`), left
 * first, in one caution state (both accepted or neither). */
export interface BarLineCard<T extends KeycapCollisionResult | ThinWebbingWarning> {
  lines: readonly T[];
  /** The twin of a line drawn as a card of its own because the two are in two caution states (one accepted, the other
   * read worse than its acceptance): an Accept or an Un-accept of the card takes it too. */
  twin?: T;
}

/** The bar's cards: the key and case lines' and the socket throats'. */
export interface BarCards {
  collisions: BarLineCard<KeycapCollisionResult>[];
  thinWebs: BarLineCard<ThinWebbingWarning>[];
}

export interface ValidationEngineOptions {
  /**
   * The shown board's switches (`resolveRenderBoard`'s), whose flat seats (x, y, rotation) give each pair of
   * two stock keys (`KeyNode.stock`) its gap in the file: such a pair is held to the smaller of the buffer and that gap.
   * Absent: every pair takes the buffer.
   */
  fileSwitches?: ReadonlyArray<LykillSwitch>;
  switchType: SwitchType;
  keycapProfile: KeycapProfile;
  columnSpacing: number;
  rowSpacing: number;
  /**
   * The selected socket variant: the board's socket, over which each key's placeholder plan is resolved
   * (`keyPlaceholderPlan`, `pairwiseBodySolver.ts`).
   */
  socketVariant: string;
  /**
   * The stack-datum lift the collision check builds its bodies at: the switch spec's `glbModelOriginOffsetZMm` when
   * `useStandardPcb`, else 0, the same number the renderer mounts the switch group at and
   * `WellParams.capDatumLiftMm` feeds the row clearance solve. Absent means 0, a hand-wired stack on the node origin.
   */
  capDatumLiftMm?: number;
  /** A flat board has no plate webbing: the throat check is skipped. */
  isFlatBoard?: boolean;
  /** Each half's parts on its walls (the MCU, the TRRS), each on its mount as a keep-out body
   * (`partKeepOutBody`, named for its kind): a key's keep-out box that strikes one (`PART_KEY_CLEARANCE_MM`) is a collision
   * named in the bar. */
  partBodies?: Partial<Record<'left' | 'right', KeyBodyObb[]>>;
  /** A key's own room round its keep-out box, by its id (a craft's switch, set on the Part fit card): `sides` widens its
   * body and its cap on every side in plan, `below` lowers its bottom, `over` raises its top, mm. Absent for a key: its
   * box as built. */
  keyClearance?: Readonly<Record<string, KeyBoxClearance>>;
  /** The plate each key's socket is set in, by its id (a craft's panel): a pair set in two plates has no web between
   * them, so it is held by its keep-out boxes alone, never in plan. Absent: every key is in the one plate. */
  keyPlate?: Readonly<Record<string, string>>;
  /** How a craft's lines name things, handed by the craft; absent for a keyboard, whose lines read as they always have. */
  craftWords?: CraftWords;
  /** Build `PairwiseBodyCollisionReport.pairs`, every evaluated pair's separation; absent, `pairs` is empty. */
  collectPairs?: boolean;
}
