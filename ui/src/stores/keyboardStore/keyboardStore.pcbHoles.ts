/**
 * The writes of a PCB board's mounting-hole maps (`keyboardTypes.pcbHoles.ts`), which a mark's use makes
 * (`keyboardStore.markNames.uses.ts`): a hole the board file lists set built or not built (`withHoleBuilt`), a hole it
 * does not list added or taken out (`withHoleAdded`). The maps are by board, like the deleted native switches
 * (`removedNativeSwitchIdsByBoard`), so a board change leaves another board's choices where they are and a project load
 * puts the open board's back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { AddedHole, BoardAddedHoles, BoardUnbuiltHoles } from '@/types/keyboardTypes.pcbHoles';
import type { LykillSide } from '@/types/lykillBoard.side';

/**
 * The map `all` with `side`'s list of `boardId` set to `half` (an empty list is no entry); a board that holds no
 * list after the write has no entry.
 */
function withHalf<T>(
  all: Readonly<Record<string, Readonly<Partial<Record<LykillSide, readonly T[]>>>>>, boardId: string, side: LykillSide, half: readonly T[],
): Record<string, Readonly<Partial<Record<LykillSide, readonly T[]>>>> {
  const board: Partial<Record<LykillSide, readonly T[]>> = { ...all[boardId] };
  if (half.length) board[side] = half;
  else delete board[side];
  const rest = { ...all };
  if (Object.keys(board).length) rest[boardId] = board;
  else delete rest[boardId];
  return rest;
}

/** The unbuilt map with the hole `njosn` of `boardId`'s `side` half set built or not built. */
export function withHoleBuilt(
  all: Readonly<Record<string, BoardUnbuiltHoles>>, boardId: string, side: LykillSide, njosn: string, built: boolean,
): Record<string, BoardUnbuiltHoles> {
  const held = (all[boardId]?.[side] ?? []).filter((id) => id !== njosn);
  return withHalf(all, boardId, side, built ? held : [...held, njosn]);
}

/** The added map with `hole` of `boardId`'s `side` half in it (`added`) or out of it. */
export function withHoleAdded(
  all: Readonly<Record<string, BoardAddedHoles>>, boardId: string, side: LykillSide, hole: AddedHole, added: boolean,
): Record<string, BoardAddedHoles> {
  const held = (all[boardId]?.[side] ?? []).filter((h) => h.njosn !== hole.njosn);
  return withHalf(all, boardId, side, added ? [...held, hole] : held);
}
