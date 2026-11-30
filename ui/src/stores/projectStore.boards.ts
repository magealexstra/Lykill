/**
 * The project file's boards (the library): what an export carries of the open board, and how a
 * Load registers it. The project file carries the BOARD FILE ONLY (the board's `lykill-board.json`, the loader's
 * additions taken off again by `boardAsFile`); its meshes travel by path, so a board whose meshes are not present here
 * loads with no PCB mesh and the LOG says so once. Nothing is kept across a reload: the project boards live in
 * `boardLoader.projectBoards.ts` for the session.
 *
 * A LOADED BOARD LOADS BESIDE: a project whose board id the app already lists (a shipped board, one a save wrote, one
 * an earlier Load brought) is re-pointed whole to the next free id (`astvaldr-2`, `projectStore.beside`) before its
 * board is registered, so both stay listed for the session and the two can be compared.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { addLoadedProjectBoards, listBoards, type ProjectBoardPlace } from '@/data/boardLoader';
import { projectBoardFiles } from '@/data/boardLoader.projectBoards';
import { boardAsFile } from '@/data/boardLoader.asFile';
import { type BoardKeyedProject, projectBeside } from './projectStore.beside';
import { appendLog } from './logStore';

/** The two fields a project file carries for its boards. */
export interface ProjectFileBoards {
  /** Each board's file, by id. */
  boards?: Record<string, LykillBoard>;
  /** Where each board was listed (tier and category folder), by id. */
  boardPlaces?: Record<string, ProjectBoardPlace>;
}

/**
 * The boards an export of the project carries: the open board's file as the export built it (`file`, the live board as
 * a save would write it; the board file on disk is not read or written), under `id` (its own, or a PCB board's
 * hand-wired copy's), and its place, which a load requires: `place`, or else the listed board's (tier and category).
 * Nothing when no board is open. A board that is not listed (no place to record) refuses the export by name.
 */
export function projectBoardsOf(id: string | null, file: LykillBoard | null, place?: ProjectBoardPlace): ProjectFileBoards {
  if (!id || !file) return {};
  const recorded = place ?? placeOfListed(id);
  if (!recorded) {
    throw new Error(`Export refused: board '${id}' is not listed, so its place cannot be recorded and the project file would not load.`);
  }
  return { boards: { [id]: boardAsFile(file) }, boardPlaces: { [id]: recorded } };
}

/** The place of listed board `id` (its tier and category), or null when it is not listed. */
export function placeOfListed(id: string): ProjectBoardPlace | null {
  const listing = listBoards().find((b) => b.id === id);
  return listing ? { tier: listing.tier, category: listing.category } : null;
}

/** Is the file at this path served here? A missing file answers 404 or the app's own page. */
async function isFilePresent(path: string): Promise<boolean> {
  try {
    const res = await fetch(path, { method: 'HEAD' });
    return res.ok && !(res.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
}

/** The LOG says once, per board just loaded, that its PCB meshes are not present here. */
async function logMissingMeshes(ids: readonly string[]): Promise<void> {
  for (const [id, board] of projectBoardFiles().filter(([boardId]) => ids.includes(boardId))) {
    const paths = [board.assets.left?.glbPath, board.assets.right?.glbPath, board.assets.center?.glbPath]
      .filter((p): p is string => typeof p === 'string' && p !== '');
    if (paths.length === 0) continue;
    const present = await Promise.all(paths.map(isFilePresent));
    if (present.every(Boolean)) continue;
    appendLog({
      level: 'warn',
      source: 'engine',
      message: `Project board '${id}': its PCB mesh files are not present here, so it loads with no PCB mesh.`,
    });
  }
}

/**
 * The project's boards as board files: each entry through `boardAsFile`, so a project saved with the loader's fields
 * in its board loads all the same. An entry that is not a board record is left as it is for the registry to name.
 */
function boardFilesOf(boards: Record<string, LykillBoard>): Record<string, LykillBoard> {
  return Object.fromEntries(Object.entries(boards).map(([id, board]) => {
    const readable = board && typeof board === 'object' && Array.isArray(board.switches) && board.hardware && typeof board.hardware === 'object';
    return [id, readable ? boardAsFile(board) : board];
  }));
}

/**
 * Runs `apply` with `file` as it loads: its boards re-pointed beside the boards the app lists (`projectBeside`) and
 * registered first, so the state's `activeBoardId` already names a listed board. `apply` is handed the file as
 * re-pointed. A file without boards registers none.
 */
export function withProjectBoards<F extends BoardKeyedProject>(file: F, apply: (file: F) => void): void {
  const listed = new Set(listBoards().map((b) => b.id));
  const beside = projectBeside(file, (id) => listed.has(id));
  const boards = beside.boards ?? {};
  if (Object.keys(boards).length > 0) addLoadedProjectBoards(boardFilesOf(boards), beside.boardPlaces);
  apply(beside);
  if (Object.keys(boards).length > 0) void logMissingMeshes(Object.keys(boards));
}
