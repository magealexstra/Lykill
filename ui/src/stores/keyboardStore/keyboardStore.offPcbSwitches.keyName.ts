/**
 * THE NAMING SCHEME. Every key of a layout board is named by its cell, never by the order keys were added:
 * `<side>_<line>_<position>`, the side its hand's (`L`, `R`), the codes the same in the file, the code, Assign and every
 * report. The name says where the key is; there is no shorthand. A PCB board keeps its designators.
 * - A FINGER key: the line is its column's code, from outboard to inboard `xpi1 xpi pi ri mi po xpo xpo1 xpo2` (`xpi` and
 *   `xpo` the first extended columns, unnumbered; `xpo` is on every board). The position is its row from the column's
 *   home key, `0` the home key, `+` up (away from the user), `-` down, a sign on every row but 0: `L_ri_+1`, `L_po_0`,
 *   `L_xpo_-1`. Rows count by order within a column, so two keys never share a cell.
 * - A THUMB key: the line is its row from the primary thumb's, `pri`, `pri+1` further from the user, `pri-1` nearer.
 *   The position is its key from the primary, `0` the primary, `+` inboard, `-` outboard: `L_pri_0`, `L_pri+1_-1`. A
 *   key of another row lines up with the primary row's key it stands above or below and takes its position, never
 *   its order within its own row: above `R_pri_+2` is `R_pri+1_+2` (the read is `keyboardStore.offPcbSwitches.cells.ts`).
 * - A RING of thumb keys: the line is the ring, `pri` the primary's, `pri+1` toward the centre. The positions count
 *   along the ring from the primary, `+` inboard, as a row's do; a key of another ring takes the position of the
 *   primary ring's key whose radial line it stands nearest, within half the ring's step, so its name says which key it
 *   stands beside (`keyboardStore.offPcbSwitches.cellRead.ts`).
 * - A key in `neither`: `<side>_ne_<n>`, numbered in the order the keys are put there and never renumbered: a key put
 *   there takes the lowest number free on its side (`neitherNames`), a key a plus adds there the next after the
 *   highest (`nextNeitherName`).
 * - A key in no group keeps its last name (Assign shows it red) until it is assigned and takes its cell's.
 * - A PART is never in the table: its id is its kind and a counter, `keyRotary_1`, `mcu_1`, `trrs_1`.
 * The one rename is Assign's: moving a home key, a column or the primary thumb renames the keys it moves, and
 * assigning a key into a row or a column renames it to its cell and any keys its insertion shifts, carrying everything
 * keyed by the id in the same act.
 *
 * A name is written from a cell (`nameOfCell`) and never read back: an id is a name, not a source of anything.
 *
 * Pure, type imports only. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHand } from '@/types/lykillBoard';
import type { LykillSide } from '@/types/lykillBoard.side';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** A finger cell: its body side, its hand, its finger column and its row from the column's home key (+ up). */
interface FingerCell {
  kind: 'finger';
  side: LykillSide;
  hand: LykillHand;
  column: AnatomicalColumnType;
  row: number;
}

/** A thumb cell: its body side, its hand, its row from the primary thumb's (+ further from the user) and its key
 * from the primary's place along the row (+ inboard). */
export interface ThumbCell {
  kind: 'thumb';
  side: LykillSide;
  hand: LykillHand;
  row: number;
  key: number;
}

export type GridCell = FingerCell | ThumbCell;

const HAND_PREFIX: Record<LykillHand, string> = { left: 'L', right: 'R' };

/** A count with its sign: `0`, `+1`, `-2`. */
const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

/** A thumb row's line: `pri`, `pri+1`, `pri-1`. */
export const thumbLine = (row: number): string => (row === 0 ? 'pri' : `pri${signed(row)}`);

/** The name of a cell, the name of the key that stands in it: `R_pi_+2`, `L_xpo_-1`, `R_pri_0`, `L_pri+1_-1`. */
export function nameOfCell(cell: GridCell): string {
  const lead = HAND_PREFIX[cell.hand];
  return cell.kind === 'finger'
    ? `${lead}_${cell.column}_${signed(cell.row)}`
    : `${lead}_${thumbLine(cell.row)}_${signed(cell.key)}`;
}

/** The `neither` name of `hand`'s key numbered `n`. */
const neitherName = (hand: LykillHand, n: number): string => `${HAND_PREFIX[hand]}_ne_${n}`;

/** The numbers `ids` hold as `hand`'s `neither` names. */
function neitherNumbers(hand: LykillHand, ids: Iterable<string>): Set<number> {
  const own = new RegExp(`^${HAND_PREFIX[hand]}_ne_(\\d+)$`);
  const held = new Set<number>();
  for (const id of ids) {
    const m = own.exec(id);
    if (m) held.add(Number(m[1]));
  }
  return held;
}

/**
 * The names of `hand`'s `neither` keys, in the order they were put there. A key whose id is already a `neither` name of
 * this hand keeps it; every other takes, in order, the lowest number no id of `taken` (the ids of the board, every switch
 * present or deleted) holds, so a key's name never changes when another key takes a number.
 */
export function neitherNames(hand: LykillHand, neither: readonly string[], taken: Iterable<string>): Map<string, string> {
  const held = neitherNumbers(hand, taken);
  const names = new Map<string, string>();
  let next = 0;
  for (const id of neither) {
    if (neitherNumbers(hand, [id]).size > 0) {
      names.set(id, id);
      continue;
    }
    while (held.has(next)) next++;
    names.set(id, neitherName(hand, next++));
  }
  return names;
}

/** The name of a NEW `neither` key on `hand`: the next number after the highest `taken` holds (the board's ids and the
 * names its `neither` keys read), so a number once given is never given again while its key stands. */
export function nextNeitherName(hand: LykillHand, taken: Iterable<string>): string {
  const held = [...neitherNumbers(hand, taken)];
  return neitherName(hand, held.length === 0 ? 0 : Math.max(...held) + 1);
}
