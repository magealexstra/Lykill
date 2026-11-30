/**
 * boardSave.partSeatHold -- THE LOAD'S HOLD of the welled part seats of the hand in use (`lykillBoard.partSeat.ts`, THE
 * ANCHOR).
 *
 * The welled seats are the active hand set's (`resolvedHandSetOf`), each entry picked down the chain (the hand's own
 * set, its size's, the board's default set). A seat carries the half's anchor it was measured from
 * (`LykillPartSeat.anchor`), and its set the hand it was recorded under (`LykillHandSet.stamp`).
 * - A seat of THE HAND'S OWN SET is held: each half's anchor is computed again under the set's stamp
 *   (`stateAtHand`; the board's own settings as its open leaves them) at the height the set saved
 *   (`halfAnchorAtOpen`, so a seat is never solved again for the height alone). Where it is the seat's stamp, the seat
 *   is read as it is; where it is not, the computation under it changed, and the seat is solved again over the anchor as
 *   computed now so the part holds its place: a faceplate part's pose in the anchor's frame, a floor part's place in
 *   plan, a wall part's place along its wall (its depth is its wall's, as ever).
 * - A BORROWED seat (from the size's set or the default set) belongs to another hand's stamp: it is read as its set has
 *   it and rides the anchor as drawn under the hand in use, as a change of hand carries every seat. Nothing solves it
 *   again.
 * The seats so held are the file's welled seats under the hand from then on (`holdFileSeats`, read by `fileSeatOf`).
 *
 * A flat seat is the board's, measured from the half's own origin, which no computation moves: never held. A wall part
 * held as a pose carries no anchor and is read as it is. A re-solve writes one log line (`logMovesResolved`), as the
 * saved moves' does; an own seat that cannot be held (its set caches no least) is the bar's line.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPartPlanSeat, LykillPartRecord, LykillPartSeat, LykillPartSeats, LykillStampPose } from '@/types/lykillBoard';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { SEAT_KEYS, type SeatKey } from '@/types/keyboardTypes.partSeat';
import { defaultShift, sameDefault } from '@/stores/keyboardStore/keyboardStore.moveCompose';
import { logMovesResolved } from '@/stores/keyboardStore/keyboardStore.savedMoveStamp';
import { partHandOf } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { handSetIdOf, resolvedHandSetOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { standsOnSurface } from '@/data/wallPartKinds';
import { stateAtHand } from './boardSave.stamp';
import { halfAnchorAtOpen } from '@/components/viewport/boardWellPose/boardWellPose.anchor';
import { anchorStampOf, stampMatrixOf, type AnchorMatrix } from '@/components/viewport/mountToWall/mountToWall.anchor';
import { hasOneBody, isWallSeat } from '@/components/viewport/mountToWall/mountToWall.seat';
import { wallSeatReanchored } from '@/components/viewport/mountToWall/mountToWall.wallSeat';
import { faceplateBandPoseOf, faceplateSeatOfPose } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { holdFileSeats } from '@/components/viewport/mountToWall/mountToWall.seatHold';

/** The half whose anchor a seat under `key` is measured from on a board of `bodies`: a half's own entry its half's; a
 * `both` entry the left half's (a right-only board's, the right's: its one body). */
export function seatKeySideOf(key: SeatKey, bodies: readonly string[]): 'left' | 'right' {
  if (key !== 'both') return key;
  return hasOneBody(bodies) && !bodies.includes('left') && bodies.includes('right') ? 'right' : 'left';
}

/** The part a record is, as the seat's reading needs it: a standing part (a floor part) or any other. */
const isStanding = (record: LykillPartRecord): boolean => standsOnSurface(record);

/**
 * `seat` (in the new form, on `record`'s half of `hand`) solved again from the anchor it was measured from (its stamp)
 * onto the anchor now (`now`, its matrix and its stamp), its place held (see the file's head).
 */
export function seatReanchored(
  record: LykillPartRecord, seat: LykillPartSeat, now: { matrix: AnchorMatrix; stamp: LykillStampPose }, hand: ReturnType<typeof partHandOf>,
): LykillPartSeat {
  const then = seat.anchor as LykillStampPose;
  const thenAt: [number, number] = [then.position[0], then.position[1]];
  const nowAt: [number, number] = [now.matrix[12], now.matrix[13]];
  if (isWallSeat(seat)) return { ...wallSeatReanchored(seat, thenAt, nowAt, hand), anchor: now.stamp };
  if (isStanding(record)) {
    return { ...seat, x: seat.x + thenAt[0] - nowAt[0], y: seat.y + thenAt[1] - nowAt[1], anchor: now.stamp };
  }
  const pose = faceplateBandPoseOf(seat, { matrix: stampMatrixOf(then).elements.slice(), anchor: then });
  const held: LykillPartPlanSeat = faceplateSeatOfPose(pose, { matrix: [...now.matrix], anchor: now.stamp });
  return held;
}

/** A stamp's place this close to the anchor now is the same place, mm: under what a stamp's own rounding can show
 * (`sameDefault`'s). */
const SAME_POINT_MM = 0.0005;

/**
 * Whether `seat` (in the new form) reads the anchor now as it read it when it was saved: a faceplate part reads the
 * anchor's whole frame (`sameDefault`); a wall part and a floor part its point in plan alone (a wall part's place along
 * its wall and a floor part's x and y are all they take of it), so a change of the anchor's height or turn alone leaves
 * them as they are. A Save keeps the stamp of a seat that reads the anchor so (`seatsStamped`), so a Save with nothing
 * changed writes the stamp the open read.
 */
export function heldAsIs(record: LykillPartRecord, seat: LykillPartSeat, now: LykillStampPose): boolean {
  const then = seat.anchor as LykillStampPose;
  if (!isWallSeat(seat) && !isStanding(record)) return sameDefault(then, now);
  return Math.abs(then.position[0] - now.position[0]) <= SAME_POINT_MM && Math.abs(then.position[1] - now.position[1]) <= SAME_POINT_MM;
}

/**
 * `board`'s welled part seats under the hand in use held at load (see the file's head), at `state` (the board's own
 * settings, the hand in use among them). Returns the bar's lines: an own seat that could not be held.
 */
export function holdPartSeats(state: KeyboardState, board: LykillBoard): string[] {
  const bodies = board.topology.bodies;
  const set = resolvedHandSetOf(board, handSetIdOf(state));
  const posing = set.own ? stateAtHand(state, set.own.stamp) : state;
  // Each half's anchor as computed now under the set's stamp, read once an own seat asks for it.
  const anchors = new Map<'left' | 'right', { matrix: AnchorMatrix; stamp: LykillStampPose } | null>();
  const anchorOf = (side: 'left' | 'right'): { matrix: AnchorMatrix; stamp: LykillStampPose } | null => {
    if (!anchors.has(side)) {
      const matrix = halfAnchorAtOpen(posing, board, side, set)?.drawn;
      anchors.set(side, matrix ? { matrix, stamp: anchorStampOf(matrix) } : null);
    }
    return anchors.get(side) ?? null;
  };
  const resolved: string[] = [];
  const unheld: string[] = [];
  const held = new Map<string, LykillPartSeats>();
  for (const [id, pick] of Object.entries(set.partSeats)) {
    const record = board.parts?.find((r) => r.id === id);
    // A borrowed seat rides the anchor as drawn; a seat of no part in the file's list stands as its set has it.
    if (pick.from !== 'own' || !record) {
      held.set(id, pick.value);
      continue;
    }
    const next: LykillPartSeats = { ...pick.value };
    for (const key of SEAT_KEYS) {
      const seat = pick.value[key];
      // A wall part's pose (no wall holds it) is in the half's own frame: no anchor holds it.
      if (!seat?.anchor) continue;
      const side = seatKeySideOf(key, bodies);
      const now = anchorOf(side);
      if (!now) {
        unheld.push(`${id} (${key})`);
        continue;
      }
      if (heldAsIs(record, seat, now.stamp)) continue;
      const shift = defaultShift(seat.anchor, now.stamp);
      next[key] = seatReanchored(record, seat, now, partHandOf(bodies, side));
      resolved.push(`${id}'s seat (welled ${key}, the anchor ${shift.mm.toFixed(2)} mm, ${shift.deg.toFixed(2)} deg)`);
    }
    held.set(id, next);
  }
  holdFileSeats(board, set.hand, held);
  logMovesResolved(board.id, resolved);
  return unheld.length === 0 ? [] : [
    `The ${set.hand} hand set caches no board height, so the anchor its part seats were measured from cannot be read at open; ${unheld.join(', ')} ${unheld.length === 1 ? 'is' : 'are'} read as the file has ${unheld.length === 1 ? 'it' : 'them'}, riding the anchor as drawn, and may stand off where ${unheld.length === 1 ? 'it was' : 'they were'} saved.`,
  ];
}
