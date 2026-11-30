/**
 * The project boards (the library): board files that arrived inside a loaded project file.
 * One runtime map, held for the session only (never browser storage): each Load of a project adds the project's
 * boards beside every board the app lists. A project board never has the id of a listed board: a project whose board
 * the app has is re-pointed to the next free id before it is registered (`projectStore.boards`), so the shipped board
 * and the loaded one stay side by side for the session.
 *
 * A board file does not say which tier folder or category folder it sat in, so the project file carries each
 * board's place beside it (`ProjectBoardPlace`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillBoard } from '../types/lykillBoard';
import { assessCurvability } from './boardCurvability';
import { keyCountsOfFile, type KeyCounts } from './boardKeyCounts';

/** Where the board was listed when the project was saved: its tier folder and its category folder. */
export interface ProjectBoardPlace {
  tier: 'pcbs' | 'layouts';
  category: string;
}

/** One project board's list record: the same fields the shipped board index holds. */
export interface ProjectBoardRecord {
  id: string;
  category: string;
  tier: string;
  curvable: boolean;
  isPrebuilt: boolean;
  keyCounts: KeyCounts;
}

interface ProjectBoardEntry {
  board: LykillBoard;
  record: ProjectBoardRecord;
}

const entries = new Map<string, ProjectBoardEntry>();

/** `id`'s list record. A board whose curvability cannot be assessed (`assessCurvability` throws) is refused by name. */
function recordOf(id: string, board: LykillBoard, place: ProjectBoardPlace): ProjectBoardRecord {
  let curvable: boolean;
  try {
    curvable = assessCurvability(board).curvable;
  } catch (err) {
    throw new Error(`Project board '${id}': it cannot be assessed for a well (${err instanceof Error ? err.message : String(err)}).`, { cause: err });
  }
  return {
    id,
    category: place.category,
    tier: place.tier,
    curvable,
    isPrebuilt: fileSetsPose(board),
    keyCounts: keyCountsOfFile(board),
  };
}

/**
 * Adds `boards` to the project boards, each under its own id (ids the app does not list: the caller re-points a
 * project first). Returns the ids added. Throws, named, for an entry that is not a board file, for a board the project
 * file gives no place, for a board that points to a PCB file and for a board that cannot be assessed; then nothing is
 * added.
 */
export function addProjectBoards(
  boards: Record<string, LykillBoard>,
  places: Record<string, ProjectBoardPlace> | undefined,
): string[] {
  const next = new Map<string, ProjectBoardEntry>();
  for (const [id, board] of Object.entries(boards)) {
    if (!board || typeof board !== 'object') throw new Error(`Project board '${id}': the project file's entry is not a board file.`);
    const place = places?.[id];
    if (!place) throw new Error(`Project board '${id}': the project file records no place (tier and category) for it.`);
    // A project carries board files and no PCB file, so a board in it that points to one could never read its PCB.
    // The app's own export writes a PCB board as its hand-wired copy, which points to none.
    if ((board as Partial<LykillBoard>).assets?.njosnPath) {
      throw new Error(`Project board '${id}': it points to a PCB file (njosn), and a project carries none.`);
    }
    next.set(id, { board, record: recordOf(id, board, place) });
  }
  for (const [id, entry] of next) entries.set(id, entry);
  return [...next.keys()];
}

/** The project board with this id, or undefined. */
export function projectBoardOf(id: string): LykillBoard | undefined {
  return entries.get(id)?.board;
}

/** Is this id a project board (it came in with the loaded project)? */
export function isProjectBoard(id: string): boolean {
  return entries.has(id);
}

/** The list records of the project boards. */
export function projectBoardRecords(): ProjectBoardRecord[] {
  return [...entries.values()].map((e) => e.record);
}

/** Every project board's file, by id (what the mesh check reads). */
export function projectBoardFiles(): Array<[string, LykillBoard]> {
  return [...entries.entries()].map(([id, e]) => [id, e.board]);
}
