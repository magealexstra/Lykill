/**
 * What the Assign panel shows of the table (`keyboardStore.offPcbSwitches.cells.ts`), read from the assignment as
 * edited: every key's NAME (`keyNamesOf`: `R_ri_+1`, `L_pri+1_-1`, `R_ne_0`), and each stored thumb row's line from
 * the primary thumb's (`pri`, `pri+1`, `pri-1`), so the rows are shown from the user, never in the stored order.
 * A deleted key keeps its group, and the table reads it in its cell, so a delete leaves its cell empty and renames no
 * key above it.
 *
 * Pure: no store, no viewport. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillHand } from '@/types/lykillBoard';
import { keyCellsOf, keyNamesOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches.cells';
import { thumbLine } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches.keyName';
import { workToAssignment, type AssignWork } from './EditAssign.work';

/** The names of `board`'s keys (as shown, its deleted keys carried) by `work`. */
export function tableNamesOf(board: LykillBoard, work: AssignWork): Map<string, string> {
  return keyNamesOf(board, workToAssignment(work));
}

/** One stored thumb row as Assign shows it: its index in the stored rows and its line, absent for a row with no key
 * in a cell (an empty row, or a hand with no primary thumb). */
export interface AssignThumbRow {
  index: number;
  line?: string;
}

/** What Assign shows of the table: every named key's name by id, and each hand's thumb rows from the user. */
export interface AssignTable {
  names: ReadonlyMap<string, string>;
  thumbRows: Record<LykillHand, AssignThumbRow[]>;
}

/**
 * The table of `board` (the switches as shown, added ones in, the deleted ones carried) by `work`. A hand's thumb rows
 * are ordered from the user by their line, the rows with no line after them in their stored order.
 */
export function assignTableOf(board: LykillBoard, work: AssignWork): AssignTable {
  const assignment = { hands: work };
  const cells = keyCellsOf(board, assignment);
  const rowsOf = (hand: LykillHand): AssignThumbRow[] => {
    const rows = work[hand].thumbRows.map((row, index) => {
      const cell = row.map((id) => cells.get(id)).find((c) => c?.kind === 'thumb');
      return { index, row: cell?.kind === 'thumb' ? cell.row : undefined };
    });
    const rank = (r: { row?: number }) => r.row ?? Infinity;
    return [...rows].sort((a, b) => (rank(a) - rank(b)) || (a.index - b.index))
      .map(({ index, row }) => (row === undefined ? { index } : { index, line: thumbLine(row) }));
  };
  return { names: tableNamesOf(board, work), thumbRows: { left: rowsOf('left'), right: rowsOf('right') } };
}
