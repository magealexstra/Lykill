/**
 * THE PROJECT FILE AN EXPORT CARRIES (the Export tab's Export board file, and the project file in the STL zip). The
 * export never writes the board file: the board file is only ever written by a Save. Its board is the live board built
 * as the header's Save would write it (`buildShownBoardFile`: the save's own build, written nowhere), and its state is
 * the project's fields without the records that built file holds: the open board's adds, deletes, assignment and
 * keymap edits, part seats and marks, and each of its keys' own overrides and thumb deltas. No record of an edit keyed
 * by a key id is written beside a file that holds it, so a load of the export lays nothing on twice and names no key
 * the file does not hold. A PCB board's built file holds all of that too, with its marks.
 *
 * Export board file names the export: the name is the project's name and the download's, and on a PCB board the id of
 * its hand-wired copy, which is the board the export carries (built as Save As makes it; a layout board of the PCB
 * board's category). The project is then re-pointed whole to the copy (`projectStore.beside`) and set in the mode a
 * board with no PCB opens in (`HAND_WIRED_MODE`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '@/types/lykillBoard';
import { isPcbTierBoard } from '@/data/boardLoader';
import { fileIdOf } from '@/data/fileIdSlug';
import { buildShownBoardFile } from '@/components/studio/boardSave/boardSave.file';
import { HAND_WIRED_MODE } from './keyboardStore/keyboardStore.boardOpen';
import { useBoardStore } from './boardStore';
import { type ProjectFile, useProjectStore } from './projectStore';
import type { ProjectFields } from './projectStore.fields';
import { placeOfListed, projectBoardsOf } from './projectStore.boards';
import { repointProject } from './projectStore.beside';

/** An export's outcome: the project file made; or why not. */
export type ProjectExportOutcome = { ok: true; file: ProjectFile } | { ok: false; reason: string };

/** The per-board records a board's built file holds. */
const FILE_HOLDS = [
  'offPcbSwitchesByBoard', 'removedNativeSwitchIdsByBoard', 'partSeatsByBoard', 'unbuiltHolesByBoard', 'addedHolesByBoard',
  'markNamesByBoard', 'markEditsByBoard', 'assignmentEditsByBoard', 'keymapEditsByBoard',
] as const;

/** `state` without the records `file` (board `boardId`'s file as built) holds (see the file's head). */
function stateWithoutFileRecords(state: ProjectFields, boardId: string, file: LykillBoard): ProjectFields {
  const next: ProjectFields = { ...state };
  for (const key of FILE_HOLDS) next[key] = {};
  const keyOverrides = { ...state.keyOverrides };
  for (const sw of file.switches) delete keyOverrides[sw.id];
  const thumbSwitchDeltas = { ...state.thumbSwitchDeltas };
  delete thumbSwitchDeltas[boardId];
  return { ...next, keyOverrides, thumbSwitchDeltas };
}

/**
 * The project file an export carries (see the file's head); nothing is written. `name`: Export board file's name, the
 * project's (and, on a PCB board, its hand-wired copy's id, `fileIdOf(name)`); left out, the project's own name and
 * the board as it is.
 */
export async function exportProjectFile(name?: string): Promise<ProjectExportOutcome> {
  const boardId = useBoardStore.getState().activeBoardId;
  const copyId = name !== undefined && boardId !== null && isPcbTierBoard(boardId) ? fileIdOf(name.trim()) : null;
  let board: LykillBoard | null = null;
  if (boardId !== null) {
    const built = await buildShownBoardFile(copyId ?? undefined);
    if (!built.ok) return { ok: false, reason: built.reason };
    board = built.board;
  }
  let file = useProjectStore.getState().serializeProject();
  if (name !== undefined) file.name = name.trim();
  if (boardId === null || board === null) return { ok: true, file };
  try {
    const listed = placeOfListed(boardId);
    // The hand-wired copy is a layout board of the PCB board's category.
    const place = copyId !== null && listed ? { tier: 'layouts' as const, category: listed.category } : undefined;
    Object.assign(file, projectBoardsOf(copyId ?? boardId, board, place));
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
  file.state = stateWithoutFileRecords(file.state, boardId, board);
  // The copy is already under its own id in `boards`; the state's records of the PCB board move to it.
  if (copyId !== null) {
    file = repointProject(file, boardId, copyId);
    file.state = { ...file.state, ...HAND_WIRED_MODE };
  }
  return { ok: true, file };
}
