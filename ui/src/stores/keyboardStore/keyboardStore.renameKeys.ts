/**
 * THE RENAMER: a board and a map of old key ids to new ones, and every section keyed by a key id or holding one,
 * rewritten in the same act. A key id is its name (`keyboardStore.offPcbSwitches.keyName.ts`); renaming a key carries
 * everything keyed by it, so nothing is left under the old id.
 *
 * THE BOARD (`renameBoardKeys`), every section the schema keys by a key id or that holds one:
 * - `switches[].id`, and the deleted switches a shown board carries (`deletedSwitchesOf`);
 * - `assignment.hands.*`: `columns`, `homeKeys`, `thumbRows`, `thumbs`, `primaryThumb`, `neither`;
 * - `hardware.primaryThumb` (set by the loader on a loaded board);
 * - `keymap.layers[].bindings` (keyed by id) and `keymap.handAssigned`;
 * - `welled.seats`, `welled.thumbShape[hand]` (`primaryKeyId`, each key's `keyId` and `ridesKeyId`);
 * - in EVERY hand set the file holds (`handSets[id]`, not only the active one): `adjustments.keyOverrides`,
 *   `thumb.switches`, `neitherPlaces` and `handPoseMoves`.
 * A part's seat names no key (it rides the half's anchor), so it needs nothing.
 * The spec table (`keySpecs`) is by index and the key's place in the list is unchanged, so it needs nothing.
 *
 * THE STORE'S FIELDS (`renameKeysInFields`), the id-keyed state the session holds for a board beyond its file, over
 * the live state or an undo snapshot alike (a field the object lacks is left out):
 * `keyOverrides`, `boardCurvedAdjustments`, `boardHandPoseMoves`, `boardThumbMoves[board]`, `thumbSwitchDeltas[board]`,
 * `boardThumbShapes[board]`, `offPcbSwitchesByBoard[board]`, `removedNativeSwitchIdsByBoard[board]`,
 * `assignmentEditsByBoard[board]`, `neitherPlacesByBoard[board]`, `keymapEditsByBoard[board]`, the
 * sculpted notch maps written on the board (a notch is named by its keys joined with `/`), every held hand's working
 * copy (`heldHandSetCopies`, the hands not in use), `selectedKeyId`, `selectedMembers` (its keys) and `selectedGhostId`.
 *
 * REFUSED, and named (`keyRenameRefusal`): a map naming an id the board does not hold, a new id that is empty, and a
 * map that would give two keys one id (two keys renamed to the same id, or a key renamed to the id of a key that
 * keeps its own). The map is applied at once, so keys may trade names (`A` to `B` and `B` to `A`).
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  LykillBoard, LykillHandAssignment, LykillKeymap,
  LykillSwitch
} from '@/types/lykillBoard';
import type { ThumbBoardAdjustments } from '@/types/keyboardTypes.thumbDeltas';
import type { AssignmentEdit } from '@/types/keyboardTypes.assignmentEdits';
import type { SculptedModeMap } from '@/types/keyboardTypes.sculptedEdits';
import type { KeyboardState } from './types';
import { deletedSwitchesOf, withDeletedSwitches } from '@/types/lykillBoard.deleted';
import type { LykillThumbShape, LykillThumbShapes, LykillWelledLayout } from '@/types/lykillBoard.welledLayout';
import type { LykillHandSet } from '@/types/lykillBoard.handSets';
import type { HandSetCopy } from '@/types/keyboardTypes.handSetCopies';

/** Old key id to new. An entry whose two ids are the same renames nothing. */
export type KeyRenameMap = ReadonlyMap<string, string>;

/** A key id under the map: its new id, or itself where the map does not name it. */
type Rename = (id: string) => string;

const renameOf = (map: KeyRenameMap): Rename => (id) => map.get(id) ?? id;

/**
 * Why `map` cannot rename the keys `held` (every id the board holds, its deleted and added keys too), or null when it
 * can (see the file's head).
 */
export function keyRenameRefusal(held: Iterable<string>, map: KeyRenameMap): string | null {
  const ids = new Set(held);
  const unknown = [...map.keys()].filter((id) => !ids.has(id));
  if (unknown.length > 0) return `the rename names ${unknown.join(', ')}, which the board does not hold`;
  const empty = [...map].filter(([, to]) => to.trim() === '').map(([from]) => from);
  if (empty.length > 0) return `the rename gives ${empty.join(', ')} no id`;
  const rename = renameOf(map);
  const holderOf = new Map<string, string>();
  const clashes: string[] = [];
  for (const id of ids) {
    const to = rename(id);
    const other = holderOf.get(to);
    if (other !== undefined) clashes.push(`${other} and ${id} would both be ${to}`);
    else holderOf.set(to, id);
  }
  return clashes.length > 0 ? `the rename gives two keys one id: ${clashes.join('; ')}` : null;
}

/** `record` with each key renamed, in its own order. */
function renameKeysOf<V>(record: Readonly<Record<string, V>>, rename: Rename): Record<string, V> {
  return Object.fromEntries(Object.entries(record).map(([id, value]) => [rename(id), value]));
}

/** One hand's assignment with its keys renamed. */
export function renameHandKeys(hand: LykillHandAssignment, rename: Rename): LykillHandAssignment {
  const columns = Object.fromEntries(Object.entries(hand.columns).map(([column, ids]) => [column, (ids ?? []).map(rename)]));
  const homeKeys = Object.fromEntries(Object.entries(hand.homeKeys).map(([column, id]) => [column, id === undefined ? id : rename(id)]));
  return {
    ...hand,
    columns,
    homeKeys,
    thumbRows: hand.thumbRows.map((row) => row.map(rename)),
    thumbs: hand.thumbs.map(rename),
    ...(hand.primaryThumb === undefined ? {} : { primaryThumb: rename(hand.primaryThumb) }),
    neither: hand.neither.map(rename),
  };
}

function renameKeymap(keymap: LykillKeymap, rename: Rename): LykillKeymap {
  return {
    ...keymap,
    layers: keymap.layers.map((layer) => ({ ...layer, bindings: renameKeysOf(layer.bindings, rename) })),
    ...(keymap.handAssigned === undefined ? {} : { handAssigned: keymap.handAssigned.map(rename) }),
  };
}

function renameThumbMoves(moves: ThumbBoardAdjustments, rename: Rename): ThumbBoardAdjustments {
  return { ...moves, switches: renameKeysOf(moves.switches, rename) };
}

function renameThumbShape(shape: LykillThumbShape, rename: Rename): LykillThumbShape {
  return {
    ...shape,
    primaryKeyId: rename(shape.primaryKeyId),
    keys: shape.keys.map((k) => ({
      ...k, keyId: rename(k.keyId), ...(k.ridesKeyId === undefined ? {} : { ridesKeyId: rename(k.ridesKeyId) }),
    })),
  };
}

function renameThumbShapes(shapes: LykillThumbShapes, rename: Rename): LykillThumbShapes {
  return Object.fromEntries(Object.entries(shapes).map(([hand, shape]) => [hand, shape && renameThumbShape(shape, rename)]));
}

function renameWelled(welled: LykillWelledLayout, rename: Rename): LykillWelledLayout {
  return {
    ...welled,
    seats: renameKeysOf(welled.seats, rename),
    ...(welled.thumbShape ? { thumbShape: renameThumbShapes(welled.thumbShape, rename) } : {}),
  };
}

/** One hand set with its keys renamed: its finger moves, thumb moves, neither places and Hand Pose moves. */
function renameHandSet(set: LykillHandSet, rename: Rename): LykillHandSet {
  const keyOverrides = set.adjustments?.keyOverrides;
  return {
    ...set,
    ...(set.adjustments ? { adjustments: { ...set.adjustments, ...(keyOverrides ? { keyOverrides: renameKeysOf(keyOverrides, rename) } : {}) } } : {}),
    ...(set.thumb ? { thumb: renameThumbMoves(set.thumb, rename) } : {}),
    ...(set.neitherPlaces ? { neitherPlaces: renameKeysOf(set.neitherPlaces, rename) } : {}),
    ...(set.handPoseMoves ? { handPoseMoves: renameKeysOf(set.handPoseMoves, rename) } : {}),
  };
}

/** One hand's working copy (`HandSetCopy`) with its keys renamed. */
function renameHandSetCopy(copy: HandSetCopy, rename: Rename): HandSetCopy {
  return {
    ...copy,
    curvedAdjustments: renameKeysOf(copy.curvedAdjustments, rename),
    handPoseMoves: renameKeysOf(copy.handPoseMoves, rename),
    thumb: copy.thumb && renameThumbMoves(copy.thumb, rename),
    userThumb: copy.userThumb && renameThumbMoves(copy.userThumb, rename),
    userMoves: renameKeysOf(copy.userMoves, rename),
    neitherPlaces: copy.neitherPlaces && renameKeysOf(copy.neitherPlaces, rename),
  };
}

const renameSwitch = (sw: LykillSwitch, rename: Rename): LykillSwitch => ({ ...sw, id: rename(sw.id) });

/** Every id `board` holds: its switches and the deleted ones it carries. */
export const boardKeyIdsOf = (board: LykillBoard): string[] => [...board.switches, ...deletedSwitchesOf(board)].map((sw) => sw.id);

/** The board as the rename leaves it, or why it cannot be renamed (see the file's head). */
export type BoardRename = { ok: true; board: LykillBoard } | { ok: false; reason: string };

/** `board` with its keys renamed by `map` in every section that holds a key id (see the file's head). */
export function renameBoardKeys(board: LykillBoard, map: KeyRenameMap): BoardRename {
  const refusal = keyRenameRefusal(boardKeyIdsOf(board), map);
  if (refusal !== null) return { ok: false, reason: `${board.id}: ${refusal}` };
  const rename = renameOf(map);
  const primaryThumb = board.hardware.primaryThumb;
  const renamed: LykillBoard = {
    ...board,
    switches: board.switches.map((sw) => renameSwitch(sw, rename)),
    hardware: {
      ...board.hardware,
      ...(primaryThumb ? { primaryThumb: Object.fromEntries(Object.entries(primaryThumb).map(([side, id]) => [side, id === undefined ? id : rename(id)])) } : {}),
    },
    ...(board.assignment ? {
      assignment: {
        ...board.assignment,
        hands: Object.fromEntries(Object.entries(board.assignment.hands).map(([hand, h]) => [hand, h && renameHandKeys(h, rename)])),
      },
    } : {}),
    ...(board.keymap ? { keymap: renameKeymap(board.keymap, rename) } : {}),
    ...(board.welled ? { welled: renameWelled(board.welled, rename) } : {}),
    ...(board.handSets ? { handSets: Object.fromEntries(Object.entries(board.handSets).map(([id, s]) => [id, renameHandSet(s, rename)])) } : {}),
  };
  const deleted = deletedSwitchesOf(board);
  return { ok: true, board: deleted.length === 0 ? renamed : withDeletedSwitches(renamed, deleted.map((sw) => renameSwitch(sw, rename))) };
}

/** The store's fields that hold key ids (see the file's head). */
type KeyRenamedField =
  | 'keyOverrides' | 'boardCurvedAdjustments' | 'boardHandPoseMoves' | 'boardThumbMoves' | 'thumbSwitchDeltas' | 'boardThumbShapes'
  | 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard' | 'assignmentEditsByBoard' | 'neitherPlacesByBoard'
  | 'keymapEditsByBoard' | 'sculptedNotchMapLeft' | 'sculptedNotchMapRight' | 'selectedKeyId' | 'selectedMembers' | 'selectedGhostId'
  | 'heldHandSetCopies';

type KeyRenamedFields = Partial<Pick<KeyboardState, KeyRenamedField>>;

/** `byBoard` with board `boardId`'s entry passed through `f`; as it is where it holds none. */
function onBoard<V>(byBoard: Readonly<Record<string, V>>, boardId: string, f: (value: V) => V): Record<string, V> {
  const value = byBoard[boardId];
  return value === undefined ? byBoard : { ...byBoard, [boardId]: f(value) };
}

function renameAssignmentEdit(edit: AssignmentEdit, rename: Rename): AssignmentEdit {
  return { left: renameHandKeys(edit.left, rename), right: renameHandKeys(edit.right, rename) };
}

/** A sculpted notch map written on `boardId` with its keys renamed; a notch is named by its keys joined with `/`. */
function renameModeMap<M extends string>(
  map: SculptedModeMap<M> | null, boardId: string, rename: Rename,
): SculptedModeMap<M> | null {
  if (!map || map.boardId !== boardId) return map;
  const name = (id: string) => id.split('/').map(rename).join('/');
  return { ...map, modes: Object.fromEntries(Object.entries(map.modes).map(([id, mode]) => [name(id), mode])) };
}

/**
 * `fields` (the live state or an undo snapshot) with board `boardId`'s keys renamed by `map` in every field it carries
 * (see the file's head). The map is not checked here: the caller checks it once over the board (`keyRenameRefusal`).
 */
export function renameKeysInFields<T extends KeyRenamedFields>(fields: T, boardId: string, map: KeyRenameMap): T {
  const rename = renameOf(map);
  const next: KeyRenamedFields = {};
  const f = fields as KeyRenamedFields;
  if (f.keyOverrides) next.keyOverrides = renameKeysOf(f.keyOverrides, rename);
  if (f.boardCurvedAdjustments) next.boardCurvedAdjustments = renameKeysOf(f.boardCurvedAdjustments, rename);
  if (f.boardHandPoseMoves) next.boardHandPoseMoves = renameKeysOf(f.boardHandPoseMoves, rename);
  if (f.boardThumbMoves) next.boardThumbMoves = onBoard(f.boardThumbMoves, boardId, (m) => renameThumbMoves(m, rename));
  if (f.thumbSwitchDeltas) next.thumbSwitchDeltas = onBoard(f.thumbSwitchDeltas, boardId, (m) => renameThumbMoves(m, rename));
  if (f.boardThumbShapes) next.boardThumbShapes = onBoard(f.boardThumbShapes, boardId, (s) => renameThumbShapes(s, rename));
  if (f.offPcbSwitchesByBoard) next.offPcbSwitchesByBoard = onBoard(f.offPcbSwitchesByBoard, boardId, (list) => list.map((sw) => renameSwitch(sw, rename)));
  if (f.removedNativeSwitchIdsByBoard) next.removedNativeSwitchIdsByBoard = onBoard(f.removedNativeSwitchIdsByBoard, boardId, (ids) => ids.map(rename));
  if (f.assignmentEditsByBoard) next.assignmentEditsByBoard = onBoard(f.assignmentEditsByBoard, boardId, (e) => renameAssignmentEdit(e, rename));
  if (f.neitherPlacesByBoard) next.neitherPlacesByBoard = onBoard(f.neitherPlacesByBoard, boardId, (p) => renameKeysOf(p, rename));
  // Every held copy is of the open board (a board change empties the map), so the rename runs over each.
  if (f.heldHandSetCopies) next.heldHandSetCopies = Object.fromEntries(Object.entries(f.heldHandSetCopies).map(([id, c]) => [id, renameHandSetCopy(c, rename)]));
  if (f.keymapEditsByBoard) next.keymapEditsByBoard = onBoard(f.keymapEditsByBoard, boardId, (k) => renameKeymap(k, rename));
  if (f.sculptedNotchMapLeft !== undefined) next.sculptedNotchMapLeft = renameModeMap(f.sculptedNotchMapLeft, boardId, rename);
  if (f.sculptedNotchMapRight !== undefined) next.sculptedNotchMapRight = renameModeMap(f.sculptedNotchMapRight, boardId, rename);
  if (typeof f.selectedKeyId === 'string') next.selectedKeyId = rename(f.selectedKeyId);
  if (f.selectedMembers) next.selectedMembers = f.selectedMembers.map((m) => (typeof m === 'string' ? rename(m) : m));
  if (typeof f.selectedGhostId === 'string') next.selectedGhostId = rename(f.selectedGhostId);
  return { ...fields, ...next };
}
