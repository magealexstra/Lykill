/**
 * plateCheck.open -- THE ONE PLACE the check opens a board into the store, as the app's board open does.
 *
 * The app re-solves a board file's saved moves at open through a step that registers itself with the store when its
 * module is loaded (`boardSave.stampHold.ts`). The module is imported here, so every open the check makes (the flat
 * pose and the ergonomic pose) runs that step and poses the board as the app does, not with the saved moves as written.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { loadBoard } from '@/data/boardLoader';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import '@/components/studio/boardSave/boardSave.stampHold';

/** Loads `boardId`, makes it the active board and opens its file in the store (the app's order). */
export async function openBoardInStore(boardId: string): Promise<void> {
  await loadBoard(boardId);
  useKeyboardStore.getState().setActiveBoardId(boardId);
  await useBoardStore.getState().loadBoardFile(boardId);
}
