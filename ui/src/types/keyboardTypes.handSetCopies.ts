/**
 * keyboardTypes.handSetCopies -- the open board's working copies per hand: what the session holds of the board that is
 * posed under a hand, kept for each hand it was posed under (`keyboardStore.handSetCopies.ts`).
 *
 * The hand in use's copy is the store's own fields, as the pose and the UI read them (`boardCurvedAdjustments`, the six
 * move fields and `handMove` of `keyOverrides`, `boardHandPoseMoves`, `boardThumbMoves` and `thumbSwitchDeltas` of the
 * board, its `neitherPlacesByBoard`, `boardHeightRaiseMm`, `welledHeightsByBoard` and its welled part seats). Every
 * other hand the board was posed under in the session is held beside them, whole (`HandSetCopy`), until a hand change
 * makes it the hand in use again.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts`; `KeyboardState` picks it up through `extends`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHandSetId } from './lykillBoard.handSets';
import type { LykillKeyAdjustment, NeitherPlace } from './lykillBoard';
import type { LykillWelledHeight } from './lykillBoard.welledLayout';
import type { KeyOverride } from './keyboardTypes.keyOverride';
import type { ThumbBoardAdjustments } from './keyboardTypes.thumbDeltas';
import type { EnginePartSeats } from './keyboardTypes.partSeat';

/** One hand's working copy of the open board (see the file's head), each field the store's of that name for the board. */
export interface HandSetCopy {
  /** `boardCurvedAdjustments`: the board's finger moves under the hand, as the load held them. */
  curvedAdjustments: Record<string, LykillKeyAdjustment>;
  /** `boardHandPoseMoves`: the board's flat Hand Pose moves under the hand. */
  handPoseMoves: Record<string, LykillKeyAdjustment>;
  /** `boardThumbMoves[board]`: the board's thumb moves under the hand. */
  thumb: ThumbBoardAdjustments | undefined;
  /** `thumbSwitchDeltas[board]`: the user's thumb moves over them. */
  userThumb: ThumbBoardAdjustments | undefined;
  /** The user's own moves over the pose, by key: each key override's six move fields and its `handMove`, alone. */
  userMoves: Record<string, KeyOverride>;
  /** `neitherPlacesByBoard[board]`: the neither places the session wrote under the hand. */
  neitherPlaces: Record<string, NeitherPlace> | undefined;
  /** `boardHeightRaiseMm`: the welled raise over the least. */
  raiseMm: number;
  /** `welledHeightsByBoard[board]`: the stored height the builds solved under the hand. */
  height: LykillWelledHeight | undefined;
  /** `partSeatsByBoard[board].welled`: the parts' welled seats the session set under the hand. */
  welledPartSeats: EnginePartSeats | undefined;
}

/** The store's fields of the working copies per hand. Session state: never saved, never in an undo snapshot. */
export interface HandSetCopiesState {
  /** The open board's working copies of every hand it was posed under in the session other than the hand in use, by set id. */
  heldHandSetCopies: Record<LykillHandSetId, HandSetCopy>;
  /** The hands whose working copy of the open board was edited since the board's open or the last Save under that hand. */
  editedHandSets: LykillHandSetId[];
}
