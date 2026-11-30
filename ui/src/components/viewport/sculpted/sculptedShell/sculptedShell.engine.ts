/**
 * sculptedShell.engine.ts -- which boards the sculpted engine builds.
 *
 * Two kinds of board, each known from the board file's own declarations and the shown mode, never its id or
 * name (renderer contract Section 6):
 *   - a board whose file sets the pose (`fileSetsPose`, the file's `posedBy: "file"`) and
 *     records `geometrySource: "generator"` (`isSculptedBoard`): its stored 3D pose is the engine's in every
 *     mode. A board whose file sets the pose and records no `generator` source keeps the
 *     keys-and-sockets-only render; the flat engine never takes a board whose file sets the pose
 *     (`CaseMeshRenderer/useEnclosureGeometries` `selectHalfEngine`);
 *   - a board the well pose places (`isWellPosedBoard`: a welled half builds through the
 *     sculpted engine, whatever board it started as): the ergonomics pose it, an assignment (the
 *     only input the pose curves a board from, however much of it is made), Ergonomic mode, and no standard PCB, so
 *     the pose's cap datum (no PCB lift) and the shell's socket datum (`SCULPTED_SOCKET_DATUM_Z`) agree. The same
 *     board in Flat mode is the flat engine's. NO GAP IN THE ASSIGNMENT CHANGES THE ENGINE: a board asked to be
 *     welled is welled, and what its assignment lacks is named in the collisions bar (`assignmentGapsNamedOf`).
 * `isSculptedEngineBoard` is either: the question every control and reader that belongs to the engine asks.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { fileSetsPose, type LykillBoard, type LykillSwitch } from '@/types/lykillBoard';
import { shownAssignmentOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import type { AssignmentEditState } from '@/types/keyboardTypes.assignmentEdits';
import { type AssignmentGap, handUnassignedGapsOf, wellGapsOf } from '@/data/boardLoader.assignmentNeeds';
import { isErgonomicMode } from '@/data/shapePresets';

/**
 * The engine's output version, shown in the log and pose readouts. Bump it by hand in the same
 * change as anything that moves a board's bytes (the plate, walls, mounting or finish code, or their defaults).
 */
export const SCULPTED_ENGINE_VERSION = 78;

/**
 * Does the board file set the pose, from a generator (a dactyl) or a bake of the app's own pose? The pose question is
 * `fileSetsPose`; the source (`geometrySource`, the record of where the geometry came from) picks this engine over the
 * keys-and-sockets render.
 */
export function isSculptedBoard(board: Pick<LykillBoard, 'posedBy' | 'geometrySource'> | null | undefined): boolean {
  return fileSetsPose(board) && (board?.geometrySource === 'generator' || board?.geometrySource === 'baked');
}

/** The shown state the engine choice reads. The assignment edits are named by every caller: the assignment as shown
 * decides whether the board is welled at all. */
export interface SculptedEngineState {
  ergonomicMode?: string | null;
  useStandardPcb?: boolean;
  assignmentEditsByBoard: AssignmentEditState['assignmentEditsByBoard'];
}

/** A board as the engine choice reads it: what decides the pose's source, and the file's assignment the session's edit
 * goes over. */
type EngineBoard = Pick<LykillBoard, 'id' | 'posedBy' | 'assignment'>;

/** Does the well pose place this board's halves, for the sculpted engine to build (see the file's head): the file
 * leaves the pose to the app, the board carries an assignment (however much of it), the mode is Ergonomic and no
 * standard PCB is shown? */
export function isWellPosedBoard(state: SculptedEngineState, board: EngineBoard | null | undefined): boolean {
  return board !== null && board !== undefined && !fileSetsPose(board)
    && shownAssignmentOf(state.assignmentEditsByBoard, board) !== undefined
    && isErgonomicMode(state.ergonomicMode) && state.useStandardPcb !== true;
}

/**
 * What the well asked of a board names of its assignment as shown, for the collisions bar: a missing pointer column and
 * a finger column with no home key (`wellGapsOf`), and each key of `switches` (the shown board's) in no group
 * (`handUnassignedGapsOf`). The board is welled all the same: the pose derives what is missing and leaves a key in no
 * group at its flat seat. Empty where the well is not asked, and where the assignment has all of it.
 */
export function assignmentGapsNamedOf(
  state: SculptedEngineState, board: EngineBoard | null | undefined, switches: readonly LykillSwitch[],
): AssignmentGap[] {
  if (!board || !isWellPosedBoard(state, board)) return [];
  const assignment = shownAssignmentOf(state.assignmentEditsByBoard, board);
  return [...wellGapsOf(assignment, switches), ...handUnassignedGapsOf(assignment, switches)];
}

/** Is a loaded board shown flat: the mode is not Ergonomic? The mode alone decides, whatever the board and its
 * assignment. The one answer for every reader that poses the shown board. */
export function isLoadedBoardShownFlat(state: Pick<SculptedEngineState, 'ergonomicMode'>): boolean {
  return !isErgonomicMode(state.ergonomicMode);
}

/** Is the shown board on the sculpted engine: a generator board, or one the well pose places? */
export function isSculptedEngineBoard(
  state: SculptedEngineState,
  board: (EngineBoard & Pick<LykillBoard, 'geometrySource'>) | null | undefined,
): boolean {
  return isSculptedBoard(board) || isWellPosedBoard(state, board);
}
