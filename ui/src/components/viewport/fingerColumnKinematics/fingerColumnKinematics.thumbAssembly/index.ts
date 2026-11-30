/**
 * Loaded-board thumb-cluster assembly: who is the
 * PRIMARY thumb key, what the T numbering is, the placed pose of every thumb
 * switch on one half -- the cluster as ONE RIGID SHAPE (the flat arrangement
 * with the per-key adjustments, in the primary's frame) with the primary on
 * its home against the posed pointer home key (`thumbHomeOffsetOf`), or on a flat
 * board on its own seat in the file, and every other key following --
 * and the steps that run on the half's placed nodes afterwards: the unit drop in Z as a FLOOR at the bottom
 * finger row's keep-out height (the row counted from each column's home key;
 * it lowers further only when still above, never raises) and the hand's own move, then the push.
 *
 * The pure geometry lives one level down in
 * `boardWellPose/boardWellPose.thumb.ts`; this module is the board-level
 * glue: it reads declared data off the `LykillBoard` and hands the solve a
 * resolved primary. On a posed cluster the per-key adjustments (the thumb
 * switch deltas and key moves) are part of the shape; the drop is solved on the shape without them
 * (`clearancePoses`) and only laid on. On a well (`seatThumbClusterOnWell`) the user's cluster move
 * (`applyThumbUserAdjustments`) is laid on after the drop and the hand's own move, and the pose's push then runs
 * over the cluster with every move along the thumb's line (`pushThumbClusterAlong`), so a move into the finger keys
 * is pushed back out; the half's anchor takes its own push on the cluster with no move (`anchorPushMmOf`). In plan
 * (`clearThumbClusterInPlan`) the -Y push and the hand's thumb ladder (`flatThumbLadderOf`) run before the moves.
 *
 * **The primary thumb key** (`resolvePrimaryThumbKeys`), never guessed from a legend or the cluster's geometry:
 *   1. A board that carries an assignment: the primary it names for the hand, and none where it names none (the
 *      cluster then stands on the half's origin, and the collisions bar names the hand).
 *   2. A board with none: the central key of the side's cluster's bottom row.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
export {
  thumbMemberOf,
  resolvePrimaryThumbKeys,
  matrixDepthOf,
} from './fingerColumnKinematics.thumbAssembly.members';

export {
  thumbPoseMembers,
  assembleThumbCluster,
  assignedThumbSolveInput,
  assignedThumbShapeTurn,
} from './fingerColumnKinematics.thumbAssembly.assemble';

export { flatThumbLadderOf, hasThumbTip } from './fingerColumnKinematics.thumbAssembly.ladder';

export {
  fingerRowsFromHome,
  clearThumbClusterInPlan,
  seatThumbClusterOnWell,
  anchorPushMmOf,
  pushThumbClusterAlong,
  beforeThumbPush,
  type ThumbPushSolve,
} from './fingerColumnKinematics.thumbAssembly.clearance';

export {
  adjustPose,
  applyThumbUserAdjustments,
} from './fingerColumnKinematics.thumbAssembly.adjust';
