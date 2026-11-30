/**
 * boardKeyCounts -- the count itself, the one rule behind every figure of how many keys and thumb keys a board has: a
 * key is a switch, a thumb key a switch the board's assignment names as one, each counted by the body it sits on. It
 * imports nothing but types and the assignment's pure carry, so the Node-side board index (`vite.boardIndex.ts`) and the
 * store's count of the board shown (`keyboardStore.keyCounts.ts`) run this same loop.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from '../types/lykillBoard';
import type { LykillSide } from '../types/lykillBoard.side';
import { applyBoardAssignment } from './boardLoader.assignment';

/** A board's keys and thumb keys, each by the body it sits on; a body with none is absent. */
export interface KeyCounts {
  keys: Partial<Record<LykillSide, number>>;
  thumbs: Partial<Record<LykillSide, number>>;
}

/** The keys and thumb keys of `switches` per body; a switch is a thumb key when it carries `isThumb`. */
export function keyCountsOfSwitches(switches: readonly LykillSwitch[]): KeyCounts {
  const counts: KeyCounts = { keys: {}, thumbs: {} };
  for (const sw of switches) {
    counts.keys[sw.side] = (counts.keys[sw.side] ?? 0) + 1;
    if (sw.isThumb) counts.thumbs[sw.side] = (counts.thumbs[sw.side] ?? 0) + 1;
  }
  return counts;
}

/** The keys and thumb keys of a board file as it loads, its assignment carried onto its switches (a file carries no
 * `isThumb`): what the board list holds for a board no one has opened. */
export const keyCountsOfFile = (board: LykillBoard): KeyCounts => keyCountsOfSwitches(applyBoardAssignment(board).switches);

/** The keys of every body in `counts`. */
export const totalKeysOf = (counts: KeyCounts): number =>
  Object.values(counts.keys).reduce((sum, n) => sum + (n ?? 0), 0);
