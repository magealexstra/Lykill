/**
 * boardBuild.renamedKeys -- the keys renamed.
 *
 * A save carries `renamed`, the file's keys Assign renamed in the session: each id in the file to the id the session holds
 * (a key's id is its cell's name, and Assign renames a key whose cell an act changes). The file's switches are renamed
 * first, and with them the keys inside every hand set the file keeps (the sets the save does not write are kept as
 * they are in the file, so the build renames them); every block the request carries (the assignment, the welled seats
 * and thumb shapes, its hand set, the parts' seats, the keymap, the placements) is already under the new ids and is
 * checked against the switches as renamed, so the file is written whole under the new ids. A save that renames keys writes only a file the loader reads
 * (`assertBoardLoads`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { handSetsRenamed } from '../handSetsRename';
import type { LykillHandSets } from '../../types/lykillBoard.handSets';
import { BoardBuildError, isObject, type Json } from './boardBuild.types';

/** The keys a save renames (absent: none), id in the file to new id. Refused with the reason: an id that is not a switch of
 * the file, a new id that is empty, or a rename that leaves two switches one id. */
export function checkRenamedSwitches(renamed: unknown, board: Json): Map<string, string> {
  if (renamed === undefined) return new Map();
  if (!isObject(renamed)) throw new BoardBuildError('renamed must be an object of switch ids to new ids.');
  const ids = (Array.isArray(board.switches) ? board.switches : []).map((sw) => (sw as Json).id as string);
  const held = new Set(ids);
  const map = new Map<string, string>();
  for (const [from, to] of Object.entries(renamed)) {
    if (!held.has(from)) throw new BoardBuildError(`The renamed switch ${from} is not a switch of the board.`);
    if (typeof to !== 'string' || to.trim() === '') throw new BoardBuildError(`The renamed switch ${from} is given no id.`);
    map.set(from, to);
  }
  const holderOf = new Map<string, string>();
  for (const id of ids) {
    const to = map.get(id) ?? id;
    const other = holderOf.get(to);
    if (other !== undefined) throw new BoardBuildError(`The rename gives two switches one id: ${other} and ${id} would both be ${to}.`);
    holderOf.set(to, id);
  }
  return map;
}

/**
 * The board with its switches renamed by `renamed`, and the keys renamed inside every hand set the file keeps
 * (`handSetsRenamed`: the moves, the neither places, the Hand Pose moves); the board itself when none is renamed.
 */
export function withRenamedSwitches(board: Json, renamed: ReadonlyMap<string, string>): Json {
  if (renamed.size === 0) return board;
  return {
    ...board,
    switches: (Array.isArray(board.switches) ? board.switches : []).map((sw) => {
      const id = (sw as Json).id as string;
      return renamed.has(id) ? { ...(sw as Json), id: renamed.get(id) } : sw;
    }),
    ...(isObject(board.handSets) ? { handSets: handSetsRenamed(board.handSets as unknown as LykillHandSets, renamed) } : {}),
  };
}
