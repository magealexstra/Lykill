/**
 * keyboardStore.pcbMode -- the PCB-mode selectors, a leaf module of the store: it imports no store file and
 * no viewport file (types, the switch standard and the board listing only), so a store file that only needs
 * a selector (`keyboardStore.offPcbSwitches.pcbClearance.ts`, reached from `selectionActions`, which
 * `boardWellPose` imports) can import it without closing an import cycle.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { boardSwitchTypes } from '@/data/boardSwitchStandard';
import { isPcbTierBoard } from '@/data/boardLoader';
import type { KeyboardState } from './types';

/**
 * Is a PCB rendered -- renderer contract Section 6's PCB mode, as opposed to
 * Custom Flat or Sculpted? The one answer to that question: the key-node path
 * (`KeyboardCanvas.keyNodes.ts`) reads it, and the baseplate column
 * builder reads this same selector.
 *
 * Mode rule: PCB mode is `useStandardPcb && !isCustomErgoUnlocked`,
 * and every setter that enters it also writes `ergonomicMode: 'flat'`
 * (`PCB_MODE_SHAPE_STATE`), so a PCB is always flat and no Ergonomic shape
 * survives hidden underneath it. Choosing Flat never turns a PCB on.
 */
export function selectIsPcbRendered(
  state: Pick<KeyboardState, 'useStandardPcb' | 'isCustomErgoUnlocked'>,
): boolean {
  return Boolean(state.useStandardPcb) && !state.isCustomErgoUnlocked;
}

/**
 * Is the shown board a PCB board that cannot be shown? A PCB rendered for a PCB-tier board
 * whose file lists no switch standard: no default and no fallback, so the key nodes, the PCB
 * and the case are all left out and the viewport says why (`unshowablePcbBoardReason`). A layout-tier board in
 * a PCB-rendered state is not this case. The tier test runs last, only for a board that lists nothing.
 */
export function selectIsPcbBoardUnshowable(
  state: Pick<KeyboardState, 'useStandardPcb' | 'isCustomErgoUnlocked'>,
  board: Pick<LykillBoard, 'id' | 'hardware'> | null | undefined,
): boolean {
  if (!board || !selectIsPcbRendered(state)) return false;
  return boardSwitchTypes(board).length === 0 && isPcbTierBoard(board.id);
}

/** The one line the viewport shows for an unshowable PCB board. */
export function unshowablePcbBoardReason(boardName: string): string {
  return `${boardName}: its file names no switch standard; nothing is shown.`;
}
