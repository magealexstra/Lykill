/**
 * boardBuild.removedKeys -- the keys deleted.
 *
 * A save carries `removed`, the ids of the board's switches the user deleted: the file's own and the ones the save
 * adds. Each must be a switch of the board as the save writes it and is listed once. A deleted key keeps its
 * definition: it is written in the file's switches marked `removed: true` (left out of the viewport and the plate), and
 * every block the request carries names it as it names any key (the assignment, the welled seats, moves and thumb
 * shapes, the keymap). A switch the request does not list is written without the mark, so a key brought back loses it.
 * A save that changes a mark writes only a file the loader reads (`assertBoardLoads`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { BoardBuildError, type Json } from './boardBuild.types';

const switchesOf = (board: Json): Json[] => (Array.isArray(board.switches) ? board.switches as Json[] : []);

/** The keys deleted on the board a save writes (an absent list: none). Refused with the reason: an id that is not a
 * switch of `board`, or one listed twice. */
export function checkRemovedSwitches(removed: unknown, board: Json): string[] {
  if (removed === undefined) return [];
  if (!Array.isArray(removed)) throw new BoardBuildError('removed must be a list of switch ids.');
  const ids = new Set(switchesOf(board).map((sw) => sw.id));
  const seen = new Set<string>();
  return removed.map((id: unknown, i: number): string => {
    if (typeof id !== 'string' || id === '') throw new BoardBuildError(`removed[${i}] is not a switch id.`);
    if (!ids.has(id)) throw new BoardBuildError(`The removed switch ${id} is not a switch of the board.`);
    if (seen.has(id)) throw new BoardBuildError(`The removed switch ${id} is listed twice.`);
    seen.add(id);
    return id;
  });
}

/**
 * The board with each switch of `removed` marked `removed: true` and every other switch without the mark; the board
 * itself when no switch's mark changes.
 */
export function withRemovedMarks(board: Json, removed: readonly string[]): Json {
  const marked = new Set(removed);
  const isMarked = (sw: Json): boolean => sw.removed === true;
  const switches = switchesOf(board);
  if (switches.every((sw) => isMarked(sw) === marked.has(sw.id as string))) return board;
  return {
    ...board,
    switches: switches.map((sw) => {
      if (marked.has(sw.id as string)) return isMarked(sw) ? sw : { ...sw, removed: true };
      if (!('removed' in sw)) return sw;
      const rest = { ...sw };
      delete rest.removed;
      return rest;
    }),
  };
}
