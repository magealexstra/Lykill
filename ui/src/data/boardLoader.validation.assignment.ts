/**
 * boardLoader.validation.assignment -- the board file's assignment checked at load time (`validateBoardAssignment`),
 * and the same walk collecting every problem at once for Assign's check list (`collectAssignmentProblems`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { type LykillBoard, type LykillHand } from '../types/lykillBoard';
import { fail } from './boardLoader.validation.fail';
import { isAnatomicalColumn } from '../types/keyboardTypes.anatomicalColumn';

const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every((id) => typeof id === 'string');

/**
 * A saved assignment is sound or it is not loaded; it need not be whole (the user's work in progress is a sound
 * assignment, and what a consumer needs of it is asked where it is consumed, `boardLoader.assignmentNeeds.ts`). At least
 * one hand and no other key; every column name is an anatomical column with at least one key; a column's home key,
 * when it has one, is a member of it and no home key names a column the hand lacks; the thumb rows are non-empty and
 * concatenate to the thumbs (so every thumb is in exactly one row); a primary thumb, when listed, is one of the
 * thumbs; every id names a switch of the board, on the hand's own body when the board has more than one; and no
 * switch is listed twice across both hands.
 */
export function validateBoardAssignment(board: LykillBoard, source: string): void {
  const id = board.id ?? '(missing id)';
  walkAssignment(board, (_check, field, detail) => fail(id, source, field, detail));
}

/** The rules of `validateBoardAssignment` and of the needs module, grouped by what Assign's check list names. */
export type AssignmentCheckId = 'structure' | 'assigned-once' | 'home-keys' | 'pointer-and-primary';

interface AssignmentProblem {
  check: AssignmentCheckId;
  field: string;
  detail: string;
}

/**
 * Every problem `validateBoardAssignment` would throw for, collected rather than thrown, so Assign
 * shows all of them at once. The same walk, so the rules are written once; an empty
 * list means the loader would accept the assignment.
 */
export function collectAssignmentProblems(board: LykillBoard): AssignmentProblem[] {
  const problems: AssignmentProblem[] = [];
  walkAssignment(board, (check, field, detail) => { problems.push({ check, field, detail }); });
  return problems;
}

/** Called for each broken rule. The loader's reporter throws; Assign's collects and the walk carries on. */
type AssignmentReporter = (check: AssignmentCheckId, field: string, detail: string) => void;

function walkAssignment(board: LykillBoard, report: AssignmentReporter): void {
  const a = board.assignment as unknown as Record<string, unknown> | undefined;
  if (a === undefined) return;
  if (a === null || typeof a !== 'object') { report('structure', 'assignment', 'must be an object'); return; }
  const hands = a.hands as Record<string, unknown> | undefined;
  if (!hands || typeof hands !== 'object') { report('structure', 'assignment.hands', 'must be an object'); return; }
  const handNames = Object.keys(hands);
  if (handNames.length === 0) report('structure', 'assignment.hands', 'must assign at least one hand');
  for (const name of handNames) {
    if (!HANDS.includes(name as LykillHand)) {
      report('structure', `assignment.hands.${name}`, 'is not a hand (left or right)');
    }
  }

  const switchById = new Map(board.switches.map((sw) => [sw.id, sw]));
  const multiBody = new Set(board.switches.map((sw) => sw.side)).size > 1;
  const listedBy = new Map<string, string>();
  const list = (hand: LykillHand, field: string, keyId: string): void => {
    const sw = switchById.get(keyId);
    if (!sw) { report('structure', field, `names ${JSON.stringify(keyId)}, which is not a switch of this board`); return; }
    if (multiBody && sw.side !== hand) {
      report('structure', field, `names ${keyId} on the ${sw.side} body; a ${hand}-hand key sits on the ${hand} body`);
    }
    const earlier = listedBy.get(keyId);
    if (earlier !== undefined) report('assigned-once', field, `lists ${keyId} again (already in ${earlier})`);
    listedBy.set(keyId, field);
  };

  for (const hand of HANDS) {
    const h = hands[hand] as Record<string, unknown> | undefined;
    if (h === undefined) continue;
    const at = `assignment.hands.${hand}`;
    if (h === null || typeof h !== 'object') { report('structure', at, 'must be an object'); continue; }
    const columns = h.columns as Record<string, unknown> | undefined;
    const homeKeys = h.homeKeys as Record<string, unknown> | undefined;
    const thumbRows = h.thumbRows as unknown;
    if (!columns || typeof columns !== 'object') { report('structure', `${at}.columns`, 'must be an object'); continue; }
    if (!homeKeys || typeof homeKeys !== 'object') { report('structure', `${at}.homeKeys`, 'must be an object'); continue; }
    if (!Array.isArray(thumbRows) || !thumbRows.every((row) => isIdList(row) && row.length > 0)) {
      report('structure', `${at}.thumbRows`, 'must be an array of non-empty arrays of switch ids'); continue;
    }
    if (!isIdList(h.thumbs)) { report('structure', `${at}.thumbs`, 'must be an array of switch ids'); continue; }
    if (!isIdList(h.neither)) { report('structure', `${at}.neither`, 'must be an array of switch ids'); continue; }
    const thumbs = h.thumbs;
    const rowsFlat = (thumbRows as string[][]).flat();
    if (rowsFlat.length !== thumbs.length || rowsFlat.some((keyId, i) => keyId !== thumbs[i])) {
      report('structure', `${at}.thumbs`, 'must be the thumb rows concatenated in order');
    }

    for (const [column, keys] of Object.entries(columns)) {
      const field = `${at}.columns.${column}`;
      if (!isAnatomicalColumn(column)) report('structure', field, 'is not a column code (pi, ri, mi, po; xpi, xpo; xpi1, xpo1, ...)');
      if (!isIdList(keys) || keys.length === 0) { report('structure', field, 'must be a non-empty array of switch ids'); continue; }
      keys.forEach((keyId) => list(hand, field, keyId));
      const home = homeKeys[column];
      if (home !== undefined && (typeof home !== 'string' || !keys.includes(home))) {
        report('home-keys', `${at}.homeKeys.${column}`, `must name one key of the column; got ${JSON.stringify(home)}`);
      }
    }
    for (const column of Object.keys(homeKeys)) {
      if (!(column in columns)) report('home-keys', `${at}.homeKeys.${column}`, 'names a column the hand does not have');
    }
    thumbs.forEach((keyId) => list(hand, `${at}.thumbs`, keyId));
    h.neither.forEach((keyId) => list(hand, `${at}.neither`, keyId));
    const primary = h.primaryThumb;
    if (thumbs.length > 0 && primary !== undefined && (typeof primary !== 'string' || !thumbs.includes(primary))) {
      report('pointer-and-primary', `${at}.primaryThumb`, `must name one of the thumbs; got ${JSON.stringify(primary)}`);
    }
    if (thumbs.length === 0 && primary !== undefined) {
      report('pointer-and-primary', `${at}.primaryThumb`, 'is set but the hand has no thumbs');
    }
  }
}

export const HANDS: readonly LykillHand[] = ['left', 'right'];
