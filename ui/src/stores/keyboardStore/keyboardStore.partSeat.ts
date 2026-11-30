/**
 * The board's parts' seats as the store writes them, pure over the state and a seats map: the hand a half's part is
 * seated by (`partHandOf`), the engine a seat is written under (`seatEngineOf`, `shownSeatEngine`), the file's seat
 * (`fileSeatOf`), a move of a half's part written by the edit scope (`partSeatsMoved`: `seatsAfterMove`,
 * `mountToWall.seat.ts`; a part on one half under that half whatever the half selector shows, `seatScopeOf`), the reset
 * to the file's seat (`partSeatsReset`), a part moved to the other half (`partRehomed`), and the half a fit write goes
 * to (`partFitScopeOf`). The store's actions on the parts are `keyboardStore.partSeat.actions.ts`; this file reads no
 * selection, so the mount's readers take it without reaching the store's actions.
 *
 * A PART'S WELLED SEAT IS THE HAND'S: the file's is in the active hand set (`resolvedHandSetOf`, the one read), its flat
 * seat on the part record, the board's. The session's welled seats (`partSeatsByBoard`, a board's `welled` entry) are
 * the hand in use's: the store's per-hand working copies hold each hand's and swap them with the hand, so a seat moved
 * under one hand is never read under another.
 *
 * A PART'S SEAT AND ITS FIT FIGURES ARE PER ENGINE: the flat board and the welled board are built apart, so a seat or a
 * fit written on the engine shown (`seatEngineOf`: the sculpted engine builds a board the well poses or a generator
 * file, the flat engine every other) is written under that engine alone and the other engine's is left as it is.
 * An engine with no seat for a part lands it as it lands an added part (`seatForHalf` answers none). The seat writes
 * are pure over a seats map (`partSeatsMoved`, `partSeatsReset`), so
 * the selection's one writer puts a part's seat into the same write as its keys' (one undo step). A faceplate seat
 * written as `both` from the right half is the right's mirrored onto the left half's anchor, as every `both` seat is.
 * The fields are `keyboardTypes.partSeat.ts`'s.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillPartEngine, LykillPartSeat, LykillPartSeats } from '@/types/lykillBoard';
import {
  SEAT_ENGINES, SEAT_KEYS, type BoardPartSeats, type PartInstance, type PartSeatOverrides, type SeatKey, type SelectedPart,
} from '@/types/keyboardTypes.partSeat';
import { useBoardStore } from '@/stores/boardStore';
import { hasOneBody, mergedPartSeats, sameSeat, seatForHalf, seatsAfterMove } from '@/components/viewport/mountToWall/mountToWall.seat';
import { heldFileSeatsOf } from '@/components/viewport/mountToWall/mountToWall.seatHold';
import { isSculptedEngineBoard, type SculptedEngineState } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import type { MountHand } from '@/components/viewport/mountToWall/mountToWall.types';
import type { FitHalf } from '@/components/viewport/mountToWall/mountToWall.fit';
import { partFlagAnywhere, partFlagOf, partFlagWith, type PartFlag } from '@/components/viewport/mountToWall/mountToWall.partFlags';
import type { KeyboardState } from './types';
import { withBoardSeats, engineSeatsOf } from './keyboardStore.partSeatMap';
import { handSetIdOf, resolvedPartSeatsOf } from './keyboardStore.handSets';
import { useKeyboardStore } from './index';

/** The hand a half's part is seated by: the half's own on a split board, else the board's one body (`left` for a left half
 * saved alone, `right` for a right one, `center` for a unibody). Whether the board has one body is `hasOneBody`: the
 * part's seat is then `both`, in that body's own frame. */
export function partHandOf(bodies: readonly string[] | undefined, side: 'left' | 'right'): MountHand {
  if (!hasOneBody(bodies)) return side;
  return bodies?.includes('left') ? 'left' : bodies?.includes('right') ? 'right' : 'center';
}

/** The engine the board `board` is built by under `state`: the welled engine where the sculpted engine builds it (a
 * generator file, or a board the well poses), else the flat engine. A PCB board is the flat engine's. */
export const seatEngineOf = (state: SculptedEngineState, board: LykillBoard | null | undefined): LykillPartEngine =>
  (isSculptedEngineBoard(state, board) ? 'welled' : 'flat');

/** The engine the board shown is built by: `seatEngineOf` over the loaded board (none while the board in use is not yet
 * the loaded one). */
export function shownSeatEngine(state: SculptedEngineState): LykillPartEngine {
  const { activeBoard, activeBoardId } = useBoardStore.getState();
  return seatEngineOf(state, activeBoard?.id === activeBoardId ? activeBoard : null);
}

/**
 * The board file's seat of the instance `id` for `engine`; `undefined` where the file gives it none for that engine.
 * - `flat`: the part record's (`LykillPartRecord.seat.flat`), the board's, hand-free.
 * - `welled`: the hand in use's (the store's), as the chain picks it from the file's sets: as the load held it
 *   (`heldFileSeatsOf`, `mountToWall.seatHold.ts`: an own seat solved again where its anchor moved), else as the set
 *   the chain gives it from has it (a file read again after a Save, or a hand the load has not held under yet: the
 *   seat rides the anchor as drawn, nothing solved again). Never the part record's.
 */
export function fileSeatOf(board: LykillBoard | null | undefined, id: string, engine: LykillPartEngine): LykillPartSeats | undefined {
  if (!board) return undefined;
  if (engine === 'flat') return board.parts?.find((record) => record.id === id)?.seat?.flat;
  const hand = handSetIdOf(useKeyboardStore.getState());
  const held = heldFileSeatsOf(board, hand);
  return held ? held.get(id) : resolvedPartSeatsOf(board, hand)[id]?.value;
}

/** What a seat write reads: the edit scope (the header's mirror rule), the board's list, and what says which engine
 * builds the board. */
type SeatScopeState = Pick<KeyboardState, 'activeBorderSide' | 'parts'> & SculptedEngineState;

/** Whether the instance `id` stands on one half alone. */
const onOneHalf = (state: Pick<KeyboardState, 'parts'>, id: string): boolean => {
  const halves = state.parts.find((p) => p.id === id)?.halves;
  return halves === 'left' || halves === 'right';
};

/**
 * The scope a seat write of the instance `id` goes by: a part on one half writes that half's own seat whatever the half
 * selector shows (it exists on that half alone, so Left, Right and Both write it the same, under its half, never under
 * `both`); a part on both halves goes by the edit scope.
 */
function seatScopeOf(state: SeatScopeState, id: string): 'left' | 'both' | 'right' {
  const halves = state.parts.find((p) => p.id === id)?.halves;
  return halves === 'left' || halves === 'right' ? halves : state.activeBorderSide;
}

/** The active board's id and the hand `side`'s parts are seated by on it; `null` with no board open. `board` is the
 * loaded file, `null` while the board in use is not yet the loaded one. */
function seatHandOf(side: 'left' | 'right'): { boardId: string; hand: MountHand; oneBody: boolean; board: LykillBoard | null } | null {
  const { activeBoard: board, activeBoardId: boardId } = useBoardStore.getState();
  if (!boardId) return null;
  const open = board?.id === boardId ? board : null;
  return { boardId, hand: partHandOf(open?.topology.bodies, side), oneBody: hasOneBody(open?.topology.bodies), board: open };
}

/**
 * The seats map `all` after `part` moved to `seat` (that half's frame) on the active board, written under the engine
 * shown and as the edit scope says (`seatsAfterMove`: Both writes the left's seat, mirrored on read; a one-body board
 * writes `both`); the other engine's seats are left as they are. `all` itself with no board open. The part arm of the
 * one writer and `setPartSeat` write through it.
 */
export function partSeatsMoved(
  state: SeatScopeState, all: Record<string, BoardPartSeats>, { id, side }: SelectedPart, seat: LykillPartSeat,
): Record<string, BoardPartSeats> {
  const at = seatHandOf(side);
  if (!at) return all;
  const scope = seatScopeOf(state, id);
  const engine = seatEngineOf(state, at.board);
  const before = engineSeatsOf(all, at.boardId, engine)?.[id];
  const after = seatsAfterMove(before, at.hand, seat, scope, at.oneBody);
  return seatsHeld(before, after) ? all : withBoardSeats(all, at.boardId, engine, id, after);
}

/** Whether the project's seats `after` a write hold what `before` held: every entry the same (absent, none, or a seat the
 * same to a micron, `sameSeat`). A move that moved nothing re-reads its seat off the drawn pose and writes it back with
 * float noise in the last digits; that is the seat as it was, so it is no write and no undo step. */
function seatsHeld(before: PartSeatOverrides | undefined, after: PartSeatOverrides): boolean {
  return SEAT_KEYS.every((key) => {
    const was = before?.[key];
    const now = after[key];
    return was === now || (!!was && !!now && sameSeat(was, now));
  });
}

/** Whether the seat the file gives the instance `id` under the hand in use is BORROWED (`resolveHandSet`: from the size's
 * set or the default set, not the hand's own) and holds a seat; only the welled engine has hand sets. */
function borrowsSeat(board: LykillBoard | null, id: string, engine: LykillPartEngine): boolean {
  if (!board || engine !== 'welled') return false;
  const pick = resolvedPartSeatsOf(board, handSetIdOf(useKeyboardStore.getState()))[id];
  return pick !== undefined && pick.from !== 'own' && SEAT_KEYS.some((key) => pick.value[key]);
}

/**
 * The seats map `all` with `part` back at the board file's seat for the engine shown (with none in the file, its
 * landing): the project's entry for that engine cleared as the edit scope says (Both, or a one-body board: the engine's
 * entry; Left or Right: that half's own, the other half kept where it stands). The other engine's seats are left as
 * they are. `all` itself when the project holds no seat of it.
 *
 * A WELLED SEAT THE HAND BORROWS has no seat of the hand's own to go back to: clearing the project's entry would show
 * the borrowed seat again, so the reset writes NONE for the part's seat under the hand (each entry the reset covers
 * set to `null`, the other half kept where it stands), and the Save writes it as an empty entry in the hand's set
 * (`handSetPartSeatsToSave`). Where the file borrows, the reset writes it even with no project entry.
 */
export function partSeatsReset(
  state: SeatScopeState, all: Record<string, BoardPartSeats>, { id, side }: SelectedPart,
): Record<string, BoardPartSeats> {
  const at = seatHandOf(side);
  const engine = seatEngineOf(state, at?.board);
  const borrowed = borrowsSeat(at?.board ?? null, id, engine);
  const current = at ? engineSeatsOf(all, at.boardId, engine)?.[id] : undefined;
  if (!at || (!current && !borrowed)) return all;
  const next: PartSeatOverrides = { ...current };
  const file = borrowed ? fileSeatOf(at.board, id, engine) : undefined;
  // The entries the reset covers: a borrowed file seat under any of them is set to none, not just cleared.
  const covered: SeatKey[] = [];
  if (at.oneBody) {
    delete next.both;
    covered.push('both');
  } else if (onOneHalf(state, id) || state.activeBorderSide === 'both') {
    delete next.both; delete next.left; delete next.right;
    covered.push('both', 'left', 'right');
  } else if (at.hand !== 'center') {
    // A `both` seat (the project's, or the file's a hand borrows) would still seat this half: it goes, the other half
    // kept where it stands as its own seat.
    if (next.both || file?.both) {
      const other = at.hand === 'left' ? 'right' : 'left';
      if (!next[other]) {
        const kept = seatForHalf(mergedPartSeats(fileSeatOf(at.board, id, engine), current), other, false);
        if (kept) next[other] = kept;
      }
      delete next.both;
      covered.push('both');
    }
    delete next[at.hand];
    covered.push(at.hand);
  }
  for (const key of covered) if (file?.[key] && next[key] === undefined) next[key] = null;
  return withBoardSeats(all, at.boardId, engine, id, next);
}

/** `part`, standing on one half, moved to the half `to` alone with its flags as that half reads them (the cut and Cut
 * Through it had on its old half, held as `to`'s own). */
function rehomedFlags(part: PartInstance, to: 'left' | 'right'): PartInstance {
  const from = part.halves;
  const moved = { ...part, halves: to, cut: partFlagWith(undefined, to, partFlagOf(part.cut, from)) };
  return withCutThrough(moved, partFlagWith(undefined, to, partFlagOf(part.cutThrough, from)));
}

/**
 * The fields that move the instance `id`, standing on one half, to the half `to` alone at `seat` (that half's frame):
 * its halves `to`, and the project's seats that half's own on the engine shown, every seat the file holds for another
 * half cleared. The other engine's seat was made for the half the part left, so every seat the file holds for it is
 * cleared and that engine lands the part. The seats map as it is with no board open.
 */
export function partRehomed(
  state: Pick<KeyboardState, 'parts' | 'partSeatsByBoard'> & SculptedEngineState, id: string, to: 'left' | 'right', seat: LykillPartSeat,
): Pick<KeyboardState, 'parts' | 'partSeatsByBoard'> {
  const parts = state.parts.map((p) => (p.id === id ? rehomedFlags(p, to) : p));
  const at = seatHandOf(to);
  if (!at) return { parts, partSeatsByBoard: state.partSeatsByBoard };
  const shown = seatEngineOf(state, at.board);
  let seats = state.partSeatsByBoard;
  for (const engine of SEAT_ENGINES) {
    const file = fileSeatOf(at.board, id, engine);
    const next: PartSeatOverrides = engine === shown ? { [to]: seat } : {};
    for (const key of engine === shown ? ['both', to === 'left' ? 'right' : 'left'] as const : SEAT_KEYS) if (file?.[key]) next[key] = null;
    seats = withBoardSeats(seats, at.boardId, engine, id, next);
  }
  return { parts, partSeatsByBoard: seats };
}

/**
 * The half a fit write of the instance `id` goes to (`fitsWith`): as the seat is written, the edit scope (`seatScopeOf`:
 * a part on one half writes that half's own entry), and `both` on a one-body board. THE SELECTOR GATES THE FIT: Left or
 * Right moves that half's figures alone.
 */
export function partFitScopeOf(state: SeatScopeState, id: string): FitHalf {
  const { activeBoard } = useBoardStore.getState();
  return hasOneBody(activeBoard?.topology.bodies) ? 'both' : seatScopeOf(state, id);
}

/** `part` with its Cut Through flag `flag` (off on every half: the field out). */
export function withCutThrough(part: PartInstance, flag: PartFlag): PartInstance {
  const next = { ...part };
  delete next.cutThrough;
  return flag !== false && partFlagAnywhere(flag) ? { ...next, cutThrough: flag } : next;
}
