/**
 * The thumb assembly types: a thumb side, the two sides' resolved primaries, and the assembly result (poses, T index, primary, clearance poses, anchor).
 * Public API through `index.ts`.
 */

import type { WellPose } from '../../../../types/keyboardTypes.poseStages';

export type ThumbSide = 'left' | 'right';

/** The two sides' resolved primaries (the primary rule, `index.ts`), never written back to the board file. */
export interface PrimaryThumbResolution {
  keyId: Record<ThumbSide, string | undefined>;
}

export interface ThumbAssemblyResult {
  /** Placed pose per thumb keyId on this side. Empty for a board with no
   * thumb cluster, or when the hand model carries no thumb solution. */
  poses: Map<string, WellPose>;
  /** 1-based T index per thumb keyId on this side (intake standard 12). */
  thumbIndexByKeyId: Map<string, number>;
  /** This side's resolved primary, which the user's cluster move turns about. */
  primaryKeyId: string | undefined;
  /** The same cluster placed with none of the user's per-key moves and none of the stored shape's lean (laid on `poses`
   * alone, `leanedCluster`): what the height drop solves on, and in plan the -Y push (`clearThumbClusterInPlan`), so
   * neither a user's move nor the lean lowers the cluster, and what the hand's anchor and its push are read from
   * (`seatThumbClusterOnWell`, `anchorPushMmOf`), so a lean moves no neither key and no part seat. On a well the
   * pose's push itself reads the cluster as it stands with its lean and moves (`pushThumbClusterAlong`). Absent: the
   * solve reads `poses`. */
  clearancePoses?: Map<string, WellPose>;
  /** This hand's own move, board frame, mm. On a well, the thumb's tip offset alone (the cluster posed at the hand's
   * own home): its setback in Y, negative = further back, and its spread in X, laid on with the drop before the moves
   * and the pose's push (`seatThumbClusterOnWell`). In plan, the thumb ladder off the file's own cluster
   * (`flatThumbLadderOf`): the slide in X and the pull-away in Y, laid on from the spot the fit test cleared
   * (`clearThumbClusterInPlan`). Absent: no move. */
  handShiftMm?: { xMm: number; yMm: number };
  /** The primary's pose on the thumb tip (in plan, its seat in the file), the stage record's `anchor`; absent when
   * nothing is posed. */
  anchor?: { primaryKeyId: string; pose: WellPose };
  /** A welled hand with no primary: the cluster stands on the half's origin, with no clearance and no hand's own move
   * (`seatThumbClusterOnWell` leaves it as placed). */
  onOrigin?: true;
  /** The stored shape (the board's own welled shape, or a swapped-in cluster's) names a primary that is no thumb key of
   * the hand, so it is not read and the cluster is laid from the flat layout: that primary's id. */
  shapeNotRead?: string;
  /** The hand's thumb rest is the thumb chain's own (`ThumbAssemblyParams.thumbRestUnknown`). */
  thumbRestUnknown?: true;
}
