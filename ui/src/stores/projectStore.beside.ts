/**
 * projectStore.beside -- a project file re-pointed whole from one board id to another: what a Load does to a project
 * whose board the app already lists (it loads beside, under the next free id) and what Export board file does to a PCB
 * board's project (its board is the hand-wired copy, under the name given). Everything in the file keyed by board id
 * moves: the board file under `boards` (and its own `id`), its `boardPlaces` entry, the state's `activeBoardId`, every
 * per-board map (`OPEN_BOARD_KEYS`) and the thumb deltas (`thumbSwitchDeltas`, keyed by board id though saved whole).
 *
 * Pure (types, the field list and the next-free-id rule only, by relative path). Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '../types/lykillBoard';
import { OPEN_BOARD_KEYS, type ProjectFields } from './projectStore.fields';
import type { ProjectBoardPlace } from '../data/boardLoader.projectBoards';
import { nextFreeId } from '../services/projectFileService.kinds';

/** The parts of a project file keyed by board id. */
export interface BoardKeyedProject {
  state: ProjectFields;
  boards?: Record<string, LykillBoard>;
  boardPlaces?: Record<string, ProjectBoardPlace>;
}

/** The state's fields keyed by board id: the per-board maps, and the thumb deltas. */
export const BOARD_KEYED_FIELDS: readonly string[] = [...OPEN_BOARD_KEYS, 'thumbSwitchDeltas'];

/** `record` with its `from` entry under `to` (in the same place among its keys); as it is when it has no `from`. */
function moved<T>(record: Record<string, T>, from: string, to: string): Record<string, T> {
  if (!(from in record)) return record;
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key === from ? to : key, value]));
}

/**
 * `file` with each of its boards whose id is `taken` (the app lists it) re-pointed to the next free id (`astvaldr-2`),
 * no two of its boards given the same one.
 */
export function projectBeside<F extends BoardKeyedProject>(file: F, taken: (id: string) => boolean): F {
  let next = file;
  const claimed = new Set<string>();
  for (const id of Object.keys(file.boards ?? {})) {
    const free = nextFreeId(id, (candidate) => taken(candidate) || claimed.has(candidate));
    claimed.add(free);
    if (free !== id) next = repointProject(next, id, free);
  }
  return next;
}

/** `file` with board `from` re-pointed to `to` (see the file's head). Nothing of `file` itself is changed. */
export function repointProject<F extends BoardKeyedProject>(file: F, from: string, to: string): F {
  const state: Record<string, unknown> = { ...file.state };
  for (const key of BOARD_KEYED_FIELDS) {
    const value = state[key];
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) state[key] = moved(value as Record<string, unknown>, from, to);
  }
  if (state.activeBoardId === from) state.activeBoardId = to;
  const board = file.boards?.[from];
  return {
    ...file,
    state: state as ProjectFields,
    ...(file.boards ? { boards: moved(board ? { ...file.boards, [from]: { ...board, id: to } } : file.boards, from, to) } : {}),
    ...(file.boardPlaces ? { boardPlaces: moved(file.boardPlaces, from, to) } : {}),
  };
}
