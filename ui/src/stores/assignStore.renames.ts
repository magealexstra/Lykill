/**
 * Assign's renames over the session: every rename an Assign act makes goes through `renameKeysForAssign`, which runs
 * the renamer's session form (`renameBoardKeysInSession`: the loaded file, every id-keyed field of the keyboard store,
 * every undo and redo snapshot) and keeps two records beside it.
 *
 * THE UNDO OF A RENAME. The renamer carries the history with the board, so a snapshot names the keys as the board
 * holds them now. An act that renamed keys is one undo step with its rename: the snapshot before it is marked with the
 * act's map (`markRenamingStep`), and an undo back to that snapshot renames the board by the map's inverse
 * (`renameAfterUndo`), so the old names come back with the old data; the redo renames by the map again
 * (`renameAfterRedo`). The marks follow the snapshots through every later rename, which rebuilds them.
 *
 * THE FILE'S IDS. Each key of the board's file by the id it holds in the session, from the first rename until a save
 * writes the file or the file is read again: what the save sends so the server renames the file on disk before it
 * checks the session's edits against it (`fileRenamesOf`), and what Reset Board takes the board back to
 * (`namesBackToFile`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { KeyboardSnapshot } from '@/types/keyboardTypes';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { appendLog } from '@/stores/logStore';
import { boardKeyIdsOf, type KeyRenameMap } from '@/stores/keyboardStore/keyboardStore.renameKeys';
import { renameBoardKeysInSession } from '@/stores/keyboardStore/keyboardStore.renameKeys.session';
import { useAssignStore } from './assignStore';

/** One act's rename: the board and the map it applied going forward. */
interface RenamingStep {
  boardId: string;
  map: KeyRenameMap;
}

/** A snapshot in the undo list: an undo back to it renames by the inverse of the step's map. */
const undoneBy = new WeakMap<KeyboardSnapshot, RenamingStep>();
/** A snapshot in the redo list: a redo to it renames by the step's map. */
const redoneBy = new WeakMap<KeyboardSnapshot, RenamingStep>();

/** Per board, from its first rename: the id each key of its file holds on disk, by the id it holds in the session;
 * `ids` the loaded file's switch ids as the last rename left them, which a file read again does not match. */
const fileIdsByBoard = new Map<string, { ids: string; diskIdOf: ReadonlyMap<string, string> }>();

const switchIdsOf = (file: LykillBoard): string => file.switches.map((sw) => sw.id).join('\n');

/** The record of board `boardId`'s file ids while it still describes the loaded file; undefined once it does not. */
function fileIdsOf(boardId: string): ReadonlyMap<string, string> | undefined {
  const held = fileIdsByBoard.get(boardId);
  const file = useBoardStore.getState().boards[boardId];
  return held && file && held.ids === switchIdsOf(file) ? held.diskIdOf : undefined;
}

/** `marks` carried from the snapshots of `before` to the ones at the same places in `after`. */
function carryMarks(marks: WeakMap<KeyboardSnapshot, RenamingStep>, before: readonly KeyboardSnapshot[], after: readonly KeyboardSnapshot[]): void {
  before.forEach((snapshot, i) => {
    const step = marks.get(snapshot);
    if (step && after[i]) marks.set(after[i], step);
  });
}

/**
 * Board `boardId`'s keys renamed by `map` across the session (see the file's head); why not, or null once done. The
 * undo marks and the file's ids follow.
 */
export function renameKeysForAssign(boardId: string, map: KeyRenameMap): string | null {
  if (map.size === 0) return null;
  const file = useBoardStore.getState().boards[boardId];
  const { past, future } = useKeyboardStore.getState();
  const diskIdOf = fileIdsOf(boardId) ?? (file ? new Map(boardKeyIdsOf(file).map((id) => [id, id])) : undefined);
  const refusal = renameBoardKeysInSession(boardId, map);
  if (refusal !== null) return refusal;
  const after = useKeyboardStore.getState();
  carryMarks(undoneBy, past, after.past);
  carryMarks(redoneBy, future, after.future);
  const renamed = useBoardStore.getState().boards[boardId];
  if (diskIdOf && renamed) {
    fileIdsByBoard.set(boardId, {
      ids: switchIdsOf(renamed),
      diskIdOf: new Map([...diskIdOf].map(([id, disk]) => [map.get(id) ?? id, disk])),
    });
  }
  return null;
}

/** The last undo step, just written by an act that renamed board `boardId`'s keys by `map`, marked as that rename's. */
export function markRenamingStep(boardId: string, map: KeyRenameMap): void {
  const { past } = useKeyboardStore.getState();
  const top = past[past.length - 1];
  if (top) undoneBy.set(top, { boardId, map });
}

const inverseOf = (map: KeyRenameMap): KeyRenameMap => new Map([...map].map(([from, to]) => [to, from]));

/** A rename an undo or a redo owes and the renamer refused: the board's names do not follow its table. Said in the
 * collisions bar and the log. */
function owedRenameRefused(what: string, refusal: string): void {
  const line = `The ${what} could not rename the keys back: ${refusal}`;
  useAssignStore.getState().setRefusal(line);
  appendLog({ level: 'error', source: 'engine', message: line });
}

/** After an undo that restored `restored`: the rename of the step it took back is undone too (see the file's head). */
export function renameAfterUndo(restored: KeyboardSnapshot): void {
  const step = undoneBy.get(restored);
  if (!step) return;
  const refusal = renameKeysForAssign(step.boardId, inverseOf(step.map));
  if (refusal !== null) {
    owedRenameRefused('undo', refusal);
    return;
  }
  const next = useKeyboardStore.getState().future[0];
  if (next) redoneBy.set(next, step);
}

/** After a redo that restored `restored`: the rename of the step it made again is made again too (see the file's head). */
export function renameAfterRedo(restored: KeyboardSnapshot): void {
  const step = redoneBy.get(restored);
  if (!step) return;
  const refusal = renameKeysForAssign(step.boardId, step.map);
  if (refusal !== null) {
    owedRenameRefused('redo', refusal);
    return;
  }
  markRenamingStep(step.boardId, step.map);
}

/** Each key of board `boardId`'s file the session gave a new name: its id on disk to its id now; empty where none has one. */
export function fileRenamesOf(boardId: string): Map<string, string> {
  const diskIdOf = fileIdsOf(boardId);
  return new Map([...(diskIdOf ?? [])].filter(([id, disk]) => id !== disk).map(([id, disk]) => [disk, id]));
}

/** The file holds the session's ids now (a save wrote them): no key differs from it. */
export function clearFileRenames(boardId: string): void {
  fileIdsByBoard.delete(boardId);
}

/**
 * Board `boardId`'s keys back to the ids its file holds on disk, for Reset Board (the board back to its file, the
 * history cleared). A refusal is said in the collisions bar and the log.
 */
export function namesBackToFile(boardId: string): void {
  const back = inverseOf(fileRenamesOf(boardId));
  const refusal = renameKeysForAssign(boardId, back);
  if (refusal !== null) owedRenameRefused('reset', refusal);
}
