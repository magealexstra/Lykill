/**
 * The shown keymap for the readers outside the store: the hook a component reads (`useShownKeymap`), the getter for
 * code that runs on an event (`shownKeymapNow`), and the drop of the edit once a save wrote it. Over the one seam
 * (`keyboardStore.keymapShown.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { LykillKeymap } from '@/types/lykillBoard';
import { shownKeymapOf, withKeymapEdit } from './keyboardStore.keymapShown';

/** The keymap the open board shows (a component's subscription): the session's edit, else the file's. */
export function useShownKeymap(): LykillKeymap | undefined {
  const board = useBoardStore((s) => s.activeBoard);
  const edits = useKeyboardStore((s) => s.keymapEditsByBoard);
  return shownKeymapOf(edits, board);
}

/** The keymap the open board shows now (an event's read). */
export function shownKeymapNow(): LykillKeymap | undefined {
  return shownKeymapOf(useKeyboardStore.getState().keymapEditsByBoard, useBoardStore.getState().activeBoard);
}

/** The file holds the board's keymap now: the session's edit of it goes. */
export function clearSavedKeymapEdit(boardId: string): void {
  const edits = useKeyboardStore.getState().keymapEditsByBoard;
  if (edits[boardId]) useKeyboardStore.setState({ keymapEditsByBoard: withKeymapEdit(edits, boardId, null) });
}
