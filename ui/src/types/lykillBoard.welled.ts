/**
 * The board file's welled layout (`LykillWelledLayout`): the well's own seat list, apart from the flat
 * switches, with the thumb shape beside it.
 *
 * A board with a `welled` block is posed from its seats (`seatedBoardOf`): a flat edit after the first save never
 * reaches the well. A board with none is posed from flat (the first build); its seats are the flat seats, which is
 * what a save writes.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from './lykillBoard';
import { deletedSwitchesOf, withDeletedSwitches } from './lykillBoard.deleted';
import type { LykillHandSet } from './lykillBoard.handSets';
import type { LykillSwitchPlacement, LykillThumbShapes, LykillWelledLayout } from './lykillBoard.welledLayout';

/**
 * A hand set's welled moves as the app carries them between the file, the store and a save: the finger moves
 * (`adjustments`) and the thumb moves (`thumb`) of one hand's set.
 */
export type LykillWelledMoves = Pick<LykillHandSet, 'adjustments' | 'thumb'>;

/** The flat seat of each switch (`x`, `y`, `rotationDeg`), by switch id: the first build's seat list. */
function flatSeatsOf(switches: readonly LykillSwitch[]): Record<string, LykillSwitchPlacement> {
  return Object.fromEntries(switches.map((sw) => [sw.id, { x: sw.x, y: sw.y, rotationDeg: sw.rotationDeg }]));
}

/** The board's welled thumb cluster shapes, or undefined (none, or no welled layout). */
export const welledThumbShapeOf = (board: LykillBoard): LykillThumbShapes | undefined => board.welled?.thumbShape;

/**
 * `board` with `shapes` as its welled thumb shapes (undefined: none). A board with no welled layout gets the first
 * build's (its flat seats), so the shapes have a layout to sit in; its pose is the same as from flat.
 */
export function withWelledThumbShape(board: LykillBoard, shapes: LykillThumbShapes | undefined): LykillBoard {
  if (!board.welled && !shapes) return board;
  const layout: LykillWelledLayout = { seats: board.welled?.seats ?? flatSeatsOf(board.switches) };
  return { ...board, welled: shapes ? { ...layout, thumbShape: shapes } : layout };
}

const seatedCache = new WeakMap<LykillBoard, LykillBoard>();

/**
 * The board as the well poses it: each switch at its seat in `welled.seats` (`x`, `y`, `rotationDeg`); a switch
 * with no seat stays at its flat seat (a board file never has one: the loader refuses a welled file whose key lacks
 * its seat; only a key added in the app and not yet saved lacks it). `board` itself when it has no welled
 * layout (the first build: posed from flat). Every other field of a switch is kept.
 */
export function seatedBoardOf(board: LykillBoard): LykillBoard {
  const seats = board.welled?.seats;
  if (!seats) return board;
  const cached = seatedCache.get(board);
  if (cached) return cached;
  const seatedOf = (sw: LykillSwitch): LykillSwitch => {
    const seat = seats[sw.id];
    return seat && (seat.x !== sw.x || seat.y !== sw.y || seat.rotationDeg !== sw.rotationDeg)
      ? { ...sw, x: seat.x, y: seat.y, rotationDeg: seat.rotationDeg }
      : sw;
  };
  // The switches the user deleted keep their seats in the list, and are seated like the rest (`deletedSwitchesOf`).
  const seated = withDeletedSwitches({ ...board, switches: board.switches.map(seatedOf) }, deletedSwitchesOf(board).map(seatedOf));
  seatedCache.set(board, seated);
  return seated;
}
