/**
 * The Assign panel's assignment edits: the pure rules of "click a group to arm it, click
 * switches to put them in it". A click on a key already in the armed group takes it out of the group, and that is
 * all it does to the key; putting a key in a group takes it out of every other group (of either hand). A click with a finger column armed
 * puts the clicked key's whole line in the column (`EditAssign.columnLine.ts`), each key then taken out by its own click. On a
 * split board the pointer's column, put in first, names every other column by its count out from it. The
 * store carries a click's edit to the other hand's mirrored keys (`EditAssign.mirror.ts` `mirrorClickToOtherHand`).
 *
 * Pure: no store, no viewport. Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  LykillAssignment, LykillBoard, LykillHand, LykillHandAssignment, LykillSwitch,
} from '@/types/lykillBoard';
import { columnLineOf, columnLinesBeside } from './EditAssign.columnLine';
import { columnTopDown, mainMatrixHomeRow, proposeHomeKeys } from './EditAssign.homeProposal';
import { extendedColumnOf, type AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

export const ASSIGN_HANDS: readonly LykillHand[] = ['left', 'right'];

/** The group a click puts keys into (or takes them out of). */
export type AssignGroup =
  | { kind: 'column'; column: AnatomicalColumnType }
  | { kind: 'thumbRow'; row: number }
  | { kind: 'primary' }
  | { kind: 'home' }
  | { kind: 'neither' };

/** Both hands, always: a hand nobody has put a key in is empty. */
export type AssignWork = Record<LykillHand, LykillHandAssignment>;

/** How a key reads in the viewport while the Assign panel shows. */
export type AssignKeyRole = 'primary' | 'home' | 'armed' | 'assigned' | 'unassigned';

export type AssignSwitchIndex = ReadonlyMap<string, LykillSwitch>;

/** A thumb hand starts with two rows to click into; more are added by hand. */
const MIN_THUMB_ROWS = 2;

const emptyHand = (): LykillHandAssignment => ({
  columns: {}, homeKeys: {}, thumbRows: [[], []], thumbs: [], neither: [],
});

export const emptyWork = (): AssignWork => ({ left: emptyHand(), right: emptyHand() });

export const indexSwitches = (board: LykillBoard): AssignSwitchIndex =>
  new Map(board.switches.map((sw) => [sw.id, sw]));

/** The hand with `thumbs` rebuilt from its rows, which is the one place the two are kept in step. */
const withThumbs = (h: LykillHandAssignment): LykillHandAssignment => ({ ...h, thumbs: h.thumbRows.flat() });

/** A hand read from a saved assignment or a draft (possibly partial) into the full working shape. */
export function normalizeHand(src: Partial<LykillHandAssignment> | undefined): LykillHandAssignment {
  const columns: LykillHandAssignment['columns'] = {};
  for (const [column, keys] of Object.entries(src?.columns ?? {}) as Array<[AnatomicalColumnType, string[]]>) {
    if (keys.length > 0) columns[column] = keys.slice();
  }
  const homeKeys: LykillHandAssignment['homeKeys'] = {};
  for (const [column, keyId] of Object.entries(src?.homeKeys ?? {}) as Array<[AnatomicalColumnType, string]>) {
    if (columns[column]?.includes(keyId)) homeKeys[column] = keyId;
  }
  const rows = (src?.thumbRows ?? []).map((row) => row.slice());
  while (rows.length < MIN_THUMB_ROWS) rows.push([]);
  const hand: LykillHandAssignment = withThumbs({
    columns, homeKeys, thumbRows: rows, thumbs: [], neither: (src?.neither ?? []).slice(),
  });
  if (src?.primaryThumb !== undefined && hand.thumbs.includes(src.primaryThumb)) hand.primaryThumb = src.primaryThumb;
  return hand;
}

/**
 * The assignment's starting point for a board: its saved assignment, else both hands empty (every key unassigned, for the
 * person to click; a board file declares no finger, thumb or home key).
 */
export function workFromBoard(board: LykillBoard): AssignWork {
  if (!board.assignment) return emptyWork();
  return { left: normalizeHand(board.assignment.hands.left), right: normalizeHand(board.assignment.hands.right) };
}

/** The finger column of the hand a key is in, if any. */
export function columnOfKey(h: LykillHandAssignment, keyId: string): AnatomicalColumnType | undefined {
  for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
    if (keys.includes(keyId)) return column;
  }
  return undefined;
}

/** Is the key in any group of the hand? */
export const isKeyAssigned = (h: LykillHandAssignment, keyId: string): boolean =>
  columnOfKey(h, keyId) !== undefined || h.thumbs.includes(keyId) || h.neither.includes(keyId);

/**
 * The hand with the key taken out of every group, and out of the home / primary roles it held. A finger column
 * emptied stays as an empty list (a column is a SLOT and belongs to its finger) with no home key;
 * the saved shape leaves it out (`finalizeHand`).
 */
function withoutKey(h: LykillHandAssignment, keyId: string): LykillHandAssignment {
  const columns: LykillHandAssignment['columns'] = {};
  const homeKeys = { ...h.homeKeys };
  for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
    const kept = keys.filter((k) => k !== keyId);
    columns[column] = kept;
    if (homeKeys[column] === keyId || kept.length === 0) delete homeKeys[column];
  }
  const next = withThumbs({
    ...h, columns, homeKeys, thumbRows: h.thumbRows.map((row) => row.filter((k) => k !== keyId)),
    neither: h.neither.filter((k) => k !== keyId),
  });
  if (next.primaryThumb === keyId) delete next.primaryThumb;
  return next;
}

/** Both hands with the key taken out of every group. */
const stripKey = (work: AssignWork, keyId: string): AssignWork => ({
  left: withoutKey(work.left, keyId), right: withoutKey(work.right, keyId),
});

/**
 * After an edit: a column with no home key (or a lost one) gets one proposed from the pointer's home key. An empty
 * column (a slot) gets none: `proposeHomeKeys` proposes from the column's keys, and a slot has none. On a split
 * board a pointer column with no home key is given its own first (`mainMatrixHomeRow`), so the home row sets itself
 * once the hand's four fingers hold keys. That happens only when the edit put keys IN (`grew`): a key taken out, or
 * a home key clicked off, never has another chosen in its place.
 */
function withProposedHomes(h: LykillHandAssignment, switchById: AssignSwitchIndex, grew: boolean): LykillHandAssignment {
  let hand = h;
  if (grew && hand.homeKeys.po === undefined && isSplitBoard(switchById)) {
    const row = mainMatrixHomeRow(hand);
    const pointer = columnTopDown(hand.columns.po ?? [], switchById);
    if (row !== undefined && pointer[row] !== undefined) {
      hand = { ...hand, homeKeys: { ...hand.homeKeys, po: pointer[row] } };
    }
  }
  const pointerHome = hand.homeKeys.po;
  return pointerHome === undefined ? hand : proposeHomeKeys(hand, pointerHome, switchById);
}

/** Does the board hold two bodies? The home row sets itself on a split board only. */
const isSplitBoard = (switchById: AssignSwitchIndex): boolean =>
  new Set([...switchById.values()].map((sw) => sw.side)).size > 1;

/** The finger columns out from the pointer's, away from the thumb, in order; past the pinky they are the extended pinky columns, numbered. */
const OUTWARD_COLUMNS: readonly AnatomicalColumnType[] = ['mi', 'ri', 'pi'];

/**
 * A click on `keyId` with `group` armed, on `hand`. The same work back (same object) when the click does nothing,
 * as it does when `keyId` is no switch of the board (a click on a part or a zone has no key under it).
 */
export function applyKeyClick(
  work: AssignWork, hand: LykillHand, group: AssignGroup, keyId: string, switchById: AssignSwitchIndex,
): AssignWork {
  if (!switchById.has(keyId)) return work;
  const mine = work[hand];
  const put = (h: LykillHandAssignment, base: AssignWork = work): AssignWork => ({ ...base, [hand]: h });

  switch (group.kind) {
    case 'column': {
      const members = mine.columns[group.column] ?? [];
      if (members.includes(keyId)) return put(withProposedHomes(withoutKey(mine, keyId), switchById, false));
      // The clicked key brings the line it stands in: the keys above and below it that no group holds yet.
      const unassigned = (id: string): boolean => !isKeyAssigned(work.left, id) && !isKeyAssigned(work.right, id);
      const line = columnLineOf(keyId, switchById, unassigned);
      const base = stripKey(work, keyId);
      const h = base[hand];
      const columns: LykillHandAssignment['columns'] = { ...h.columns, [group.column]: [...members, ...line] };
      // The pointer's column names the rest: on a split board with no other finger column filled yet, every
      // column beside it is put in by its count out from the pointer's.
      const othersEmpty = Object.entries(h.columns).every(([column, keys]) => column === 'po' || (keys ?? []).length === 0);
      if (group.column === 'po' && othersEmpty && isSplitBoard(switchById)) {
        const beside = columnLinesBeside(columns.po ?? [], hand, switchById, unassigned);
        beside.inner.forEach((keys, i) => { columns[extendedColumnOf('pointer', i + 1)] = keys; });
        beside.outer.forEach((keys, i) => { columns[OUTWARD_COLUMNS[i] ?? extendedColumnOf('pinky', i + 1 - OUTWARD_COLUMNS.length)] = keys; });
      }
      return put(withProposedHomes({ ...h, columns }, switchById, true), base);
    }
    case 'thumbRow': {
      if (mine.thumbRows[group.row]?.includes(keyId)) return put(withoutKey(mine, keyId));
      const base = stripKey(work, keyId);
      const h = base[hand];
      const rows = h.thumbRows.map((row) => row.slice());
      while (rows.length <= group.row) rows.push([]);
      rows[group.row].push(keyId);
      return put(withThumbs({ ...h, thumbRows: rows }), base);
    }
    case 'neither': {
      if (mine.neither.includes(keyId)) return put(withoutKey(mine, keyId));
      const base = stripKey(work, keyId);
      return put({ ...base[hand], neither: [...base[hand].neither, keyId] }, base);
    }
    case 'primary': {
      if (!mine.thumbs.includes(keyId)) return work;
      const next = { ...mine };
      if (mine.primaryThumb === keyId) delete next.primaryThumb;
      else next.primaryThumb = keyId;
      return put(next);
    }
    case 'home': {
      const column = columnOfKey(mine, keyId);
      if (column === undefined) return work;
      // A click on the column's current home key takes it out, as every other group's click does; the next click
      // on a key of the column sets it.
      if (mine.homeKeys[column] === keyId) {
        // The pointer's home key is the home row's primary key, and the finger columns and home keys were set
        // from the pointer's column: taken out, the hand's fingers start again from nothing. Its thumbs stay.
        if (column === 'po') return put({ ...mine, columns: {}, homeKeys: {} });
        const homeKeys = { ...mine.homeKeys };
        delete homeKeys[column];
        return put({ ...mine, homeKeys });
      }
      // The table's mains are set: moving a column's home key moves that column's alone. The pointer's new home key
      // proposes one only for a column that has none yet.
      const h = { ...mine, homeKeys: { ...mine.homeKeys, [column]: keyId } };
      return put(column === 'po' ? proposeHomeKeys(h, keyId, switchById) : h);
    }
  }
}

/**
 * A finger column's edit carried to the other hand: `added` (keys of the other hand no group holds) join its
 * `column`, `removed` (keys in that column) leave it. The same work back when there is nothing to carry.
 */
export function applyColumnEditToOtherHand(
  work: AssignWork, hand: LykillHand, column: AnatomicalColumnType, added: readonly string[], removed: readonly string[],
  switchById: AssignSwitchIndex,
): AssignWork {
  const other: LykillHand = hand === 'left' ? 'right' : 'left';
  let h = work[other];
  const joining = added.filter((keyId) => !isKeyAssigned(work.left, keyId) && !isKeyAssigned(work.right, keyId));
  const leaving = removed.filter((keyId) => h.columns[column]?.includes(keyId));
  if (joining.length === 0 && leaving.length === 0) return work;
  for (const keyId of leaving) h = withoutKey(h, keyId);
  if (joining.length > 0) h = { ...h, columns: { ...h.columns, [column]: [...(h.columns[column] ?? []), ...joining] } };
  return { ...work, [other]: withProposedHomes(h, switchById, joining.length > 0) };
}

/**
 * The group a new key joins (`cellAssignment`, `keyboardStore.offPcbSwitches.cells.ts`): a group of `AssignGroup`, and for a thumb row whether the row is NEW
 * (inserted at `row`, the rows from it renumbering) and the key's place `at` in the row's order.
 */
export type AssignAddGroup =
  | Extract<AssignGroup, { kind: 'column' | 'neither' }>
  | { kind: 'thumbRow'; row: number; newRow: boolean; at: number };

/** Is the key in any group of either hand? */
const isInWork =(work: AssignWork, keyId: string): boolean => ASSIGN_HANDS.some((name) => isKeyAssigned(work[name], keyId));

/**
 * The work with the added `keyId` put in `group` on `hand`. A key already in a group (of either hand) is
 * never moved: the same work back. `switchById` must hold the added key, so a column it opens gets a home key proposed.
 */
export function applyAdd(
  work: AssignWork, hand: LykillHand, keyId: string, group: AssignAddGroup, switchById: AssignSwitchIndex,
): AssignWork {
  if (isInWork(work, keyId)) return work;
  const h = work[hand];
  const put = (next: LykillHandAssignment): AssignWork => ({ ...work, [hand]: next });
  switch (group.kind) {
    case 'column': {
      const members = h.columns[group.column] ?? [];
      return put(withProposedHomes({ ...h, columns: { ...h.columns, [group.column]: [...members, keyId] } }, switchById, true));
    }
    case 'thumbRow': {
      const rows = h.thumbRows.map((row) => row.slice());
      if (group.newRow) rows.splice(group.row, 0, []);
      while (rows.length <= group.row) rows.push([]);
      rows[group.row].splice(Math.min(group.at, rows[group.row].length), 0, keyId);
      return put(withThumbs({ ...h, thumbRows: rows }));
    }
    case 'neither':
      return put({ ...h, neither: [...h.neither, keyId] });
  }
}

/** Is the key in the armed group of the hand? (Home keys and the primary thumb read as roles of their own.) */
function inGroup(h: LykillHandAssignment, group: AssignGroup, keyId: string): boolean {
  switch (group.kind) {
    case 'column': return h.columns[group.column]?.includes(keyId) ?? false;
    case 'thumbRow': return h.thumbRows[group.row]?.includes(keyId) ?? false;
    case 'neither': return h.neither.includes(keyId);
    case 'primary': return h.thumbs.includes(keyId);
    case 'home': return Object.values(h.homeKeys).includes(keyId);
  }
}

/**
 * How a key reads in the viewport: the primary keys first (the primary thumb, and the pointer column's home
 * key, which is the home row's primary), then the other home keys, the armed group, then any other group.
 */
export function keyRole(
  work: AssignWork, hand: LykillHand, armed: AssignGroup | null, keyId: string,
): AssignKeyRole {
  const both = ASSIGN_HANDS.map((name) => work[name]);
  if (both.some((h) => h.primaryThumb === keyId || h.homeKeys.po === keyId)) return 'primary';
  if (both.some((h) => Object.values(h.homeKeys).includes(keyId))) return 'home';
  if (armed && inGroup(work[hand], armed, keyId)) return 'armed';
  return both.some((h) => isKeyAssigned(h, keyId)) ? 'assigned' : 'unassigned';
}

/**
 * The hand finalized into the saved shape: no empty rows, no empty column (an empty slot is unused: the checks and
 * the file never see it), no home key for a column the hand lacks.
 */
function finalizeHand(h: LykillHandAssignment): LykillHandAssignment {
  const columns: LykillHandAssignment['columns'] = {};
  for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
    if (keys.length > 0) columns[column] = keys;
  }
  const next = withThumbs({ ...h, columns, thumbRows: h.thumbRows.filter((row) => row.length > 0) });
  return normalizeFinal(next);
}

function normalizeFinal(h: LykillHandAssignment): LykillHandAssignment {
  const homeKeys: LykillHandAssignment['homeKeys'] = {};
  for (const [column, keyId] of Object.entries(h.homeKeys) as Array<[AnatomicalColumnType, string]>) {
    if (h.columns[column]?.includes(keyId)) homeKeys[column] = keyId;
  }
  return { ...h, homeKeys };
}

/** Does the hand hold any key at all? */
export const isHandEmpty = (h: LykillHandAssignment): boolean =>
  Object.values(h.columns).every((keys) => (keys?.length ?? 0) === 0) && h.thumbs.length === 0 && h.neither.length === 0;

/** Does the board have a single body (every key on one side)? Its keys carry no hand. */
export const isOneBody = (board: LykillBoard): boolean => new Set(board.switches.map((sw) => sw.side)).size <= 1;

/** The hand the work on a board actually uses: the only hand with keys when there is one, otherwise left. */
export function handOfWork(work: AssignWork): LykillHand {
  return isHandEmpty(work.left) && !isHandEmpty(work.right) ? 'right' : 'left';
}

/** The work with the whole assignment of `from` moved to the other hand, `from` left empty. */
export function moveHandToOther(work: AssignWork, from: LykillHand): AssignWork {
  const to: LykillHand = from === 'left' ? 'right' : 'left';
  return { ...emptyWork(), [to]: work[from] };
}

/** The work as the assignment it describes, whole or in part (a hand that holds no key is left out). */
export function workToAssignment(work: AssignWork): LykillAssignment {
  const hands: LykillAssignment['hands'] = {};
  for (const hand of ASSIGN_HANDS) {
    if (!isHandEmpty(work[hand])) hands[hand] = finalizeHand(work[hand]);
  }
  return { hands };
}

/** How many of the board's keys the work has put in a group. */
export const countAssigned = (work: AssignWork, board: LykillBoard): number =>
  board.switches.filter((sw) => ASSIGN_HANDS.some((hand) => isKeyAssigned(work[hand], sw.id))).length;
