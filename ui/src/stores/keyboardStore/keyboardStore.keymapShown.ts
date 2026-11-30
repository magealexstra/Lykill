/**
 * The keymap as shown. THE SEAM: the keymap a board shows is its file's with the session's edit of it on top
 * (`keymapEditsByBoard`), and the loaded board is never written. Every reader of the shown keymap (the keycaps'
 * legends through `resolveRenderBoard`, the overlay, the save, the dev API's read) reads it through
 * `shownKeymapOf` and `withShownKeymap`, or through the hooks and getters of `keyboardStore.keymapShown.access.ts`.
 * `withShownKeymap` hands back the same object for the same inputs, so a memo keyed on the board holds.
 *
 * Pure: no store imports and no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeymapEditState } from '@/types/keyboardTypes.keymapEdit';
import type { LykillBoard, LykillKeymap } from '@/types/lykillBoard';

/** The edits a reader holds: by board id. */
export type KeymapEdits = KeymapEditState['keymapEditsByBoard'];

const boardOfEdit = new WeakMap<LykillBoard, WeakMap<LykillKeymap, LykillBoard>>();

/** The keymap `board` shows: the session's edit of it when there is one, else the file's; undefined with neither. */
export function shownKeymapOf(edits: KeymapEdits, board: Pick<LykillBoard, 'id' | 'keymap'> | null | undefined): LykillKeymap | undefined {
  if (!board) return undefined;
  return edits[board.id] ?? board.keymap;
}

/** `board` carrying the keymap it shows; the board itself when it has no edit. Pure; the same board for the same board and edit. */
export function withShownKeymap(edits: KeymapEdits, board: LykillBoard): LykillBoard {
  const edit = edits[board.id];
  if (!edit) return board;
  const byEdit = boardOfEdit.get(board) ?? new WeakMap<LykillKeymap, LykillBoard>();
  boardOfEdit.set(board, byEdit);
  const held = byEdit.get(edit);
  if (held) return held;
  const made = { ...board, keymap: edit };
  byEdit.set(edit, made);
  return made;
}

/** `edits` with board `boardId`'s entry set to `keymap`, or taken off (`null`: the file's keymap shows). */
export function withKeymapEdit(edits: KeymapEdits, boardId: string, keymap: LykillKeymap | null): KeymapEdits {
  if (keymap === null) {
    if (!(boardId in edits)) return edits;
    const rest = { ...edits };
    delete rest[boardId];
    return rest;
  }
  return { ...edits, [boardId]: keymap };
}
