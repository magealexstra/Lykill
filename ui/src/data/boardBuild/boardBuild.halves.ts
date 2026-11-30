/**
 * boardBuild.halves -- the halves a Save As writes.
 *
 * The request names the halves the new board is to have (`halves`: left, both or right); the board the save composed is
 * rewritten into them by the one rewrite (`boardOfHalves`, `src/data/boardHalves.ts`), and a board whose
 * `topology.bodies` and switches disagree is refused by name (`bodiesDisagreement`), whatever the halves.
 */

import { BoardHalvesError, boardOfHalves, bodiesDisagreement } from '../boardHalves/index';
import type { BoardHalves } from '../../types/keyboardTypes.boardHalves';
import { BoardBuildError, type Json } from './boardBuild.types';

const HALVES: readonly BoardHalves[] = ['left', 'both', 'right'];

/** The halves a request asks for: absent (the board keeps the halves it has), or left, both or right. */
export function checkSaveHalves(value: unknown, copy: boolean): BoardHalves | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !HALVES.includes(value as BoardHalves)) {
    throw new BoardBuildError(`halves must be left, both or right; got ${JSON.stringify(value)}.`);
  }
  if (!copy) throw new BoardBuildError('halves is a Save As choice: a save into the board\'s own file keeps the halves it has.');
  return value as BoardHalves;
}

/**
 * `content`, the board a Save As composed, in the halves asked for (`halves` absent: the halves it has), and refused by
 * name when its bodies and its switches disagree. `notCarried`: the lines naming what the rewrite left out of it (a kept
 * half's drops, what a mirror did not make), which the save's reply carries to the app.
 */
export function withHalves(content: Json, halves: BoardHalves | undefined, label: string): { board: Json; notCarried: string[] } {
  let written = content;
  let notCarried: string[] = [];
  if (halves !== undefined) {
    try {
      ({ board: written, notCarried } = boardOfHalves(content, halves));
    } catch (err) {
      if (err instanceof BoardHalvesError) throw new BoardBuildError(`${label}: ${err.message}; nothing written.`);
      throw err;
    }
  }
  const disagreement = bodiesDisagreement(written);
  if (disagreement !== null) throw new BoardBuildError(`${label}: ${disagreement}; ${__LYKILL_SITE__ ? 'nothing exported' : 'nothing written'}.`);
  return { board: written, notCarried };
}
