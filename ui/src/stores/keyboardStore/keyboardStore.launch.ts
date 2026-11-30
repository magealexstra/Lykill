/**
 * The launch's board: every launch opens one board drawn at random from the boards Matrix's Welled level lists
 * (`isListedIn`: a layout board that curves), always random, and opens it welled. A PCB board and a flat-only board
 * are never drawn: each is opened from its own Matrix level. Nothing is restored at page load (a project is opened by
 * hand from the header), so this open is the only one a launch makes, called once from `main.tsx` before the first
 * render. It is `openLaunchBoard`, the store's one board open with the launch flag: built to the walls stage and no
 * further, the case and the faceplate in one texture drawn from `TEXTURES`, Matrix left at its top level.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { listBoards } from '@/data/boardLoader';
import { TEXTURES } from '@/types/keyboardTypes.texture';
import { appendLog } from '@/stores/logStore';
import { useKeyboardStore } from './index';
import { isListedIn } from './keyboardStore.matrixLevel';

/** One of `items`, drawn at random. */
function oneOf<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Opens a random welled board in a random texture (the pair stands only on a board whose file has no `textures` block);
 * nothing opens when the Welled level lists no board. The open runs before the first render, so a throw from it is caught here and
 * named in the log by its board, and the app mounts with whatever the open left: never a blank page.
 */
export function openLaunchBoardAtRandom(): void {
  const boards = listBoards().filter((listed) => isListedIn(listed, 'welled'));
  if (boards.length === 0) return;
  const board = oneOf(boards);
  const texture = oneOf(TEXTURES).id;
  // The draw is posted to the dev server's log before the open, so a page that hangs still names its board at
  // GET /api/lykill/log. Dev only; nothing in a build.
  if (import.meta.env.DEV) {
    void fetch('/api/lykill/log', {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, keepalive: true,
      body: `launch ${board.id} texture ${texture} (posted before the open)`,
    }).catch(() => undefined);
  }
  try {
    useKeyboardStore.getState().openLaunchBoard(board.id, texture);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    appendLog({ level: 'error', source: 'engine', message: `the launch's open of ${board.id} threw: ${reason}` });
  }
}
