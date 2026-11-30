/**
 * The store fields an undo snapshot carries, in three lists by how a field is held (`keyboardHistory.ts` copies,
 * restores and compares by them), and their union `KeyboardSnapshotKey`, which `KeyboardSnapshot` picks from
 * `KeyboardState`: the pick refuses a name that is not a field of the state.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SCULPTED_EDITS_STORE_KEYS, SCULPTED_FLANGE_STORE_KEYS } from './keyboardTypes.sculptedEdits';

/** Snapshot fields that are a number, string, boolean or null: copied and compared as they are. */
export const SNAPSHOT_VALUE_KEYS = [
  'rowCount',
  'columnCount',
  'columnSpacing',
  'rowSpacing',
  'thumbKeyCount',
  'hasTrackball',
  'encoderType',
  'encoderPicked',
  'encoderSocket',
  'isSplit',
  'splitDistance',
  'splitAngle',
  'tentingAngle',
  'tiltAngle',
  'wedgeFloorMm',
  'wallThicknessMm',
  'plateRimMm',
  'pcbToleranceMarginMm',
  'screwPerimeterMode',
  'underPcbClearanceMm',
  'baseplateThicknessMm',
  // Screws or magnets at the baseplate, each joint's screw and head style, the joint's magnet, and the hidden
  // faceplate screws: one undo step each.
  'fastenerMode',
  'faceplateScrewSize',
  'faceplateScrewHeadStyle',
  'baseplateScrewSize',
  'baseplateScrewHeadStyle',
  'magnetSize',
  'insertBoreToleranceMm',
  'magnetSeatToleranceMm',
  'hiddenFaceplateScrews',
  'fastenerMinCount',
  'draftAngle',
  'plateZDelta',
  'boardHeightRaiseMm',
  'isCustomErgoUnlocked',
  'useStandardPcb',
  'minCavityHeightMm',
  'showTentingWedge',
  'pcbMountDestination',
  'handSizePreset',
  'selectedKeyId',
  'socketVariant',
  // The opt-in pitch remap, one undo step.
  'remapToSwitchPitch',
  // The sculpted flange's four fields.
  ...SCULPTED_FLANGE_STORE_KEYS,
  // The rim thickness (null: each engine's default).
  'rimThicknessMm',
  // The Offsets toggle.
  'offsetsEnabled',
] as const;

/**
 * Snapshot fields that are JSON-shaped data the store can change in place or write as a new
 * object: compared by value, and copied by value only when changed (`captureCopy`, `restoreCopy`), so undo
 * never hands back a live reference the store has since changed.
 */
export const SNAPSHOT_COPIED_KEYS = [
  'biometrics',
  // The encoder records' halves: an undo of a pick undoes them with it.
  'encoderPlacement',
  'keyOverrides',
  // The loaded board's curved key adjustments (the pose's input).
  'boardCurvedAdjustments',
  // The loaded board's Hand Pose key moves (the flat plan pose's input).
  'boardHandPoseMoves',
  // The loaded board's welled thumb moves (the pose's input), and the user's thumb deltas over them.
  'boardThumbMoves',
  'thumbSwitchDeltas',
  // The plate outline's and the wall bottom's dot edits per half, and the screw holes (the faceplate's one
  // placement, and the baseplate's own per half).
  'plateLoopEditsLeft',
  'plateLoopEditsRight',
  'wallBottomEditsLeft',
  'wallBottomEditsRight',
  'fastenerPositions',
  'baseplateFastenerPositionsLeft',
  'baseplateFastenerPositionsRight',
  // The sculpted thumb and notch maps, thickness, transition and Cavity Depth.
  ...SCULPTED_EDITS_STORE_KEYS,
  // The Cutter's holes.
  'holes',
  // The wrist rest's pose: a drag of the rest or an edit of its figures is one undo step.
  'wristRestPose',
  // The tip offsets: a fingertip dot's drag, step or link is one undo step.
  'tipOffsets',
] as const;

/**
 * Snapshot fields the store writes whole, as a new value, on every write, never in place: the snapshot keeps the
 * reference (a large value, copied by reference) and the compare tries the reference first.
 */
export const SNAPSHOT_SHARED_KEYS = [
  // The boards' own welled thumb shapes (an add of a thumb key undoes).
  'boardThumbShapes',
  // A deleted key (a user-added switch removed, a board switch tombstoned) comes back on undo.
  'offPcbSwitchesByBoard',
  'removedNativeSwitchIdsByBoard',
  // The project's seats of the parts on the walls (a seat move undoes; `setPartSeat` writes the map whole).
  'partSeatsByBoard',
  // The mounting holes set not built and the holes added: a mark's use is one undo step, and it writes each map whole
  // (`withHoleBuilt`, `withHoleAdded`).
  'unbuiltHolesByBoard',
  'addedHolesByBoard',
  // The names given the marks: a name is one undo step, and `setMarkName` writes the map whole.
  'markNamesByBoard',
  // The marks the user made and the footprints set aside: a Make a Mark, an Unmake, a Flip and an Unused undo, and each writes the map whole.
  'markEditsByBoard',
  // The finger assignments the session edited (a join, an Assign click, an add and a delete undo; each writes the map whole).
  'assignmentEditsByBoard',
  // The neither places an Assign act wrote (in the act's own step; each writes the map whole).
  'neitherPlacesByBoard',
  // The keymaps the session edited (an assignment, an argument Apply, a layer add, remove and move, a layout choice undo; each writes the map whole).
  'keymapEditsByBoard',
  // The board's parts (an add, a swap, a remove and a cut undo; each writes the list whole).
  'parts',
  // The welled height each build solved (`publishHeightRecord` writes the map whole): the record is of the keys it was
  // solved for, so an undo gives the keys back with their own. A build's write is no step (`BUILD_WRITTEN_KEYS` in `keyboardHistory.ts`).
  'welledHeightsByBoard',
] as const;

/** The store fields a snapshot carries: the three lists above. `KeyboardSnapshot` (`keyboardTypes.ts`) picks them. */
export type KeyboardSnapshotKey =
  | (typeof SNAPSHOT_VALUE_KEYS)[number]
  | (typeof SNAPSHOT_COPIED_KEYS)[number]
  | (typeof SNAPSHOT_SHARED_KEYS)[number];
