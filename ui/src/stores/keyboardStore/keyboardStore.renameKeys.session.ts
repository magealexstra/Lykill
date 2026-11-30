/**
 * The renamer over the live session (`keyboardStore.renameKeys.ts` is the rename itself): board `boardId`'s keys
 * renamed by a map in its loaded file (the board store's copy, the open board's too, and the Assign panel's), in every
 * field of the keyboard store keyed by a key id, and in every undo and redo snapshot, in one act.
 *
 * The rename carries the undo history with the board: the loaded file is outside the snapshots, and every snapshot names the
 * keys as the board holds them. The rename is no undo step of its own; an undo after it steps back through the edits
 * under the keys' new names.
 *
 * The file on disk is not written: the board store's copy is the one the session shows until a save writes it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { useBoardStore } from '@/stores/boardStore';
import { useAssignStore } from '@/stores/assignStore';
import { useKeyboardStore } from './index';
import { boardKeyIdsOf, keyRenameRefusal, renameBoardKeys, renameKeysInFields, type KeyRenameMap } from './keyboardStore.renameKeys';

/**
 * Renames board `boardId`'s keys by `map` across the session (see the file's head). Answers why it cannot (the board's
 * file is not loaded, or the map is refused: `keyRenameRefusal` over the file's keys and the keys added in the app),
 * or null once done.
 */
export function renameBoardKeysInSession(boardId: string, map: KeyRenameMap): string | null {
  const file = useBoardStore.getState().boards[boardId];
  if (!file) return `${boardId}: its file is not loaded; nothing renamed`;
  const keyboard = useKeyboardStore.getState();
  const added = (keyboard.offPcbSwitchesByBoard[boardId] ?? []).map((sw) => sw.id);
  const refusal = keyRenameRefusal([...boardKeyIdsOf(file), ...added], map);
  if (refusal !== null) return `${boardId}: ${refusal}`;
  const renamed = renameBoardKeys(file, map);
  if (!renamed.ok) return renamed.reason;
  const board: LykillBoard = renamed.board;

  useBoardStore.setState((s) => ({
    boards: { ...s.boards, [boardId]: board },
    activeBoard: s.activeBoard?.id === boardId ? board : s.activeBoard,
  }));
  useKeyboardStore.setState((s) => ({
    ...renameKeysInFields(s, boardId, map),
    past: s.past.map((snapshot) => renameKeysInFields(snapshot, boardId, map)),
    future: s.future.map((snapshot) => renameKeysInFields(snapshot, boardId, map)),
    ...(s.transactionBaseSnapshot ? { transactionBaseSnapshot: renameKeysInFields(s.transactionBaseSnapshot, boardId, map) } : {}),
  }));
  const assign = useAssignStore.getState();
  if (assign.board?.id === boardId) assign.setBoard(board, assign.hand);
  return null;
}
