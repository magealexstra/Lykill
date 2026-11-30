/**
 * boardSave.partSeats -- THE PART SEATS A SAVE WRITES (`lykillBoard.partSeat.ts`, THE ANCHOR): each wall seat and each
 * faceplate seat measured from its half's anchor, stamped with that anchor as it stands (`LykillPartSeat.anchor`: a
 * welled half's thumb anchor as drawn under the hand in use, `halfAnchorOf`; a flat half's own origin), so the load can
 * tell a change of the computation from a change of the hand (`boardSave.partSeatHold.ts`). A seat rides the anchor as
 * it stands, so the stamp is the anchor now. A wall part held as a pose (no wall holds it) is in the half's own frame
 * and written as it is.
 *
 * A part's FLAT seat is the board's, written on its part record (`partRecordsToSave`, `boardSave.workingSet.ts`). Its
 * WELLED seat is the active hand's, written into that hand's set alone (`handSetPartSeatsToSave`): the seats of the
 * hand's own set, every seat the session placed or moved under the hand, and, at the first Save under a hand (the hand
 * has no set of its own yet), every seat it borrowed down the chain, as it rides the anchor: the set is copied on write
 * from whatever the hand opened on. A borrowed seat left untouched under a hand that has its own set stays borrowed.
 * A borrowed seat the user reset to no seat under the hand is written as an empty entry (`{}`: no seat under this
 * hand, `LykillHandSet.partSeats`), which stops the chain at the hand; an empty entry the hand's own set already
 * holds is kept. No other part gets one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPartEngine, LykillPartSeats, LykillStampPose } from '@/types/lykillBoard';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { SEAT_KEYS, type PartInstance } from '@/types/keyboardTypes.partSeat';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { fileSeatOf } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { handSetIdOf, resolvedHandSetOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import { halfAnchorOf } from '@/components/viewport/boardWellPose/boardWellPose.anchor';
import { HALF_ORIGIN, anchorStampOf } from '@/components/viewport/mountToWall/mountToWall.anchor';
import { isWallSeat, mergedPartSeats, seatForHalf } from '@/components/viewport/mountToWall/mountToWall.seat';
import { heldAsIs, seatKeySideOf } from './boardSave.partSeatHold';

/**
 * The seats of `part` for `engine` as the session shows them on `board`: the project's over the file's (`fileSeatOf`:
 * the board's flat seat, the hand in use's welled one), a part on Left or Right with that half's seat alone (the seat
 * shape carries the half). `undefined` with none: that engine lands the part at its landing point.
 */
export function partSeatsAsShown(k: KeyboardState, board: LykillBoard, part: PartInstance, engine: LykillPartEngine): LykillPartSeats | undefined {
  const merged = mergedPartSeats(fileSeatOf(board, part.id, engine), engineSeatsOf(k.partSeatsByBoard, board.id, engine)?.[part.id]);
  const own = part.halves === 'both' ? null : seatForHalf(merged, part.halves, false);
  const halves: LykillPartSeats = part.halves === 'both' ? merged : own ? { [part.halves]: own } : {};
  return Object.keys(halves).length > 0 ? halves : undefined;
}

/** The stamp of each half's anchor for `engine` on `board` as `k` holds it (see the file's head), read once a seat asks. */
export function anchorStampsOf(k: KeyboardState, board: LykillBoard, engine: LykillPartEngine): (side: 'left' | 'right') => LykillStampPose {
  const stamps = new Map<'left' | 'right', LykillStampPose>();
  return (side) => {
    let stamp = stamps.get(side);
    if (!stamp) {
      stamp = anchorStampOf(engine === 'welled' ? halfAnchorOf(k, board, side).drawn : HALF_ORIGIN);
      stamps.set(side, stamp);
    }
    return stamp;
  };
}

/**
 * `seats` (the part `part`'s, on `board`) in the new form: each wall seat and, for a part in the faceplate, each plan
 * seat stamped with its half's anchor (`anchorOf`); a wall part held as a pose written as it is. A seat whose stamp
 * the anchor now reads as its own, as the load's hold reads it (`heldAsIs`), keeps that stamp: the anchor has not
 * moved, so a Save with nothing changed writes the stamp the file holds.
 */
export function seatsStamped(
  seats: LykillPartSeats, part: PartInstance, board: LykillBoard, anchorOf: (side: 'left' | 'right') => LykillStampPose,
): LykillPartSeats {
  const next: LykillPartSeats = {};
  for (const key of SEAT_KEYS) {
    const one = seats[key];
    if (!one) continue;
    if (!isWallSeat(one) && !part.faceplate) {
      next[key] = one;
      continue;
    }
    const now = anchorOf(seatKeySideOf(key, board.topology.bodies));
    next[key] = { ...one, anchor: one.anchor && heldAsIs(part, one, now) ? one.anchor : now };
  }
  return next;
}

/**
 * THE ACTIVE HAND'S WELLED PART SEATS a Save of `board` writes into the hand's set (`LykillHandSet.partSeats`, by part
 * id), or `undefined` where it writes none (see the file's head for which). With `stamped` (a Save and an export) each
 * seat is stamped with its half's anchor as drawn under the hand in use, and a first Save under the hand copies the
 * borrowed seats in; without (the unsaved reader) the seats are read as they are held, and a borrowed seat no one moved
 * is left out, being no edit. A part the hand borrows whose seat the session reset to none, and an empty entry the
 * hand's own set holds, are written as an empty entry.
 */
export function handSetPartSeatsToSave(board: LykillBoard, stamped: boolean): Record<string, LykillPartSeats> | undefined {
  const k = useKeyboardStore.getState();
  const set = resolvedHandSetOf(board, handSetIdOf(k));
  const copyBorrowed = stamped && set.own === undefined;
  const project = engineSeatsOf(k.partSeatsByBoard, board.id, 'welled');
  const anchorOf = anchorStampsOf(k, board, 'welled');
  const out: Record<string, LykillPartSeats> = {};
  for (const part of k.parts) {
    const pick = set.partSeats[part.id];
    const written = pick?.from === 'own' || project?.[part.id] !== undefined || (copyBorrowed && pick !== undefined);
    if (!written) continue;
    const seats = partSeatsAsShown(k, board, part, 'welled');
    if (seats) out[part.id] = stamped ? seatsStamped(seats, part, board, anchorOf) : seats;
    // No seat shown: the user reset a borrowed seat (the project holds its entry), or the hand's own entry is the empty one.
    else if (pick && (pick.from === 'own' ? !SEAT_KEYS.some((key) => pick.value[key]) : project?.[part.id] !== undefined)) out[part.id] = {};
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
