/**
 * The Assign panel's home-key proposal. The pointer's home key is the home row's primary key; every other column's home
 * key is proposed by ROW COUNT: the key as many rows down from its column's top as the pointer's home key is from
 * its own. Columns differ at the bottom (an extra key under the home block is common), so the count is from the
 * top; a column shorter than the count takes its last key. A column's stagger does not enter into it.
 *
 * On a split board the pointer's own home key is proposed too (`mainMatrixHomeRow`): the home row is the second
 * from the bottom of the MAIN MATRIX, the rows the four fingers and the first extended pointer column all hold
 * (three rows: the second from the top; four: the third; five: the fourth). The extended pinky columns and the
 * further extended pointer columns are not counted. A one-body board's home row is clicked.
 *
 * The user corrects any that are wrong by clicking another key of the column with "Home keys" armed.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHandAssignment, LykillSwitch } from '@/types/lykillBoard';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** A column's keys from its top (the far row) down. A key the board does not hold is left out. */
export function columnTopDown(keys: readonly string[], switchById: ReadonlyMap<string, LykillSwitch>): string[] {
  return keys
    .filter((keyId) => switchById.has(keyId))
    .sort((a, b) => switchById.get(b)!.y - switchById.get(a)!.y);
}

/** The columns whose shared rows are the main matrix: the four fingers, and the first extended pointer column when the hand has it. */
const MAIN_FINGERS: readonly AnatomicalColumnType[] = ['pi', 'ri', 'mi', 'po'];
const MAIN_EXTENDED: readonly AnatomicalColumnType[] = ['xpo'];

/** A main matrix holds at least this many rows; fewer shared rows are no matrix, and no home row is set from them. */
const MAIN_MATRIX_ROWS_MIN = 3;

/**
 * How many rows down from a column's top the home row is: the second row from the bottom of the main matrix.
 * Undefined until each of the four fingers holds a key, and when the rows they share are too few to be a matrix.
 */
export function mainMatrixHomeRow(hand: LykillHandAssignment): number | undefined {
  const counts = MAIN_FINGERS.map((column) => hand.columns[column]?.length ?? 0);
  if (counts.some((count) => count === 0)) return undefined;
  const extended = MAIN_EXTENDED.map((column) => hand.columns[column]?.length ?? 0).filter((count) => count > 0);
  const rows = Math.min(...counts, ...extended);
  return rows < MAIN_MATRIX_ROWS_MIN ? undefined : rows - 2;
}

/**
 * Proposes the home key of each column but the pointer's that has none from the pointer's home key. A column's home
 * key already set (and still a member of the column) is never proposed again: the table's mains are set, so moving
 * the pointer's home key renames the pointer's keys alone.
 */
export function proposeHomeKeys(
  hand: LykillHandAssignment,
  pointerHome: string,
  switchById: ReadonlyMap<string, LykillSwitch>,
): LykillHandAssignment {
  const rowsDown = columnTopDown(hand.columns.po ?? [], switchById).indexOf(pointerHome);
  if (rowsDown < 0) return hand;
  const homeKeys = { ...hand.homeKeys };
  for (const [column, keys] of Object.entries(hand.columns) as Array<[AnatomicalColumnType, string[]]>) {
    if (column === 'po') continue;
    const current = homeKeys[column];
    if (current !== undefined && keys.includes(current)) continue;
    const topDown = columnTopDown(keys, switchById);
    if (topDown.length > 0) homeKeys[column] = topDown[Math.min(rowsDown, topDown.length - 1)];
  }
  return { ...hand, homeKeys };
}
