/**
 * Thumb placement state.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts` --
 * `KeyboardState` picks `ThumbPlacementState` up via `extends`, the same
 * pattern `RowColumnGapOffsets` (`keyboardTypes.rowColumnGap.ts`) uses, and
 * `KeyNode` picks `ThumbNodeOrdinal` up the same way.
 *
 * `thumbRowStepMm`: the rise, in mm, of each row of a welled thumb cluster
 * over the row nearer the user (`stepThumbRows`, `boardWellPose.thumb.ts`).
 * Default 7 (within a 6-8mm band), range 4..12, 0.5mm steps; persisted.
 *
 * The cluster's tilt, how far, in degrees, every thumb key's normal leans
 * off vertical: the keys face the thumb's strike, not its pad (the thumb
 * cannot twist and presses down with its side), is the board's own
 * (`ThumbBoardAdjustments.clusterTiltDeg` in `boardThumbMoves`, saved in the
 * board file). Default 6, range 0..35, 0.5 deg steps.
 *
 * `ThumbNodeOrdinal.thumbClearance`: how far the pose's push moved this half's posed thumb cluster, along which line,
 * and which thumb-finger pair set that distance. Carried on every thumb node
 * of the half so the collisions bar (`validateKeyboardClearance`) can name the push and by how much from the nodes
 * it already receives.
 *
 * `thumbSwitchDeltas`: the user's own adjustments
 * of a loaded board's thumb cluster, keyed by board id, one set per board for every hand, laid over the board's
 * own moves (`boardThumbMoves`, `posedThumbDeltasOf`) and the home the thumb solve places (arc, widening, cluster
 * tilt, row step, height drop and the hand's own move run first, on the board's authored positions only).
 * `switches[id]` is one switch's delta; `clusterBySide[side]` moves that
 * side's whole cluster, its rotation pivoting on the primary thumb key.
 * Applied cluster first, then per switch (`applyThumbUserAdjustments`,
 * `fingerColumnKinematics.thumbAssembly.ts`), in every mode (Ergonomic, Flat,
 * PCB). On a well the pose's push then runs over the cluster with them along the thumb's line, so a delta into the
 * finger keys is pushed back out and named (never written); in plan nothing re-clears them, and a collision is shown
 * by the live check. A thumb-family sibling of
 * `keyOverrides` rather than a use of it because `keyOverrides` is keyed by
 * bare switch id, survives a board change, and thumb ids collide across
 * boards (`L_SW28`/`L_SW29` are thumb keys on lily58-pro and pinky4 alike).
 * A cluster-scope Snap to Surface (`snapSelectedToSurface`) returns the cluster to the board's saved
 * move. Persisted.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHand } from './lykillBoard';
import type { ThumbBoardAdjustments } from './keyboardTypes.thumbDeltas';
import type { LykillThumbShape, LykillThumbShapes } from './lykillBoard.welledLayout';

/**
 * A hand-wired board's own welled thumb cluster shape, as the project holds it --
 * `boardThumbShapes[boardId][hand]`, the working copy of the board file's `thumbShape` block. Set from the
 * board file when the board is made active (cleared by a board change before that), seeded from the flat
 * arrangement the first time a hand's cluster is shown welled with none, saved with the project, and in undo history.
 * A flat edit never touches it.
 */
export interface BoardThumbShapeState {
  boardThumbShapes: Record<string, LykillThumbShapes>;
  /** One hand's shape (null removes it); no undo step (a seed is not an edit). */
  setBoardThumbShape: (boardId: string, hand: LykillHand, shape: LykillThumbShape | null) => void;
}

/** The thumb adjustments by board id, one set per board (`thumbSwitchDeltas`, `boardThumbMoves`). */
export type ThumbMovesByBoard = Record<string, ThumbBoardAdjustments>;

/**
 * The project's thumb cluster -- the id of a cluster file (`assets/thumb_clusters/<id>/`) swapped
 * in for the board's own thumb keys, or null for the board's own. Saved with the project; cleared when the
 * board changes. Applied to a loaded hand-wired board only, never to a PCB build (`thumbClusterSwap.ts`).
 */
export interface ThumbClusterSettingState {
  thumbClusterId: string | null;
  setThumbClusterId: (id: string | null) => void;
}

export interface ThumbPlacementState {
  thumbRowStepMm: number;
  /** The welled Tent, degrees, -30 to +30: the posed matrix and thumb cluster turn as one rigid piece about board Y
   * through the matrix's centre key, positive the inner side up (`boardWellPose.tent.ts`). Declared 12. */
  ergonomicsTentingDeg: number;
  /** The welled Tilt, degrees, -30 to +30: the same piece turned about board X through the same key after the tent,
   * positive the far edge up, the same sign on both hands. Declared 0. */
  ergonomicsTiltDeg: number;
  /** The user's thumb moves, one set per board, by board id. */
  thumbSwitchDeltas: ThumbMovesByBoard;
}

/** The 1-based T index (intake standard 12, "Thumb order") the engine
 * resolved for a thumb key: `T1` is the innermost switch of the cluster's
 * lowest row, counted outward across that row and then up. Undefined on
 * every non-thumb key, and on a thumb key of a procedurally generated
 * cluster (which has no declared membership to number). */
export interface ThumbNodeOrdinal {
  thumbIndex?: number;
  thumbClearance?: ThumbClusterClearanceNote;
  /** On every thumb key of a loaded board's hand: the point that hand's cluster move turns about (the primary's centre
   * as the drop and the hand's own move place it) plus the move's offset, half frame, mm: before the pose's push on a
   * well, which slides the cluster on along the thumb's line (`thumbClearance`). */
  thumbClusterPivot?: [number, number, number];
}

/** One half's thumb clearance outcome, as the collisions bar
 * and reports read it. Pair labels are `<thumb label> x <finger label>`. */
interface ThumbClusterClearanceNote {
  /** The push's translation of the whole posed cluster, mm along `along`, >= 0. */
  offsetMm: number;
  /** The push's direction, a unit vector in plan, the half's frame: on a well the thumb's line (the posed pointer home
   * through the cluster's anchor, away from the pointer home), the push run after the user's moves; absent, board -Y
   * (a cluster in plan, pushed before them). */
  along?: [number, number];
  /** The thumb's line could not be built (the posed pointer home and the anchor at one place in plan), so the push ran
   * along board -Y. Absent: the line was read. */
  lineUnread?: true;
  /** False when the 40mm cap was reached with a pair still short. */
  cleared: boolean;
  /** The last pair to clear (the one the final step moved off). */
  bindingPairLabel?: string;
  /** How far `offsetMm` runs past the 40mm proximal cap, mm, >= 0. */
  beyondCapMm: number;
  /** The push's search limit came before the plate web between the cluster and the matrix: the web's shortfall under
   * its minimum where the cluster stopped, mm (`ThumbClearanceResult.webShortMm`). Absent: the web holds. */
  webShortMm?: number;
  /** In plan, the hand's own move (its thumb ladder) went toward the matrix and the cluster needed a push there, so none
   * of it was taken: the cluster stays where it cleared. Its slide (X) and pull-away (Y), board frame, mm. Absent: the
   * move was taken (on a well always: the push runs after it). */
  handMoveNotTakenMm?: { xMm: number; yMm: number };
  /** The board's own welled thumb shape names a primary that is no thumb key of the hand (deleted from the hand or
   * given another role): the shape is not read and the cluster is laid from the flat layout. The shape's primary.
   * Absent: the shape, where the board has one, is read. */
  shapeNotRead?: string;
  /** The hand has no measured or borrowed thumb rest against its middle tip, and the thumb chain's forward kinematics
   * stands in: on a well the cluster's home is read from it, on a flat board the thumb ladder is its base step alone.
   * Absent: the rest is measured or scaled. */
  thumbRestUnknown?: true;
}
