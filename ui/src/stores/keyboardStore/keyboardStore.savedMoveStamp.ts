/**
 * keyboardStore.savedMoveStamp -- what a load says of the saved moves it held (`lykillBoard.stamp.ts`), and the bar's
 * line of a height that cannot stand.
 *
 * A re-solve keeps the board where it was saved, so it is no fault: one line in the collisions bar's `[ LOG ]` tab,
 * naming the moves, the log naming the board (`logMovesResolved`). A move the file carries with no stamp is read over
 * its default as computed now and named in the log too (`logMovesUnstamped`): its next Save stamps it. A height that
 * cannot stand is a caution naming the move (`cannotHoldLine`, a `move_unheld` line the caller adds to the bar's
 * lines as the board's).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { appendLog } from '@/stores/logStore';
import type { CaseFailure } from '@/components/viewport/validation/types';

/** The log line of a load of board `boardId` that solved `moves` again over a changed default: the moves, held where they were saved. */
export function logMovesResolved(boardId: string, moves: readonly string[]): void {
  if (moves.length === 0) return;
  appendLog({
    level: 'note', source: 'engine', boardId,
    message: `The default under ${moves.length === 1 ? 'a saved move' : `${moves.length} saved moves`} changed; solved again so the board stands where it was saved: ${moves.join(', ')}.`,
  });
}

/** The log line of a load of board `boardId` that read `moves` with no stamp: over their default as computed now, stamped at the next Save. */
export function logMovesUnstamped(boardId: string, moves: readonly string[]): void {
  if (moves.length === 0) return;
  appendLog({
    level: 'warn', source: 'engine', boardId,
    message: `${moves.length === 1 ? 'A saved move carries' : `${moves.length} saved moves carry`} no stamp, read over the default as computed now (the next ${__LYKILL_SITE__ ? 'export' : 'Save'} stamps ${moves.length === 1 ? 'it' : 'them'}): ${moves.join(', ')}.`,
  });
}

/**
 * The bar's caution for a height that cannot stand: `move` named, then `why`, the figure against what it passes (`0.9
 * mm is under the least this board needs, 1.6 mm`). The board's line, no half's: the caller puts it on every half in
 * play, where it is one card. A caution: it stops no export.
 */
export function cannotHoldLine(move: string, why: string): CaseFailure {
  return { kind: 'move_unheld', message: `${move} ${why}`, keyIds: [] };
}
