/**
 * exportService -- sides. Which halves an export builds: the halves in play.
 */

import { type KeyboardState } from '@/stores/keyboardStore';
import { isHalfInPlay, selectHalvesInPlay } from '@/stores/keyboardStore/helpers';
import { isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { type DisplayedPlateSide } from '@/components/viewport/shell/shellExport';

/**
 * The halves an export builds: the halves in play (`selectHalvesInPlay`), and on a one-body
 * board the one body in the left slot. There is no export scope of its own, so no half that is out is ever
 * requested from the plate gate (where it has no plate on screen) and none is refused.
 */
export function exportedSides(
  state: Pick<KeyboardState, 'boardHalves' | 'formFactor'>,
  board: Parameters<typeof selectHalvesInPlay>[1],
): DisplayedPlateSide[] {
  const inPlay = selectHalvesInPlay(state, board);
  return (['left', 'right'] as const).filter((side) => isHalfInPlay(inPlay, side) && !(side === 'right' && isSingleBodyBoard(board)));
}
