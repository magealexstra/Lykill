/**
 * The deletes a board file carries. A switch the file marks `removed` stands deleted on the board with its definition
 * kept: its id, place, cell and assignment stay, and it is left out of the viewport and the plate. The session holds
 * every delete as a mark (`removedNativeSwitchIdsByBoard`), so the file's marks join the session's when the board's
 * file lands (its open, a project's load, Reset Board), and the board shows those keys deleted exactly as a delete
 * made in the app leaves them: read in their cells, brought back by the plus into their cell.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import type { KeyboardState } from './types';

type RemovedMarks = KeyboardState['removedNativeSwitchIdsByBoard'];

/** The ids of the switches `board`'s file marks `removed`. */
const fileRemovedIdsOf = (board: Pick<LykillBoard, 'switches'>): string[] =>
  board.switches.filter((sw) => sw.removed === true).map((sw) => sw.id);

/** `marks` with board `board.id`'s entry holding its file's removed switches too; the same marks when it holds them all. */
export function withFileRemovedMarks(marks: RemovedMarks, board: LykillBoard): RemovedMarks {
  const held = marks[board.id] ?? [];
  const missing = fileRemovedIdsOf(board).filter((id) => !held.includes(id));
  return missing.length === 0 ? marks : { ...marks, [board.id]: [...held, ...missing] };
}
