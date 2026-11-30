/**
 * keyboardStore.partSeatMap -- the project's part seats map (`partSeatsByBoard`: board id, then engine, then instance id)
 * read and written one entry at a time. Pure and import-light, so the store's actions and the files they reach can all
 * take it without a cycle.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SEAT_ENGINES, type BoardPartSeats, type EnginePartSeats, type PartSeatOverrides } from '@/types/keyboardTypes.partSeat';
import type { LykillPartEngine } from '@/types/lykillBoard';

/** `engine`'s project seats of the board `boardId` in `all`; `undefined` where it holds none. */
export const engineSeatsOf = (all: Readonly<Record<string, BoardPartSeats>>, boardId: string, engine: LykillPartEngine): EnginePartSeats | undefined =>
  all[boardId]?.[engine];

/** The seats map with `boardId`'s entry for the instance `id` under `engine` set to `next` (an empty entry, and an engine
 * or a board left with none, removed). */
export function withBoardSeats(
  all: Record<string, BoardPartSeats>, boardId: string, engine: LykillPartEngine, id: string, next: PartSeatOverrides,
): Record<string, BoardPartSeats> {
  const seats: Record<string, PartSeatOverrides> = { ...all[boardId]?.[engine] };
  if (Object.keys(next).length) seats[id] = next;
  else delete seats[id];
  const board: BoardPartSeats = { ...all[boardId] };
  if (Object.keys(seats).length) board[engine] = seats;
  else delete board[engine];
  const rest = { ...all };
  if (Object.keys(board).length) rest[boardId] = board;
  else delete rest[boardId];
  return rest;
}

/** The seats map with the instance `id`'s project seats on `boardId` gone, both engines'. */
export function withoutPartSeats(all: Record<string, BoardPartSeats>, boardId: string, id: string): Record<string, BoardPartSeats> {
  return SEAT_ENGINES.reduce((now, engine) => withBoardSeats(now, boardId, engine, id, {}), all);
}
