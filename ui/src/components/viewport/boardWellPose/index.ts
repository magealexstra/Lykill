/**
 * Evaluate the ergonomic key well for a board's own switches.
 *
 * The division, per renderer contract Section 1:
 *
 *   the **board** supplies the in-plane layout -- which keys exist and where
 *   they sit in X and Y, including splay, stagger and thumb-cluster angles;
 *
 *   the **engine** supplies the out-of-plane part -- Z and orientation -- from
 *   the ergonomic state, indexed by column and row.
 *
 * So a key keeps the X and Y its board declares and gains the height and tilt its
 * position in the well implies. Nothing regenerates the key field.
 *
 * **Indexed by column, not by X.** Mapping each key's X and Y through a surface function would bend the flat plane
 * the board defines, and a flat plane cannot be bent and still line up. The difference matters on any splayed board,
 * where two keys at the same X sit in different columns and must take different well positions. Column index is
 * what the ergonomics actually means; X is not a proxy for it.
 *
 * Only boards whose columns resolve reach this code; row-staggered boards are
 * filtered out at selection (`boardCurvability`). A board here has trustworthy
 * col and row indices.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 *
 * --- Module layout ---
 * Importers of `.../boardWellPose` resolve through this barrel; it re-exports only the names an importer of the
 * barrel reads. A name only a sibling module or a deep import (`.../boardWellPose/boardWellPose.<part>`) reads is
 * not re-exported here. Siblings import each other directly, never through this barrel; a low-level module (a store,
 * a core type, a data module) imports the one file it needs, so it does not pull the whole pose in.
 *
 *   `@/types/keyboardTypes.poseStages.ts` -- WellPose and the stage record's types (imports nothing).
 *   `boardWellPose.params.ts`     -- the solves' inputs: WellParams, ThumbClusterSolveInput.
 *   `boardWellPose.types.ts`      -- the thumb cluster's types: members, rows, shape, anchor input, tip frame,
 *                                    clearance.
 *   `boardWellPose.trace.ts`      -- the stage record's writes (each key's pose after each stage).
 *   `boardWellPose.columns.ts`    -- the home columns' roll, an extended column's home column.
 *   `boardWellPose.extended.ts`   -- Edge Meet: how an extended column stands beside its parent, per row.
 *   `boardWellPose.rows.ts`       -- resolveRowPoseWithRunningCap, the row walk's seat-chord steps.
 *   `boardWellPose.evaluate.ts`   -- evaluateWellPose, its plan-only twin evaluatePlanPose (a flat board's hand
 *                                    pose), isWellActive, the rotation the pose reads (modulo 180).
 *   `boardWellPose.footprint.ts`  -- the plan keep-out: each key's placeholder footprint and the gap two must keep.
 *   `boardWellPose.bodies.ts`     -- the keep-out body per key and the separation test between two.
 *   `boardWellPose.keySelection.ts` -- a key's own keep-out selection, read off its part.
 *   `boardWellPose.disparity.ts`  -- the Disparity section's per-finger Fine Tune offsets and its switch's reader.
 *   `boardWellPose.tipOffset.ts`  -- the person's tip offsets: which a column takes, its turn about its knuckle and
 *                                    its lift, the fingertip dots' writes.
 *   `boardWellPose.tent.ts`       -- the Ergonomics Tenting range and the rigid tilt of the posed hand.
 *   `boardWellPose.thumb.ts`      -- resolveThumbRows and resolveThumbClusterAnchor (the primary key's pose on the
 *                                    resting tip, where the rigid cluster goes).
 *   `boardWellPose.thumbSuggest.ts` -- suggestThumbArrangement (the sweep-path layout as a suggested shape, never run
 *                                    by the pose).
 *   `boardWellPose.thumbShape.ts` -- the cluster's shape in the primary's frame (built from the flat board and the
 *                                    per-key adjustments), placed rigidly on the anchor.
 *   `boardWellPose.thumbArc.ts`   -- the tip path frame: sign check, 45 deg row fallback, path points.
 *   `boardWellPose.thumbClearance.ts` -- solveThumbClusterClearance (the posed cluster's clearance translation along
 *                                    one direction in plan) and the unit drop.
 *   `boardWellPose.assignment.ts` -- an assigned board's identity (columns, home keys, thumb order and rows,
 *                                    primary, "neither", the hands of a one-body board).
 *   `boardWellPose.neither.ts`    -- the "neither" keys' height (the table beside them: the facing top edge of its side).
 */

export type { PoseStageRecord, WellPose } from '@/types/keyboardTypes.poseStages';
export type { ColumnWalkShare, ExtendedOwnMove, ThumbClusterLayoutInput, WellParams } from './boardWellPose.params';
export type {
  ThumbClearanceKey, ThumbClearancePair, ThumbClusterMember
} from './boardWellPose.types';

/** The stage record's writes (`boardWellPose.trace.ts`). */
export {
  writeStage, withStage, withReading, stageNode, turnStages, liftStages, storedPoseStages,
} from './boardWellPose.trace';

export { homeColumnRollRad, primaryColumnKeyFor } from './boardWellPose.columns';

export {
  EDGE_MEET_GAP_MM,
  EDGE_MEET_TRIM_DEG,
  EXTENDED_ROLL_CAP_DEG,
  edgeMeetRowPose,
  meetReading,
  turnBetween,
  turnPose,
  slideTurn,
  offsetTurn,
  posePoint,
} from './boardWellPose.extended';
export type { ExtendedColumnTurn, ExtendedMeetReading, CapTop } from './boardWellPose.extended';

export { resolveRowPoseWithRunningCap, RowWalks } from './boardWellPose.rows';

/** The one keep-out body per key (base prism plus tapered cap slabs) and the SAT separation every collision surface
 * shares -- row, column and thumb solves, the live check and the add-button gating (`boardWellPose.bodies.ts`). */
export type { Vec3, KeyBody, KeepOutSelection, KeepOutSpec } from './boardWellPose.bodies';
export {
  buildKeepOutBox, keyCapUnitsOf, resolveKeepOutSpec, keepOutSeparationMm, bodiesAabb, aabbsWithin,
} from './boardWellPose.bodies';

export { evaluateWellPose, evaluatePlanPose, isWellActive, poseRotZRad, flipTurnRad, columnArcDegPerRow } from './boardWellPose.evaluate';

/** The Disparity section's switch's reader (`boardWellPose.disparity.ts`). */
export { effectiveDisparity } from './boardWellPose.disparity';

/** The person's tip offsets: the offset a column takes, its knuckle turn and lift, the dots' writes, the Offsets
 * toggle's read, and the splay a column takes (`boardWellPose.tipOffset.ts`). */
export {
  NO_TIP_OFFSETS, effectiveOffsets, hasTipOffsets, tipOffsetOf, columnTipOffset, isUnlinkedExtended, withTipOffset, withTipLink,
  columnSplayDeg, splayTurn,
  columnTipMove, tipMovedYZ, tipPlanShiftMm, type ColumnTipMove,
} from './boardWellPose.tipOffset';

/** The Ergonomics tent and tilt, one rigid turn (`boardWellPose.tent.ts`). */
export { tentPoses, tentPoint, makeHandTent } from './boardWellPose.tent';

export { resolveThumbRows, THUMB_ROW_STEP_MM_DEFAULT } from './boardWellPose.thumb';
export { suggestThumbArrangement } from './boardWellPose.thumbSuggest';

/** The thumb cluster as one rigid shape (`boardWellPose.thumbShape.ts`). */
export type { ThumbShapeKeyDelta, ThumbShapeAdjustments } from './boardWellPose.thumbShape';
export {
  buildThumbClusterShape, placeThumbClusterShape, thumbMembersOnShape,
} from './boardWellPose.thumbShape';

/** The saved assignment as the pose reads it (`boardWellPose.assignment.ts`). */
export type { AssignedHandIdentity } from './boardWellPose.assignment';
export {
  assignedKeyRole, assignedThumbCluster, splitBodyByAssignedHand,
} from './boardWellPose.assignment';

/** The "neither" keys' height, read from the table beside them (`boardWellPose.neither.ts`). */
export type { CurvedKeyRef } from './boardWellPose.neither';
export { solveNeitherHeights } from './boardWellPose.neither';

export { solveThumbClusterClearance, THUMB_CLEARANCE_MAX_OFFSET_MM } from './boardWellPose.thumbClearance';
