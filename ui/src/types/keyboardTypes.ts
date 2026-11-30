/**
 * Domain Type Definitions for Parametric Keyboards & Geometry Store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { ErgonomicMode } from '@/data/shapePresets';
import type { PoseStageRecord, WellPose } from './keyboardTypes.poseStages';
import type { FingerKey, HandKinematicsSolution } from '@/data/handKinematics';
import type { LykillKeyAdjustment, NeitherPlace } from './lykillBoard';
import type { OffPcbSwitchState } from './keyboardTypes.offPcbSwitches';
import type { RowColumnGapOffsets } from './keyboardTypes.rowColumnGap';
import type { BoardHalvesState } from './keyboardTypes.boardHalves';
import type { PartHalves, PartSeatState } from './keyboardTypes.partSeat';
import type { PcbHoleState } from './keyboardTypes.pcbHoles';
import type { MarkupState } from './keyboardTypes.markup';
import type { AssignmentEditState } from './keyboardTypes.assignmentEdits';
import type { PoseDefaultsActions } from './keyboardTypes.poseDefaults';
import type { ArcOffsetDeg, TipOffsets, TipTarget } from './lykillSkra';
import type { KeymapEditState } from './keyboardTypes.keymapEdit';
import type { NudgeAim, SelectionGroupPoses, SelectionSetState } from './keyboardTypes.selectionSet';
import type { BoardThumbShapeState, ThumbClusterSettingState, ThumbMovesByBoard, ThumbNodeOrdinal, ThumbPlacementState } from './keyboardTypes.thumbPlacement';
import type { FastenerModeState } from './keyboardTypes.fastenerMode';
import type { FeetState } from './keyboardTypes.feet';
import type { HolesState } from './keyboardTypes.holes';
import type { WristRestEdgeStyle, WristRestPose, WristRestSelectionState } from './keyboardTypes.wristRest';
import type { TextureId } from './keyboardTypes.texture';
import type { HotkeyOverrides } from './keyboardTypes.hotkeys';
export type { FastenerMode } from './keyboardTypes.fastenerMode';
// The profile in hand's store fields live in their own family sidecar.
import type { SkraState } from './keyboardTypes.skra';
import type { HandSetCopiesState } from './keyboardTypes.handSetCopies';
// The fingertip dots' store fields.
import type { TipDotsState } from './keyboardTypes.tipDots';
// The catalog enums live in a family sidecar and are re-exported below for the importers that take them from this
// file; the body here uses most of them too, so they are imported as well.
import type {
  SwitchType,
  SocketVariant,
  LedOrientation,
  KeycapProfile,
  BorderEditTarget,
} from './keyboardTypes.catalogEnums';
import { type HandSizePreset, type HandBiometrics, type RestingTipOverrides } from './keyboardTypes.handBiometrics';
import type { KeyboardSnapshotKey } from './keyboardTypes.snapshotKeys';
import type { BorderSide, FastenerPoint, FastenerSet, FlatEditsState } from './keyboardTypes.flatEdits';
import type { SculptedEditsStoreActions, SculptedEditsStoreFields, SculptedFlangeStoreFields } from './keyboardTypes.sculptedEdits';
import type { HandTent } from './keyboardTypes.handTent';
import type { KeyOverride } from './keyboardTypes.keyOverride';
import type { ThumbSwitchDelta } from './keyboardTypes.thumbDeltas';
import type { AnatomicalColumnType, ExtendedColumnCode } from './keyboardTypes.anatomicalColumn';
import type { ShellRimStoreFields } from './keyboardTypes.shellRim';
import type { LykillWelledHeight } from './lykillBoard.welledLayout';

export type {
  SwitchType,
  SocketVariant,
  SocketVariantOption,
  KeycapProfile,
  BorderEditTarget,
} from './keyboardTypes.catalogEnums';

export interface KeyNode extends ThumbNodeOrdinal {
  keyId: string;
  /** The key's pose after each named stage of the pose (`POSE_STAGES`), written by the pose only; a
   * stage that left the key where it was is absent. The `extendedTurn` entry's reading is an Edge Meet key's meeting
   * edge against its row's parent key (`ExtendedMeetReading`); a walk that ran out of its search says so on its stage,
   * and the collisions bar names it (`poseLimitsOf`). The plate
   * check's `--trace` and the `[ POSE ]` entry print it. Absent on a flat board's key. */
  poseTrace?: PoseStageRecord;
  position: [number, number, number];
  rotation: [number, number, number]; // [Euler X, Euler Y, Euler Z in radians]
  /** THE HAND'S ANCHOR, on every key of a hand the well poses: the thumb cluster's default placement (no saved move),
   * which the hand's neither keys and parts ride (`boardWellPose.neitherPlace.ts`, `halfAnchorOf`). `hand` is the hand
   * whose anchor it is; `untented` its pose in the half's frame before the tents, `drawn` with them laid on, both as the
   * half is drawn (its board height in). In the terms of `position` and `rotation`. Absent off the well. */
  handAnchor?: { hand: 'left' | 'right'; untented: WellPose; drawn: WellPose };
  label: string;
  isThumb: boolean;
  side: 'left' | 'right';
  unitWidth: number;
  col?: number;
  row?: number;
  isTrackball?: boolean;
  anatomicalCol?: AnatomicalColumnType;
  /** On every key of a hand the Ergonomics tent turned, that turn, half frame, mm; absent
   * at tent 0 and on a stored pose. The sculpted plate is built in the hand's frame and turned back by it. */
  handTent?: HandTent;
  /** The turn about board Y the pose actually gave this key's rotation, radians, when it is not `handTent`'s:
   * an upright ("neither") key's counter-turn of the half's tent, 0 when the half has none (`uprightTurnAboutYRad`).
   * Absent: `handTent`'s. A key's frame reads it (`shownKeyFramesOf`); `handTent` stays the half's, one per half. */
  poseTurnAboutYRad?: number;
  /** A finger key's place in its hand's matrix, from the board's assignment (given where its hand is posed,
   * `withMatrixCells`); absent on a thumb, on a "neither" key and on a board with no assignment. */
  matrixCell?: KeyMatrixCell;
  /** The fingertip dot this key carries (`TipOffsets`): a posed hand's home key of each finger column, and its primary
   * thumb on a well. The dot is drawn at the key as it stands. */
  tipDot?: TipTarget;
  /** Set on a key the user added (an off-PCB switch), absent on every key the board declares. The thumb
   * cluster's height drop and clearance push read only the keys without it: an add never moves the keys that are there. */
  userAdded?: true;
  /** Set on a welled key of a board with a welled layout whose seat list has no seat for it (a switch added
   * in flat after the first save): it is posed from its flat seat. The pose readout tags it `unseated`. */
  unseated?: true;
  /** Set on a loaded board's key sitting exactly where its file puts it (no override, no thumb delta, not
   * user-added, not a swapped-in cluster key); absent on a procedural key. The pair check holds two stock keys to their
   * gap in the file (`pairwiseBodySolver.ts`). Nothing else reads it. */
  stock?: true;
  /** A key of a Prebuilt board (a stored pose): its FULL pose is the file's, never the engine's,
   * so a pair of two such keys is held to its gap as posed in plan (the dactyl 5x6's L_M0C3 / L_M0C4 read a
   * 0.003 mm plan overlap against a flat-seat file gap). Stamped in `KeyboardCanvas.keyNodes.ts`. */
  storedPose?: true;
}

/** A finger key's place in its hand's matrix: the hand, the finger column, and the row counted from that
 * column's home key (0, the key the assignment names, on the board or deleted), as the pose counts rows. Never the
 * matrix `col` / `row` (the matrix's). Where no key of the column is its home key (a column made only of added
 * keys, or one whose home key the user moved to another finger) the row is counted from the home datum the pose
 * gives the column, and row 0 may hold no key. */
interface KeyMatrixCell {
  hand: 'left' | 'right';
  column: AnatomicalColumnType;
  rowFromHome: number;
}

export type ViewportMode = '3d' | 'thickness';
export type TopologyMode = 'pcb' | 'custom';
export type FormFactor = 'split' | 'unibody' | 'macropad' | 'gamepad';
type HardwareCategory = 'pcb' | 'custom';

/**
 * How a flat half keeps its screw bosses clear of the PCB, a board-level
 * choice:
 *   - `'grow'` (the default): the whole outline grows evenly. The PCB Margin has a floor per screw
 *     (`pcbMarginMinFor`, `flat/flatEdits/flatEdits.caseStack.ts`) at which every boss clears the PCB, so
 *     the exterior walls stay flat;
 *   - `'bump'`: the wall steps out locally at each screw that needs it (`flatEdits.pcbClearance.ts`).
 * The step stays the builder's fallback in both: it catches what the floor does not see (the other half's
 * PCB mirrored, a wall-bottom edit).
 */
export type ScrewPerimeterMode = 'grow' | 'bump';

/**
 * The studio's tabs: the six of the row (`matrix`, `craft`, `plate`, `case`, `baseplate`, `production`). The Edit
 * menu is no tab; it shows in the panel's place while `editMenuOpen` is set.
 */
export type StudioTabId =
  | 'matrix'
  | 'craft'
  | 'plate'
  | 'case'
  | 'baseplate'
  | 'production';

/**
 * Where Matrix's drill-down stands, its breadcrumb: `top` (PCB or Custom), `pcb` (the PCB boards), `custom` (the
 * Hand, Flat or Welled) and `well`, Custom's Flat or Welled level, which is the key well mode (`ergonomicMode`)
 * itself: the crumb reads the mode, so the two never disagree, an undo of the mode included.
 */
export type MatrixLevel = 'top' | 'pcb' | 'custom' | 'well';

/** Where a Matrix button or crumb leads: a level, with the well level named by its mode. */
export type MatrixDestination = 'top' | 'pcb' | 'custom' | 'flat' | 'welled';

/** The two views of a custom board level: the board's own cards, or its thumb's. */
export type MatrixLevelTab = 'board' | 'thumb';

/** `layer`: the selected key's whole layer (the matrix for a matrix key, the thumb cluster for a thumb key). */
export type SelectionScope = 'key' | 'column' | 'row' | 'layer';
export type TransformTool = 'select' | 'translate' | 'rotate';
export type { StepKeyAct, HotkeyRowId, HotkeyBindId, KeyChord, HotkeyOverrides } from './keyboardTypes.hotkeys';

export type PlateEdgeStyle = 'square' | 'fillet' | 'chamfer';
type FastenerSize = 'M2' | 'M2.5' | 'M3';

// No verified manufacturer standard exists for M1.4 and M1.6 (`data/hardwareCatalog.ts`, confidence 'estimated'):
// they are fine-tune sizes, not presets with the confidence of M2, M2.5 and M3.
export type PcbMountDestination = 'faceplate' | 'baseplate';
/** One undo step: the store fields in `keyboardTypes.snapshotKeys.ts`'s key lists, and nothing else. A field
 * joins the history by joining a list there. */
export type KeyboardSnapshot = Pick<KeyboardState, KeyboardSnapshotKey>;

export interface KeyboardState extends OffPcbSwitchState, RowColumnGapOffsets, BoardHalvesState, SelectionSetState, ThumbPlacementState, ThumbClusterSettingState, BoardThumbShapeState, SkraState, HandSetCopiesState, FlatEditsState, SculptedFlangeStoreFields, SculptedEditsStoreFields, SculptedEditsStoreActions, ShellRimStoreFields, FastenerModeState, FeetState, HolesState, WristRestSelectionState, PartSeatState, PcbHoleState, MarkupState, AssignmentEditState, PoseDefaultsActions, KeymapEditState, TipDotsState {
  /** The welled boards' stored heights by board id (`LykillWelledHeight`): written by each half's build when it solves
   * one, read by the next over the board file's own (`welled.height`), saved with the project for the open board and
   * into the board file by a studio save. Not in undo: a solve is not an edit. */
  welledHeightsByBoard: Record<string, LykillWelledHeight>;
  // Presets & Architecture
  isInitialized: boolean;
  activeStudioTab: StudioTabId;
  /** The Edit menu shows in the left panel in place of the active tab's, with no tab lit: set by a selection in the
   * viewport and by the edit bar's button, cleared by picking a tab. */
  editMenuOpen: boolean;
  /** The Assign panel shows in the Edit menu's place (it is a leaf of the menu, so it is open only with the menu):
   * set by Homing, cleared by the "edit" crumb and by whatever closes the menu. */
  assignOpen: boolean;
  /** The Edit menu's Ergonomics card is open (its header's switch). Held for the session: the menu closing, a
   * selection or a board change leave it as it is. */
  ergonomicsCardShown: boolean;
  /** Matrix's level, kept across tab changes: set by the drill-down and by every board open (the opened board's kind). */
  matrixLevel: MatrixLevel;
  /** Board or Thumb on the well level; Board when another level is left for it. */
  matrixLevelTab: MatrixLevelTab;
  topologyMode: TopologyMode;
  /** The last PCB-tier / layout-tier board opened: what a board level opens on entry when the open board is not in its list. */
  lastPcbBoardId: string | null;
  lastCustomBoardId: string | null;
  /** The board the launch drew (`openLaunchBoard`), or null once another board is opened or a project loads. */
  launchBoardId: string | null;
  formFactor: FormFactor;
  hardwareCategory: HardwareCategory;
  isCustomErgoUnlocked: boolean;
  useStandardPcb: boolean;
  isSplit: boolean;
  viewportMode: ViewportMode;
  splitDistance: number;
  splitAngle: number;

  // The loaded board's key counts (`buildBoardFactsState`, one half's switches).
  columnCount: number;
  rowCount: number;
  thumbKeyCount: number;
  columnSpacing: number;
  rowSpacing: number;

  hasTrackball: boolean;

  // Hardware Standards
  switchType: SwitchType;
  defaultKeycapProfile: KeycapProfile;
  /** Scale a layout board to the chosen switch's pitch; off, a switch change moves no key. */
  remapToSwitchPitch: boolean;
  socketVariant: SocketVariant;
  ledOrientation?: LedOrientation;
  plateEdgeStyle: PlateEdgeStyle;
  /** The flat engine's Plate Z Offset: mm over the canonical socket collar Z (board-derived), 0 = none. The board
   * file's own (`flat.boardHeight`), read at its load (`keyboardStore.boardHeight.ts`). */
  plateZDelta: number;
  /** The sculpted engine's Board Height as a raise over the board's least height (`sculptedShell.height.ts`), mm, 0 =
   * none. The board file's own (`welled.boardHeight`), read at its load (`keyboardStore.boardHeight.ts`). */
  boardHeightRaiseMm: number;

  // Case & Walls
  wallThicknessMm: number;
  /**
   * The flat plate's rim: the plate left between a socket collar and the wall's INNER face.
   * The derived outline is the wall's outer face, so a collar stands
   * `plateRimMm + wallThicknessMm` inside it. 3.0 mm by decision: deliberately not the sculpted
   * engine's 6 mm flare.
   */
  plateRimMm: number;
  pcbToleranceMarginMm: number;
  /** How the flat outline keeps the screw bosses clear of the PCB: the whole
   * outline grows (`'grow'`, the default; the PCB Margin's floor) or the wall bumps out at each screw. */
  screwPerimeterMode: ScrewPerimeterMode;
  underPcbClearanceMm: number;
  baseplateThicknessMm: number;
  draftAngle: number;
  tentingAngle: number;
  tiltAngle: number;
  /** The tenting wedge's floor: the ring's thickness at its thinnest point, mm; the legs raise it (`tentRingFloorMm`). */
  wedgeFloorMm: number;
  minCavityHeightMm: number;

  // Border Sculpting & Interactive Lofter Gizmo
  borderEditTarget: BorderEditTarget;
  borderDotCount: number;
  selectedBorderDotIndex: number | null;
  // The plate perimeter and the walls' bottom loop are derived (`flat/flatOutline`, the wall builder);
  // a user's edits are offsets from them (`plateLoopEdits{Side}`, `wallBottomEdits{Side}`,
  // `FlatEditsState`).
  /**
   * Which halves an edit acts on: the header's Left Half / Both Halves / Right Half, the
   * one control. Dot and screw edits and every mirrored move or add read it;
   * the viewport lights the half it names. Never hides a half. A one-body board is Left whatever it holds.
   * Session state: not saved with a project, and a load takes the default, Both.
   */
  activeBorderSide: BorderSide;
  /**
   * The part the picker has just added, standing ghosted at its landing point until it is placed: an Alt drag places
   * it, and a click away sets it at its landing point (`partPicker.add.ts`); `spaced` holds the add's spacing for that click
   * (a part on a footprint takes none). Session state: not saved, not in the undo snapshot.
   */
  ghostPart: { id: string; side: 'left' | 'right'; halves: PartHalves; spaced: boolean } | null;

  // 3D Viewport Visibility Toggles (HUD 7-Layer System)
  /** The wrist rest exists (the add-ons control; saved). The build and the exports read it. */
  wristRestEnabled: boolean;
  /** The viewport's Rest layer, drawn only while `wristRestEnabled`. Visibility, never existence. */
  showWristRest: boolean;
  showTentingWedge: boolean;
  showKeycaps: boolean;
  showPlate: boolean; // Face / Top switch plate
  showWalls: boolean; // Outer perimeter sidewalls
  showBase: boolean; // Bottom baseplate lid
  showSwitches: boolean; // Switch housings and stems
  showPCB: boolean; // FR4 substrate and sockets
  showHardware: boolean; // The case's bumpons and tripod boss (never a part)
  /** The HUD's Parts layer: the bodies of the parts of the catalog's Parts chip (`partLayerOf`: buttons, power
   * switches, rotary parts, the joystick) are drawn; off hides the bodies alone, never a mount, a socket or the case. On
   * by default. */
  showParts: boolean;
  /** The HUD's HAT layer: the bodies of the PCB add-ons (the microcontrollers, TRRS, USB-C), as `showParts`. */
  showHat: boolean;
  /** The HUD's SBC layer: the bodies of the single-board computers, as `showParts`. */
  showSbc: boolean;

  /**
   * Flat, or ergonomic. That is the whole choice.
   *
   * Independent of which board is active (the board store's `activeBoardId`), per renderer contract Section 1:
   * shape "is never inferable from board identity". The same board renders flat or bowled
   * depending only on this. All curvature values live in the Ergonomics tab;
   * tenting is separate again and is not an ergonomic parameter.
   */
  ergonomicMode: ErgonomicMode;
  /**
   * The Hand Pose on a flat board (the Flat level's Hand Pose switch), off by default. Off, a flat board is left as
   * its file draws it: nothing of the hand's pose runs on it. On, the hand staggers its columns in plan and ladders its
   * thumb cluster off the file's own placement. A welled board is posed whatever it says. The project's, never the
   * board file's.
   */
  flatHandPose: boolean;
  pcbMountDestination: PcbMountDestination;

  // The texture each piece wears (`keyboardTypes.texture.ts`); the wedge follows the case's while it holds none.
  caseMaterial: TextureId;
  plateMaterial: TextureId;
  baseplateMaterial: TextureId;
  tentingWedgeTexture?: TextureId;

  // Baseplate, Fasteners & Mounting Bay (the joint's mode: `FastenerModeState`)
  fastenerSize: FastenerSize;
  isEditingFasteners: boolean;
  selectedFastenerIndex: number | null;
  hasTripodMount: boolean;
  hasRubberFeet: boolean;

  // Fastener & Mount Parametric Tolerances (Zero-Hardcoding Invariant)
  bumponDiameterMm?: number;
  bumponDepthMm?: number;

  // Ergonomic Wrist Rest & Biometrics
  wristRestDepthMm: number;
  wristRestWidthMm: number;
  wristRestFrontHeightMm: number;
  /** The height the Slope rises to at the rest's depth; unset, the rest's back stands as high as the case's front. */
  wristRestRearHeightMm?: number;
  wristRestCupDepthMm: number;
  wristRestCupWidthMm: number;
  wristRestCupOffsetMm: number;
  wristRestCrestHeightMm: number;
  wristRestWaterfallStartPercent: number;
  wristRestRubberFeet: boolean;
  /** The top's three profiles, each measured from the user's edge, any combination on: the Slope (the rear height over
   * the front), the Wave and the Cup. None on is a flat top at the front height. */
  wristRestSlopeEnabled: boolean;
  wristRestWaveEnabled: boolean;
  wristRestCupEnabled: boolean;
  wristRestEdgeStyle: WristRestEdgeStyle;
  wristRestEdgeRadiusMm: number;
  /** The underside vault: a half-ellipse cut from below across the depth, run along the width; its width and height
   * each a percentage of the largest the rest allows. */
  wristRestVaultEnabled: boolean;
  wristRestVaultWidthPct: number;
  wristRestVaultHeightPct: number;
  /** The weight pockets: four closed cylinders inside the rest over its corners, for weights dropped in at a print
   * pause; the diameter a percentage of the largest the corner's solid holds. */
  wristRestWeightsEnabled: boolean;
  wristRestWeightsDiameterPct: number;
  /** Where the rest stands (`WristRestPose`); unset is no pose: the rest where the case puts it. */
  wristRestPose?: WristRestPose;
  /** A one-body board builds two rests, a mirrored pair on the one pose, in place of one; unset is one. Split boards
   * ignore it: each half has its own rest. */
  wristRestTwoRests?: boolean;
  wristRestMaterial: TextureId;
  handSizePreset: HandSizePreset;
  biometrics: HandBiometrics;
  handKinematics?: HandKinematicsSolution;
  /**
   * The user's detailed per-finger resting-tip
   * overrides. Undefined (or a finger absent from it) means "derived" -- the preset's
   * resting tip (rescaled by the current `biometrics`) or, for an unmeasured preset /
   * custom biometrics, the FK-chain derivation. A preset switch (`setHandSizePreset`)
   * does NOT clear this: an override records a fact about the user's actual hand (a
   * shortened or missing digit), which does not change when a different preset is
   * chosen for the fingers with no override; every
   * finger WITHOUT an override re-derives from the newly selected preset.
   */
  restingTipOverrides?: RestingTipOverrides;
  hRef: number;
  /**
   * The Disparity section's switch, default off, persisted. Off, the pose reads the neutral scales (height 0.5, stagger 1.0)
   * whatever the sliders hold (`effectiveDisparity`); on, the two scales as set.
   */
  disparityOn: boolean;
  /**
   * 0..1, default 0.5, persisted. Scales
   * every finger's effective resting-tip HEIGHT (Z) before well placement --
   * never X or Y. 1.0 = full resting height (a column requires the finger to
   * lift back to its resting height to reach it); 0.5 = every finger works in
   * flexion. User preference, not a model correction.
   */
  heightDisparityScale: number;
  /**
   * 0..1, default 1.0, persisted. The setback twin of
   * `heightDisparityScale`: scales every finger's resting-tip SETBACK (Y, the
   * column stagger) before well placement. 1.0 = the finger's full measured
   * setback behind the middle finger; 0.5 = half of it.
   */
  staggerDisparityScale: number;
  /**
   * Each finger's arc offset (`ArcOffsetDeg`: a near and a far figure), degrees per row, -10 to +10 in whole degrees,
   * default all 0, persisted (the person's, saved in the skra): every row step of that finger's columns beyond the home
   * key turns this much more toward the hand, never below a flat column, the home key fixed; a step toward the typist
   * takes the near figure, a step away the far one (`boardWellPose.rows.ts`). An extended column takes its finger's.
   */
  fingerArcOffsetDeg: Record<FingerKey, ArcOffsetDeg>;
  /**
   * Each finger's column splay, half degrees, -10 to +10, default all 0, persisted (the person's, saved in the skra):
   * the whole column yawed about its home key's up axis in the hand's frame before the tent, positive turning its far
   * end away from the pointer side, the home key standing (`columnSplayDeg`). An extended column takes its finger's.
   */
  fingerSplayDeg: Record<FingerKey, number>;
  /**
   * An unlinked extended column's own splay in place of its finger's, by column code, default none, persisted (saved
   * in the skra). A column with no entry, or linked (`tipOffsets.extended`), takes its finger's (`columnSplayDeg`).
   */
  extendedSplayDeg: Partial<Record<ExtendedColumnCode, number>>;
  /**
   * The person's tip offsets (saved in the skra), persisted, default none: each finger column turned about its knuckle
   * by its setback, lifted by its height and moved by its spread (the columns beyond pushed clear), an extended column
   * by its finger's while linked; the thumb cluster's anchor moved by the thumb's (`boardWellPose.tipOffset.ts`). The
   * fingertip dots write it (`withTipOffset`, `withTipLink`).
   */
  tipOffsets: TipOffsets;

  // Per-Key Overrides & Selection Hierarchy
  selectedKeyId: string | null;
  selectionScope: SelectionScope;
  transformTool: TransformTool;
  stepTickTranslation: number;
  stepTickRotation: number;
  /** QWERTY's step keys on the home-row cluster instead of W A S D (the Options menu's Fix WASD). */
  fixWasd: boolean;
  /** The one override map of the hotkey table: a row's own key and chord, over its default (`viewport/hotkeyBindings.ts`). */
  hotkeyOverrides: HotkeyOverrides;
  /**
   * The layout the user types on, chosen in the Options menu (`data/layouts/layouts.userChoice.ts`): the step keys
   * read through it. `null` is the board's, the shown keymap's layout. Saved with the project, never in a board file.
   */
  userKeyboardLayout: string | null;
  keyOverrides: Record<string, KeyOverride>;
  /**
   * The loaded board's curved key adjustments (`LykillBoard.adjustments.keyOverrides`): the pose's input
   * only. The curved view lays them under `keyOverrides`; the flat layout never reads them.
   */
  boardCurvedAdjustments: Record<string, LykillKeyAdjustment>;
  /**
   * The loaded board's Hand Pose key moves (`LykillBoard.handPoseMoves`): the flat plan pose's input only. The flat
   * engine with the Hand Pose on lays them under each key's own `handMove`; the welled pose never reads them.
   */
  boardHandPoseMoves: Record<string, LykillKeyAdjustment>;
  /**
   * The loaded board's welled thumb moves (`LykillWelledLayout.thumb`), by board id, one set per board: the pose's
   * input only. The pose lays the user's `thumbSwitchDeltas` over them (`posedThumbDeltasOf`); the flat layout never reads them.
   */
  boardThumbMoves: ThumbMovesByBoard;
  /**
   * The neither places the session wrote, by board id and key id (`NeitherPlace`: the key's place on its hand's anchor,
   * untented, its own move left out): a key made neither in the app takes its place at the act
   * (`assignStore.neitherPlace.ts`), so it rides the anchor from then on and never reads the finger keys again. The
   * pose lays them over the file's (`KeyboardCanvas.keyNodes.ts`); a Save writes them into the file and the board's
   * entry leaves the session.
   */
  neitherPlacesByBoard: Record<string, Record<string, NeitherPlace>>;

  // Temporal Snapshot History Stack
  past: KeyboardSnapshot[];
  future: KeyboardSnapshot[];

  // Actions
  pushSnapshot: () => void;
  undo: () => void;
  redo: () => void;

  /** Open a board: names it in the board store and applies its facts once the file loads. Takes a **board** id, never a preset or shape id. */
  setActiveBoardId: (boardId: string) => void;
  /** The launch's board open (`keyboardStore.launch.ts`), of a board the Welled level lists: the board opened
   * welded, with the case and the faceplate in `texture`, the walls stage built and Matrix left at its top level. */
  openLaunchBoard: (boardId: string, texture: TextureId) => void;
  /** Switch between flat and ergonomic. Does not change which board is loaded. */
  setErgonomicMode: (mode: ErgonomicMode) => void;
  setCustomErgoUnlocked: (unlocked: boolean) => void;
  setViewportMode: (mode: ViewportMode) => void;
  /** Show a tab's panel; the Edit menu, when open, closes and Assign with it. */
  setActiveStudioTab: (tab: StudioTabId) => void;
  openEditMenu: () => void;
  /** Close the Edit menu and Assign with it. */
  closeEditMenu: () => void;
  /** Shows or hides the Edit menu's Ergonomics card. */
  setErgonomicsCardShown: (shown: boolean) => void;
  /** Show the Assign panel in the Edit menu's place, opening the menu if it is closed. */
  openAssign: () => void;
  /** Drop Assign and show the Edit menu. */
  closeAssign: () => void;
  /** Go to a Matrix level, as its button or crumb does: PCB, Flat and Welled set their mode and, when the open board
   * is not in their list, open their entry board. */
  enterMatrixLevel: (destination: MatrixDestination) => void;
  setMatrixLevelTab: (tab: MatrixLevelTab) => void;
  setTopologyMode: (mode: TopologyMode) => void;
  updateParams: (params: Partial<KeyboardState>) => void;
  setSelectedKey: (keyId: string | null) => void;
  setSelectionScope: (scope: SelectionScope) => void;
  setTransformTool: (tool: TransformTool) => void;
  setStepTickTranslation: (tick: number) => void;
  setStepTickRotation: (tick: number) => void;
  resetKeyOverride: (keyId: string) => void;
  resetKeyOverrides: (keyIds: readonly string[]) => void;
  /** One move field of each key (and, under Both, its twin) back to zero: its override's, a thumb switch's delta's. */
  resetKeyOverrideAxis: (keyIds: readonly string[], field: keyof ThumbSwitchDelta) => void;
  snapSelectedToSurface: () => void;
  addKeyAtSelection: (dx?: number, dy?: number) => void;
  /** The Del key's Delete: by the scope (a row or column scope removes the key's whole row or column). */
  removeSelectedKey: () => void;
  /** The right-click menu's Delete: exactly the selected keys (their twins under Both) and parts, one undo step. */
  removeSelectionMembers: () => void;
  /** `aim` (the nudge card's frame selector) reads `delta` in world or part axes; without it, the half's. */
  translateSelection: (delta: [number, number, number], aim?: NudgeAim) => void;
  /** `poses` places the keys so that two or more turn as one group about their centre (`SelectionGroupPoses`);
   * `aim` as in `translateSelection`. */
  rotateSelection: (deltaRad: [number, number, number], poses?: SelectionGroupPoses, aim?: NudgeAim) => void;

  // Visibility Toggles
  /** Add-ons control: flips `wristRestEnabled`; enabling also shows the rest. */
  toggleWristRestEnabled: () => void;
  /** HUD Rest layer: flips `showWristRest`; does nothing while the rest is not enabled. */
  toggleWristRestVisibility: () => void;
  toggleTentingWedge: () => void;
  /** HUD Parts layer: flips `showParts`. */
  toggleParts: () => void;
  /** HUD HAT layer: flips `showHat`. */
  toggleHat: () => void;
  /** HUD SBC layer: flips `showSbc`. */
  toggleSbc: () => void;

  // Case, Tenting & Cavity Actions
  setWallThicknessMm: (thickness: number) => void;
  setUnderPcbClearanceMm: (clearanceMm: number) => void;

  // Atomic Key / Row / Column Modifiers
  removeKey: (keyId?: string) => void;
  removeRow: () => void;
  removeColumn: () => void;
  // Biometrics Actions
  setHandSizePreset: (preset: HandSizePreset) => void;
  /** Applies the profile `id` (a preset or a personal skra), its facts and its set preferences, in one undo step. */
  pickSkra: (id: string) => void;

  /** Open a PCB-tier board in PCB mode (the PCB level's dropdown). */
  selectPcbBoard: (pcbId: string) => void;
  toggleLayerVisibility: (layer: 'keys' | 'face' | 'walls' | 'base' | 'switches' | 'pcb' | 'hardware') => void;
  soloLayerVisibility: (layer: 'keys' | 'face' | 'walls' | 'base' | 'switches' | 'pcb' | 'hardware' | 'wrist_rest' | 'tenting') => void;
  setPcbMountDestination: (destination: PcbMountDestination) => void;
  setLedOrientation?: (orientation: LedOrientation) => void;
  /** Writes a project's fields; `boardId` is the board the project was saved on (null: none), named in the board store first. */
  hydrateState: (restored: Partial<KeyboardState>, boardId: string | null) => void;

  // Border Sculpting Actions
  setBorderEditTarget: (target: BorderEditTarget) => void;
  setBorderDotCount: (count: number) => void;
  setSelectedBorderDotIndex: (idx: number | null) => void;
  setActiveBorderSide: (side: BorderSide) => void;
  resetBorderContour: (target: 'faceplate' | 'wall_bottom', side?: BorderSide) => void;

  // Fastener Actions
  setIsEditingFasteners: (editing: boolean, target?: FastenerSet) => void;
  setSelectedFastenerIndex: (index: number | null) => void;
  updateFastenerPosition: (index: number, pos: { x: number; y: number }, side?: 'left' | 'right', seed?: FastenerPoint[], target?: FastenerSet) => void;
  resetFastenerPositions: (side?: BorderSide, target?: FastenerSet) => void;
}
