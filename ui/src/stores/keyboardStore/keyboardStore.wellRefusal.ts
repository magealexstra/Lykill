/**
 * The welled mode refused on a board that is never welled (`wellRefusalOf`): a flat-only board, a one-body board for
 * two hands, or a board with no finger assignment. The
 * refusal is the mode's own: the setter does not write Welled there and a project saved welled on such a board opens
 * Flat, each with the line in `boardMetadataError`, which the viewport's collisions bar shows. A board only opened
 * while the welled mode stands is put to Flat and says nothing: the well was not asked of it. Nothing welled is built
 * for such a board, so no reader of the welled build meets it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { wellRefusalOf } from '@/data/boardCurvability';
import { isErgonomicMode } from '@/data/shapePresets';
import type { LykillBoard } from '@/types/lykillBoard';
import { withShownAssignment } from './keyboardStore.assignmentEdits';
import type { KeyboardState } from './types';

/** The line `board` is refused the welled mode with, its assignment as shown in the session; null where the well may be asked. */
export function wellRefusalLineOf(state: Pick<KeyboardState, 'assignmentEditsByBoard'>, board: LykillBoard): string | null {
  return wellRefusalOf(withShownAssignment(state.assignmentEditsByBoard, board));
}

/**
 * The fields that put a refused board to Flat when `state` stands in the welled mode with it open: the mode, and the
 * refusal line for the bar. Empty where the board may be welled or the mode is Flat. For a welled mode that was asked
 * of this board: a project saved welled on it.
 */
export function refusedWellFields(
  state: Pick<KeyboardState, 'ergonomicMode' | 'assignmentEditsByBoard'>, board: LykillBoard,
): Partial<Pick<KeyboardState, 'ergonomicMode' | 'boardMetadataError'>> {
  if (!isErgonomicMode(state.ergonomicMode)) return {};
  const line = wellRefusalLineOf(state, board);
  return line === null ? {} : { ergonomicMode: 'flat', boardMetadataError: line };
}

/**
 * The mode that puts a refused board to Flat at a plain board open, with no line: the welled mode standing there is the
 * board before's or the launch's, never an ask of this board, so nothing was refused. Empty as `refusedWellFields` is.
 */
export function flatForUnwelledBoard(
  state: Pick<KeyboardState, 'ergonomicMode' | 'assignmentEditsByBoard'>, board: LykillBoard,
): Partial<Pick<KeyboardState, 'ergonomicMode'>> {
  return refusedWellFields(state, board).ergonomicMode === undefined ? {} : { ergonomicMode: 'flat' };
}
