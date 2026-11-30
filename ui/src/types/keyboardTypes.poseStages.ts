/**
 * keyboardTypes.poseStages.ts -- a key's pose (`WellPose`) and the stage record the pose writes as it runs
 * (`boardWellPose.trace.ts`). It imports nothing, so the core types (`KeyNode.poseTrace`) read it without reaching
 * the pose's solves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export interface WellPose {
  position: [number, number, number];
  /** Euler XYZ, radians. */
  rotation: [number, number, number];
}

/**
 * The pose's named stages, in the order the pose runs them and the record prints them: every move before the check
 * that guards it. The one list: the plate check's `--trace` and the `[ POSE ]` entry read it.
 *
 * - `anchor`: a thumb cluster's primary on the thumb tip (against the pointer home key as the finished matrix places
 *   it); a finger key at its column's home (the column zeroed onto the pointer, at its finger's spread, stagger and
 *   height, its rows at their flat distances); a "neither" key with a place, that place on its hand's anchor; a stored
 *   pose (a Prebuilt board) the file's pose, its only stage.
 * - `shape`: the thumb cluster laid on the anchor (its per-key adjustments and row steps); a finger key's row seat at
 *   the board's native row distances on its finger's curve; a "neither" key's seat with no place (the facing-edge rule).
 * - `tipOffset`: a finger key's column turned about its knuckle by its tip setback and lifted by its tip height
 *   (`boardWellPose.tipOffset.ts`).
 * - `splay`: a finger key's column yawed about its home key's up axis by its splay (`WellParams.columnSplayTurn`): the
 *   column's final form.
 * - `rowChord`: the row walk's chord solve on the column as it will stand, the 3D test alone, Row Gap in it (its
 *   reading `atLimit` where the walk ran out of growth with a row still short).
 *   `columnWalk`: the column walk's slide from the spread, on the column as it will stand, the 3D test alone, Column
 *   Gap in it (`atLimit` where the pitch search ran out with the pair still short).
 * - `extendedTurn`: an extended key's placement by Edge Meet, the column walk's slide of an extended column as it will
 *   stand in it (its reading the meeting edge, `ExtendedMeetReading`, and the search that ran out, `limit`).
 * - `drop`: the thumb cluster's unit drop (on a well with the hand's own move, its tip offset's setback and spread).
 *   `clearance`: its push, the boxes and the plate web held, the 3D test alone: on a well along the thumb's line after
 *   the user's moves (the stage's pose carries them), on a flat board in -Y with the hand's thumb ladder.
 * - `planKeepOut`: the footprint test's share of the row walk, the column walk and the cluster push (each read off the
 *   walk's own solve where it bound).
 * - `tent`: the Ergonomics tent (and a "neither" key's upright counter-turn).
 */
export const POSE_STAGES = [
  'anchor', 'shape', 'tipOffset', 'splay', 'rowChord', 'columnWalk', 'extendedTurn', 'drop', 'clearance', 'planKeepOut',
  'tent',
] as const;

export type PoseStageName = (typeof POSE_STAGES)[number];

/** A stage's own reading, by name: mm and degrees as named, a key id, a mode, a flag. */
export type PoseStageReading = Readonly<Record<string, number | string | boolean | null>>;

/** A key's pose after one stage, the half's frame, and the stage's reading where it has one. */
interface PoseStageEntry {
  pose: WellPose;
  reading?: PoseStageReading;
}

/**
 * A key's pose after each named stage, written by the pose as it runs (`KeyNode.poseTrace`). A
 * stage absent from the record left the key unchanged (no copy of the pose is kept for it).
 */
export type PoseStageRecord = Partial<Record<PoseStageName, PoseStageEntry>>;
