/**
 * The keyboard store's initial data fields: what a cold start holds.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { DEFAULT_ERGONOMIC_MODE } from '@/data/shapePresets';
import { defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import type { KeyboardState } from '@/types/keyboardTypes';
import { NO_PLACEMENT } from '@/data/wallPartKinds';
import { HAND_SIZE_PRESETS } from '@/data/handBiometrics';
import { loadSkra } from '@/data/skraLoader';
import { resolveEffectiveBiometrics } from '@/data/handBiometrics.layering';
import { solveHandKinematicsFromBiometrics } from '@/data/handKinematics';
import { HREF_DEFAULT_MM } from '@/data/handKinematics/handKinematics.fingerRow';
import { skraPickFields } from '@/stores/keyboardStore/keyboardStore.biometricActions';
import {
  THUMB_ROW_STEP_MM_DEFAULT,
} from '@/components/viewport/boardWellPose/boardWellPose.thumb';
import { ERGONOMICS_TENT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.tent';
import { NO_ARC_OFFSETS, NO_SPLAYS, NO_TIP_OFFSETS } from '@/components/viewport/boardWellPose/boardWellPose.tipOffset';
import { NEUTRAL_HEIGHT_DISPARITY_SCALE, NEUTRAL_STAGGER_DISPARITY_SCALE } from '@/components/viewport/boardWellPose/boardWellPose.disparity';
import { DEFAULT_SCULPTED_EDITS_STORE_FIELDS, DEFAULT_SCULPTED_FLANGE_STORE_FIELDS } from '@/components/viewport/sculpted/sculptedEdits';
import { DEFAULT_SHELL_RIM_STORE_FIELDS } from '@/components/viewport/shell/shellRim/shellRim.taper';
import { pcbMarginDefaultFor, underPcbClearanceMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { CASE_BASEPLATE_THICKNESS_MM } from '@/data/baseplateStack';
import { DEFAULT_MAGNET_SIZE, resolveBumponCut } from '@/data/hardwareCatalog';
import { PCB_ENCODER_SOCKET } from '@/data/encoderRegistry';

/** The default board's PCB stack: M2 heat-set at the catalog's bore, MX with the MX socket, the PCB mounted to the
 * faceplate, a 3 degree draft, the case's baseplate, the feet on and no legs. */
const DEFAULT_PCB_STACK = {
  faceplateScrewSize: 'M2', baseplateScrewSize: 'M2', baseplateScrewHeadStyle: 'counterbored', baseplateThicknessMm: CASE_BASEPLATE_THICKNESS_MM,
  insertBoreToleranceMm: undefined,
  switchType: 'MX', socketVariant: 'mx_inset_all', draftAngle: 3.0, pcbMountDestination: 'faceplate', baseplateFastenerMode: 'screws',
  hiddenFaceplateScrews: false, hasRubberFeet: true, legsEnabled: false,
} as const;

/** The height floor of the default board: its PCB stack, a PCB rendered. */
const DEFAULT_UNDER_PCB_CLEARANCE_MM = underPcbClearanceMinFor({ ...DEFAULT_PCB_STACK, hasPcb: true });

/** `Omit` that takes only keys of the type, so the list below names nothing the type lacks. */
type OmitKnown<T, K extends keyof T> = Omit<T, K>;

/** The store's data fields: every `KeyboardState` member except the actions. */
export type InitialStateFields = OmitKnown<
  KeyboardState,
  | 'pushSnapshot'
  | 'undo'
  | 'redo'
  | 'setActiveBoardId'
  | 'openLaunchBoard'
  | 'setErgonomicMode'
  | 'setCustomErgoUnlocked'
  | 'setViewportMode'
  | 'setActiveStudioTab'
  | 'openEditMenu'
  | 'closeEditMenu'
  | 'setErgonomicsCardShown'
  | 'openAssign'
  | 'closeAssign'
  | 'setAssignmentEdit'
  | 'enterMatrixLevel'
  | 'setMatrixLevelTab'
  | 'setTopologyMode'
  | 'setBoardHalves'
  | 'selectPart'
  | 'selectZone'
  | 'addPart'
  | 'replacePart'
  | 'removePart'
  | 'setPartCut'
  | 'setPartFit'
  | 'setPartCutThrough'
  | 'resetPartFit'
  | 'setPartSeat'
  | 'resetPartSeat'
  | 'resetToBoardDefaults'
  | 'setThumbClusterId'
  | 'setBoardThumbShape'
  | 'updateParams'
  | 'setSelectedKey'
  | 'toggleSelectedKey'
  | 'toggleSelectedPart'
  | 'selectPcbItem'
  | 'togglePcbMember'
  | 'selectPcbItems'
  | 'setSelectionKeyPart'
  | 'resetSelectedKeyOverrides'
  | 'setNudgeFrame'
  | 'setSelectionPivot'
  | 'setHoveredEditTool'
  | 'zeroSelection'
  | 'shiftMembers'
  | 'setSelectionScope'
  | 'setTransformTool'
  | 'setStepTickTranslation'
  | 'setStepTickRotation'
  | 'resetKeyOverride'
  | 'resetKeyOverrides'
  | 'resetKeyOverrideAxis'
  | 'snapSelectedToSurface'
  | 'addKeyAtSelection'
  | 'removeSelectedKey'
  | 'removeSelectionMembers'
  | 'removeScopeMembers'
  | 'showRemovedGhosts'
  | 'hideRemovedGhosts'
  | 'selectGhost'
  | 'restoreRemovedSwitch'
  | 'translateSelection'
  | 'rotateSelection'
  | 'toggleWristRestEnabled'
  | 'toggleWristRestVisibility'
  | 'toggleTentingWedge'
  | 'toggleMarkup'
  | 'setMarkupShowClean'
  | 'setMarkupFace'
  | 'setMarkName'
  | 'makeMark'
  | 'unmakeMark'
  | 'flipMark'
  | 'addToMark'
  | 'removeFromMark'
  | 'mirrorMark'
  | 'assignMark'
  | 'setPadName'
  | 'mirrorPadName'
  | 'toggleParts'
  | 'toggleHat'
  | 'toggleSbc'
  | 'armKeymapKey'
  | 'armMatch'
  | 'matchSelection'
  | 'assignKeymapKey'
  | 'setKeymapLayout'
  | 'removeKey'
  | 'removeRow'
  | 'removeColumn'
  | 'setHandSizePreset'
  | 'pickSkra'
  | 'selectPcbBoard'
  | 'toggleLayerVisibility'
  | 'soloLayerVisibility'
  | 'setPcbMountDestination'
  | 'setWallThicknessMm'
  | 'setUnderPcbClearanceMm'
  | 'setFastenerMode'
  | 'setMagnetSize'
  | 'setInsertBoreTolerance'
  | 'setM3InsertLength'
  | 'setMagnetSeatTolerance'
  | 'hydrateState'
  | 'setBorderEditTarget'
  | 'setBorderDotCount'
  | 'setSelectedBorderDotIndex'
  | 'setActiveBorderSide'
  | 'setPlateLoopDisplacement'
  | 'resetPlateLoopEdits'
  | 'setWallBottomDisplacement'
  | 'resetWallBottomEdits'
  | 'setSculptedSquareTop'
  | 'resetBorderContour'
  | 'setIsEditingFasteners'
  | 'setSelectedFastenerIndex'
  | 'updateFastenerPosition'
  | 'resetFastenerPositions'
  | 'selectFoot'
  | 'addPlacedFoot'
  | 'removeSelectedFoot'
  | 'moveFoot'
  | 'stepSelectedFoot'
  | 'returnMountLegToCentre'
  | 'selectHole'
  | 'setHoleDraft'
  | 'addHole'
  | 'removeSelectedHole'
  | 'moveHole'
  | 'selectWristRest'
  | 'setWristRestPose'
  | 'setOffsetsEnabled'
  | 'setTipOverlayShown'
  | 'selectTipDot'
>;

// Computed once, so cold start's `handKinematics` (below) and its `thumbSource`
// (`ThumbClusterPlacement.originSource`) agree with what `resolveEffectiveBiometrics('medium', ...)` resolved.
const INITIAL_EFFECTIVE_BIOMETRICS = resolveEffectiveBiometrics('medium', HAND_SIZE_PRESETS.medium.measurements);

/** The state's fields before the hand is picked: the hand below is the neutral Medium the pick is made over. */
const UNPICKED_KEYBOARD_STATE: InitialStateFields = {
  // Initialization
  isInitialized: true,

  activeStudioTab: 'matrix',
  editMenuOpen: false,
  assignOpen: false,
  ergonomicsCardShown: true,
  matrixLevel: 'top',
  matrixLevelTab: 'board',
  topologyMode: 'pcb',
  lastPcbBoardId: null,
  lastCustomBoardId: null,
  launchBoardId: null,
  formFactor: 'split',
  // Which halves generate (the Matrix tab); the user's, saved, never set by a board load.
  boardHalves: 'both',
  hardwareCategory: 'pcb',
  isCustomErgoUnlocked: false,
  useStandardPcb: true,
  isSplit: true,
  viewportMode: '3d',
  splitDistance: 40.0,
  splitAngle: 12.0,

  // The loaded board's key counts, written when a board loads.
  columnCount: 6,
  rowCount: 5,
  thumbKeyCount: 6,
  columnSpacing: 19.05,
  rowSpacing: 19.05,

  hasTrackball: false,

  // Hardware Standards
  switchType: DEFAULT_PCB_STACK.switchType,
  defaultKeycapProfile: defaultKeycapProfileOf(DEFAULT_PCB_STACK.switchType),
  remapToSwitchPitch: false,
  socketVariant: DEFAULT_PCB_STACK.socketVariant,
  plateEdgeStyle: 'square',
  plateZDelta: 0.0,
  boardHeightRaiseMm: 0.0,

  // Case & Walls: 4 mm; the slider drops to the wall's floor, 3 mm for M2 bosses (`wallThicknessMinFor`).
  wallThicknessMm: 4.0,
  // The flat plate's rim between a socket collar and the wall's inner face: 3.0 mm, not the sculpted engine's
  // 6 mm flare.
  plateRimMm: 3.0,
  // The outline grows evenly until every M2 boss clears the PCB
  // (`pcbMarginDefaultFor`: the floor, 8.4 mm with the PCB on the faceplate, never under the 4.0 mm edge tolerance).
  pcbToleranceMarginMm: pcbMarginDefaultFor({
    ...DEFAULT_PCB_STACK, screwPerimeterMode: 'grow', wallThicknessMm: 4.0, underPcbClearanceMm: DEFAULT_UNDER_PCB_CLEARANCE_MM,
  }),
  screwPerimeterMode: 'grow',
  // A new board opens at its height floor: with the PCB on the faceplate, the screw heads under it, the switch box's
  // reach under the PCB and any part mounted on its underside, whichever is deepest (`underPcbClearanceMinFor`).
  underPcbClearanceMm: DEFAULT_UNDER_PCB_CLEARANCE_MM,
  baseplateThicknessMm: DEFAULT_PCB_STACK.baseplateThicknessMm,
  draftAngle: DEFAULT_PCB_STACK.draftAngle,
  tentingAngle: 0.0,
  tiltAngle: 0.0,
  wedgeFloorMm: 2.0,
  minCavityHeightMm: 12.0,

  // 3D Viewport Visibility Toggles (HUD 7-Layer System)
  wristRestEnabled: false,
  showWristRest: false,
  showTentingWedge: false,
  showKeycaps: true,
  showPlate: true,
  showWalls: true,
  showBase: true,
  showSwitches: true,
  showPCB: true,
  showHardware: true,
  // Markup is off, Show Clean off, the front face worked on.
  markupLayers: null,
  markupShowClean: false,
  markupFace: 'front',
  showParts: true,
  showHat: true,
  showSbc: true,
  armedKeymapKey: null,
  armedMatch: null,

  // Shape is independent of which board is loaded. Flat means the board renders
  // exactly as its board file describes it, with no curvature applied.
  ergonomicMode: DEFAULT_ERGONOMIC_MODE,
  // A flat board is left as its file draws it until the user turns the Hand Pose on.
  flatHandPose: false,
  // A new PCB board hangs its PCB from the faceplate; the baseplate is the opt-out.
  pcbMountDestination: DEFAULT_PCB_STACK.pcbMountDestination,

  // The texture each piece wears (`keyboardTypes.texture.ts`); the tenting wedge's is unset and follows the case's.
  caseMaterial: 'slate_nylon',
  plateMaterial: 'fr4_matte_black',
  baseplateMaterial: 'frosted_acrylic',
  wristRestMaterial: 'wood',

  // Baseplate, Fasteners & Mounting Bay
  // The baseplate joint; screws on a new board, the default magnet ready for magnets mode.
  fastenerMode: 'screws',
  // Each joint's own screw, M2 counterbored on a new board.
  faceplateScrewSize: DEFAULT_PCB_STACK.faceplateScrewSize,
  faceplateScrewHeadStyle: 'counterbored',
  baseplateScrewSize: DEFAULT_PCB_STACK.baseplateScrewSize,
  baseplateScrewHeadStyle: 'counterbored',
  magnetSize: DEFAULT_MAGNET_SIZE,
  // The Export tab's hardware tolerances: none set, every bore and seat the catalog's.
  insertBoreToleranceMm: undefined,
  magnetSeatToleranceMm: undefined,
  // Top screws on a new board, and the screw rule's own count.
  hiddenFaceplateScrews: false,
  fastenerMinCount: 0,
  fastenerSize: 'M2',
  isEditingFasteners: false,
  selectedFastenerIndex: null,
  fastenerPositions: null,
  // The baseplate's own placement (null: the default), and the set the screw gizmo edits.
  baseplateFastenerPositionsLeft: null,
  baseplateFastenerPositionsRight: null,
  fastenerEditTarget: 'faceplate',
  hasTripodMount: false,
  hasRubberFeet: true,
  // No parts until a board's file brings them or the user adds them. `exportBlockBypassedBoards`: boards whose export
  // block was bypassed once.
  parts: [],
  encoderType: 'none',
  encoderSocket: PCB_ENCODER_SOCKET,
  encoderPicked: false,
  encoderPlacement: NO_PLACEMENT,
  exportBlockBypassedBoards: [],

  // The one bump-on cut: the catalog's figure
  bumponDiameterMm: resolveBumponCut().widthMm,
  bumponDepthMm: resolveBumponCut().depthMm,
  legsEnabled: false,
  placedFeetLeft: [],
  placedFeetRight: [],
  mountLegEnabled: false,
  mountLegInsert: 'tripod',
  mountLegAtLeft: null,
  mountLegAtRight: null,
  selectedFoot: null,
  selectedWristRest: null,

  // Ergonomic Wrist Rest & Biometrics
  wristRestDepthMm: 80,
  wristRestWidthMm: 120,
  wristRestFrontHeightMm: 12,
  wristRestCupDepthMm: 6,
  wristRestCupWidthMm: 80,
  wristRestCupOffsetMm: 0,
  // The Wave's crest over the plain top, mm.
  wristRestCrestHeightMm: 12,
  wristRestWaterfallStartPercent: 0,
  wristRestRubberFeet: true,
  wristRestSlopeEnabled: true,
  wristRestWaveEnabled: false,
  wristRestCupEnabled: true,
  wristRestEdgeStyle: 'chamfer',
  wristRestEdgeRadiusMm: 3.0,
  wristRestVaultEnabled: false,
  wristRestVaultWidthPct: 100,
  wristRestVaultHeightPct: 100,
  wristRestWeightsEnabled: false,
  wristRestWeightsDiameterPct: 100,
  handSizePreset: 'medium',
  biometrics: { ...HAND_SIZE_PRESETS.medium.measurements },
  // No detailed overrides on cold start.
  restingTipOverrides: undefined,
  // The profile in hand: the medium preset.
  skraId: 'medium',
  skraFacts: loadSkra('medium').facts,
  // Seeded from the medium preset (its measured resting-tip record, layered through
  // `resolveEffectiveBiometrics`), so the FK engine is live on cold start. Overwritten whenever the user selects a
  // hand size or adjusts biometrics.
  handKinematics: solveHandKinematicsFromBiometrics(
    HAND_SIZE_PRESETS.medium.measurements,
    INITIAL_EFFECTIVE_BIOMETRICS.restingTip,
    INITIAL_EFFECTIVE_BIOMETRICS.thumbSource,
  ),
  hRef: HREF_DEFAULT_MM,
  // The neutral preferences: a profile's pick writes each one it sets over them and leaves the rest (the fresh app's
  // Medium pick, `INITIAL_KEYBOARD_STATE`, sets the arc offsets, the splays and the tip offsets).
  // The Disparity section's switch, on at the start; off, the pose reads the neutral scales (height 0.5, stagger 1.0) (`effectiveDisparity`).
  disparityOn: true,
  heightDisparityScale: NEUTRAL_HEIGHT_DISPARITY_SCALE,
  staggerDisparityScale: NEUTRAL_STAGGER_DISPARITY_SCALE,
  // Each finger's arc offset, degrees per row on each side of home: 0 lays the finger's own curve.
  fingerArcOffsetDeg: NO_ARC_OFFSETS,
  // Each finger's splay, degrees: 0 leaves every column straight.
  fingerSplayDeg: NO_SPLAYS,
  // No extended column carries its own splay: each takes its finger's.
  extendedSplayDeg: {},
  // The person's tip offsets: none.
  tipOffsets: NO_TIP_OFFSETS,
  // The Offsets toggle: on, the tip and arc offsets act; the fingertip dots hidden, none selected.
  offsetsEnabled: true,
  tipOverlayShown: false,
  selectedTipDot: null,
  // Row Gap / Column Gap, 0..6mm, 0.5mm steps. Default 0 -- opens nothing until the user asks for it.
  rowGapMm: 0.0,
  columnGapMm: 0.0,
  // The first thumb row's rise over the row below (4..12mm, 0.5mm steps, default 7, inside the 6-8mm band), and the
  // user's per-side primary thumb key, which outranks the board's own declaration and is never written back to it.
  thumbRowStepMm: THUMB_ROW_STEP_MM_DEFAULT,
  // Ergonomics Tenting.
  ergonomicsTentingDeg: ERGONOMICS_TENT_RANGE.defaultDeg,
  // The welled tilt, about board X after the tent; declared 0.
  ergonomicsTiltDeg: 0,
  // The user's per-switch and per-cluster thumb deltas over the board's welled moves, keyed by board id.
  thumbSwitchDeltas: {},
  // The board's own thumb cluster until a cluster file is chosen.
  thumbClusterId: null,
  // The boards' own welled thumb shapes, by board id; set from the board file on load.
  boardThumbShapes: {},

  // Key Selection & Overrides Hierarchy
  selectedKeyId: null,
  selectedMembers: [],
  ghostPart: null,
  selectionScope: 'key',
  transformTool: 'select',
  stepTickTranslation: 0.5,
  stepTickRotation: 1.0,
  // The step keys' cluster and the hotkey table's override map, saved with the project, never in undo.
  fixWasd: false,
  hotkeyOverrides: {},
  // The layout the user types on (null: the board's), saved with the project, never in undo.
  userKeyboardLayout: null,
  // The nudge card's frame selector; a UI preference, never saved and never in undo.
  nudgeFrame: 'part',
  // The pivot of a turn, paired with the frame ('part' is 'each'); session state, never saved, never in undo.
  selectionPivot: 'each',
  // The edit tool under the pointer; session state, never saved, never in undo.
  hoveredEditTool: null,
  keyOverrides: {},
  // The loaded board's curved adjustments per key (the pose's input only); set from the board file on load.
  boardCurvedAdjustments: {},
  // The loaded board's Hand Pose key moves (the flat plan pose's input only); set from the board file on load.
  boardHandPoseMoves: {},
  // The loaded board's welled thumb moves by board id (the pose's input only); set from the board file on load.
  boardThumbMoves: {},
  // The neither places the session wrote by board id (a key made neither in the app), until a Save writes them.
  neitherPlacesByBoard: {},
  // The open board's working copies of the hands not in use, and the hands edited since the open or a Save.
  heldHandSetCopies: {},
  editedHandSets: [],
  // User-added (off-PCB) switches on loaded boards, keyed by board id.
  offPcbSwitchesByBoard: {},
  // Ids of the board's own native switches the user has deleted, keyed by board id.
  removedNativeSwitchIdsByBoard: {},
  // The removed default switches shown as ghosts, and the ghost picked.
  removedGhostsShown: false,
  selectedGhostId: null,
  // The project's seats of the board's parts over the board files', keyed by board id and instance id.
  partSeatsByBoard: {},
  // The mounting holes the user set not built, and the holes the board file does not list that the user set built,
  // each keyed by board id, then by half.
  unbuiltHolesByBoard: {},
  addedHolesByBoard: {},
  // The names the user gave the PCB board's marks, keyed by board id, then by half.
  markNamesByBoard: {},
  // The marks the user made and the footprints set aside, keyed by board id.
  markEditsByBoard: {},
  // The finger assignments the session edited, keyed by board id.
  assignmentEditsByBoard: {},
  // The keymaps the session edited, keyed by board id.
  keymapEditsByBoard: {},
  selectedZone: null,
  // The welled boards' solved heights, by board id; a build writes its solve.
  welledHeightsByBoard: {},

  // Border Sculpting & Interactive Lofter Gizmo
  borderEditTarget: 'none',
  borderDotCount: 32,
  selectedBorderDotIndex: null,
  // The header's edit scope; Both on a split board (a one-body board is Left through `borderSidesOf`).
  activeBorderSide: 'both',
  // The plate outline's and the wall bottom's dot edits, none until the user
  // drags a dot.
  plateLoopEditsLeft: null,
  plateLoopEditsRight: null,
  wallBottomEditsLeft: null,
  wallBottomEditsRight: null,
  // The sculpted flange (off, 8 mm wide, 3 mm thick, 4 screws).
  ...DEFAULT_SCULPTED_FLANGE_STORE_FIELDS,
  // The sculpted maps (the user's toggles, none until the first),
  // wall thickness 3 mm.
  ...DEFAULT_SCULPTED_EDITS_STORE_FIELDS,
  // The rim thickness both engines read; null, each engine's default.
  ...DEFAULT_SHELL_RIM_STORE_FIELDS,
  // The Cutter's holes: none until the user places one; the chip's next hole a 5 mm circle through a wall.
  holes: [],
  holeDraft: { shape: 'circle', sizeMm: 5, surface: 'wall' },
  selectedHole: null,

  // Temporal History Stacks
  past: [],
  future: [],
};

/**
 * THE FRESH APP'S STATE: the Medium profile picked (`skraPickFields('medium')`: its facts as the hand and every
 * preference it sets), so the hand a fresh app opens under is the one a pick of Medium gives, and a board's Medium set
 * is laid under that one hand.
 */
export const INITIAL_KEYBOARD_STATE: InitialStateFields = { ...UNPICKED_KEYBOARD_STATE, ...skraPickFields('medium', UNPICKED_KEYBOARD_STATE) };
