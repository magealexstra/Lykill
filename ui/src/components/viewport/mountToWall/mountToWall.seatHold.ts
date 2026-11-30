/**
 * mountToWall.seatHold.ts -- THE HAND'S WELLED PART SEATS AS THE LOAD HELD THEM: the welled seats of the hand in use, as
 * the chain picked them from the board file's sets (`resolveHandSet`), each of the hand's own set solved again at load
 * where the anchor it was measured from has since moved (`boardSave.partSeatHold.ts`), each borrowed one as its set has
 * it (it rides the anchor as drawn). Kept by the board's id and the hand they were held under, with the parts list of
 * the file they were read from: the load's hold runs once for every hand the board is posed under, and each hand's
 * hold is its own. The store's read of a file's welled seat takes them first (`fileSeatOf`) for any board object
 * carrying that same parts list (the loaded file, and the board as shown or as rendered, which keep its list) under
 * that hand, so every reader of the file's seat (the build, the part card's offset, a reset, the Save) reads the held
 * seat. A board keeps each hand's latest hold; a file saved and read back carries a list of its own, so nothing held of
 * the file before is read on it.
 *
 * A flat seat is the board's, measured from the half's own origin, which no hand moves: it is never held.
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPartSeats } from '@/types/lykillBoard';
import type { LykillHandSetId } from '@/types/lykillBoard.handSets';

/** The held welled seats of one board, by the instance's id: every seat the hand's chain gave, held or as it is. */
export type HeldSeats = ReadonlyMap<string, LykillPartSeats>;

/** By board id, then by hand: the parts list the seats were held for, and the seats. */
const held = new Map<string, Map<LykillHandSetId, { parts: LykillBoard['parts']; seats: HeldSeats }>>();

/** Holds `seats` as `board`'s welled seats under the hand `hand` (the load's hold), that hand's hold from then on. */
export function holdFileSeats(board: LykillBoard, hand: LykillHandSetId, seats: HeldSeats): void {
  const byHand = held.get(board.id) ?? new Map<LykillHandSetId, { parts: LykillBoard['parts']; seats: HeldSeats }>();
  byHand.set(hand, { parts: board.parts, seats });
  held.set(board.id, byHand);
}

/**
 * The welled seats the load held for `board` under `hand`, by instance id; `undefined` where it held none for that
 * hand, or held them for another parts list (another file of the board). An instance absent from the map has no welled
 * seat under the hand.
 */
export function heldFileSeatsOf(board: LykillBoard, hand: LykillHandSetId): HeldSeats | undefined {
  const at = held.get(board.id)?.get(hand);
  return at && at.parts === board.parts ? at.seats : undefined;
}
