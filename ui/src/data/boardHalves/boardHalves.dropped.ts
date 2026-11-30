/**
 * boardHalves.dropped -- the lines that name what a Save As to one half leaves behind: the other half's marks, case
 * edits, PCB records, stored height and parts. Its switches, moves, thumb setup, assignment and keymap are the other half
 * itself and are not listed; what the user marked, edited or placed on it is.
 *
 * The public API is re-exported from `index.ts`.
 */

import { caseEditsOf } from './boardHalves.caseEdits';
import { isObj, listOf, objOf, onHalf, otherHalf, type Half, type Obj } from './boardHalves.helpers';

/** `n` of a thing, in its singular or plural: `1 mark`, `2 marks`. */
const counted = (n: number, singular: string, plural: string): string => `${n} ${n === 1 ? singular : plural}`;

/** The records of `other` among these lists, counted by kind: `1 mark`, `2 pad names`; kinds it holds none of are left out. */
const countedOn = (other: Half, kinds: readonly [list: unknown, singular: string, plural: string][]): string[] =>
  kinds.map(([list, singular, plural]) => ({ n: onHalf(list, other).length, singular, plural })).filter(({ n }) => n > 0).map(({ n, singular, plural }) => counted(n, singular, plural));

/** The line naming what `other` holds of `kinds`, or null when it holds none. */
const lineOf = (other: Half, kinds: readonly [list: unknown, singular: string, plural: string][]): string | null => {
  const named = countedOn(other, kinds);
  return named.length === 0 ? null : `the ${other} half's ${named.join(', ')}`;
};

/** Whether a part holds a seat, a fit or a cut of its own on `other` (a part on both halves with its own entry there). */
function holdsOwnEntryOn(part: Obj, other: Half): boolean {
  const perEngine = (field: unknown): boolean => Object.values(objOf(field)).some((entries) => objOf(entries)[other] !== undefined);
  const flag = (value: unknown): boolean => isObj(value) && value[other] !== undefined;
  return perEngine(part.seat) || perEngine(part.fit) || flag(part.cut) || flag(part.cutThrough);
}

/**
 * The lines naming what keeping `half` of the two-body `board` leaves behind on the other half; none when it held
 * nothing of these. Each line reads after "Not carried:" in the save's outcome (`SaveOutcome.notCarried`).
 */
export function droppedByKeeping(board: Obj, half: Half): string[] {
  const other = otherHalf(half);
  const g = objOf(board.geometry);
  const lines: (string | null)[] = [lineOf(other, [[board.marks, 'mark', 'marks'], [board.userMarks, 'mark made', 'marks made'], [board.padNames, 'pad name', 'pad names']])];
  const edits = isObj(board.case) ? caseEditsOf(board.case, other) : [];
  lines.push(edits.length === 0 ? null : `the ${other} half's case edits: ${edits.join(', ')}`);
  lines.push(lineOf(other, [[g.mountingHoles, 'mounting hole', 'mounting holes'], [g.mcus, 'controller', 'controllers'], [board.peripherals, 'peripheral', 'peripherals']]));
  // A stored height is a hand set's: the other half's, in any set, is left behind.
  const storedOther = Object.values(objOf(board.handSets)).some((set) => objOf(objOf(objOf(set).height).halves)[other] !== undefined);
  const storedRight = Object.values(objOf(board.handSets)).some((set) => objOf(objOf(objOf(set).height).halves).right !== undefined);
  lines.push(storedOther ? `the ${other} half's stored height` : null);
  const parts = listOf(board.parts).map(objOf);
  const only = parts.filter((part) => part.halves === other).map((part) => String(part.id));
  lines.push(only.length === 0 ? null : `the parts on the ${other} half alone: ${only.join(', ')}`);
  const own = parts.filter((part) => part.halves === 'both' && holdsOwnEntryOn(part, other)).map((part) => String(part.id));
  lines.push(own.length === 0 ? null : `the ${other} half's own seat, fit or cut of ${own.join(', ')}`);
  // The right half's stored height is a two-body build's, in the left's mirror frame; the one-body file of the right half builds in its own.
  if (half === 'right' && storedRight) lines.push('the right half\'s stored height: a one-body file builds the half in its own frame, so the record is not kept and the half is solved when opened');
  return lines.filter((line): line is string => line !== null);
}
