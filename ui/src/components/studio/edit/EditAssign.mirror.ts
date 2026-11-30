/**
 * The Assign panel's "Mirror to the other hand": fills the other hand from the one assigned,
 * matching each key to the key nearest its mirrored flat position. On a board with two bodies the mirror is
 * about the midline between them (each body's own bounding-box centre stands for its side of it); on a
 * one-body board it is about the body's own centre line. The user corrects the exceptions by hand. On a board with
 * two bodies a click's edit on one hand is made on the other hand's twins too (`mirrorClickToOtherHand`); a one-body
 * board has one hand and no click is mirrored.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillHand, LykillHandAssignment, LykillSwitch } from '@/types/lykillBoard';
import {
  type AssignGroup, type AssignSwitchIndex, type AssignWork,
  applyColumnEditToOtherHand, applyKeyClick, columnOfKey, isKeyAssigned, normalizeHand,
} from './EditAssign.work';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** One key pitch, mm: a key with no counterpart within it is left unassigned. */
const MATCH_LIMIT_MM = 19.05;

const centreOf = (switches: readonly LykillSwitch[]): { x: number; y: number } => {
  const xs = switches.map((sw) => sw.x);
  const ys = switches.map((sw) => sw.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
};

/** Every key the hand holds, in any group. */
function keysOf(h: LykillHandAssignment): string[] {
  return [...Object.values(h.columns).flatMap((keys) => keys ?? []), ...h.thumbs, ...h.neither];
}

/**
 * Each of `keys` (keys of `from`'s side) matched to the key of the other side nearest its mirrored position, among
 * the keys `offered` allows. A key with none within a pitch has no match.
 */
function matchMirrored(
  board: LykillBoard, keys: ReadonlySet<string>, from: LykillHand, offered: (id: string) => boolean,
): Map<string, string> {
  const multiBody = new Set(board.switches.map((sw) => sw.side)).size > 1;
  const to: LykillHand = from === 'left' ? 'right' : 'left';
  const sourceBody = multiBody ? board.switches.filter((sw) => sw.side === from) : board.switches;
  const targetBody = multiBody ? board.switches.filter((sw) => sw.side === to) : board.switches;
  const sourceCentre = centreOf(sourceBody);
  const targetCentre = centreOf(targetBody);
  const candidates = targetBody.filter((sw) => !keys.has(sw.id) && offered(sw.id));

  const pairs: Array<{ from: string; to: string; distance: number }> = [];
  for (const sw of sourceBody) {
    if (!keys.has(sw.id)) continue;
    const mirroredX = targetCentre.x - (sw.x - sourceCentre.x);
    const mirroredY = sw.y - sourceCentre.y + targetCentre.y;
    for (const candidate of candidates) {
      const distance = Math.hypot(candidate.x - mirroredX, candidate.y - mirroredY);
      if (distance <= MATCH_LIMIT_MM) pairs.push({ from: sw.id, to: candidate.id, distance });
    }
  }
  pairs.sort((a, b) => a.distance - b.distance);
  const matched = new Map<string, string>();
  const taken = new Set<string>();
  for (const pair of pairs) {
    if (matched.has(pair.from) || taken.has(pair.to)) continue;
    matched.set(pair.from, pair.to);
    taken.add(pair.to);
  }
  return matched;
}

/** The key of the source hand matched to the key of the other hand nearest its mirrored position. */
const matchKeys = (board: LykillBoard, source: LykillHandAssignment, from: LykillHand): Map<string, string> =>
  matchMirrored(board, new Set(keysOf(source)), from, () => true);

/**
 * The keys of the other side that mirror `keys` of `from`'s side, in the order given; a key with no counterpart
 * among those `offered` allows is left out. What a finger column's click carries to the other hand.
 */
function mirroredKeys(
  board: LykillBoard, keys: readonly string[], from: LykillHand, offered: (id: string) => boolean,
): string[] {
  const matched = matchMirrored(board, new Set(keys), from, offered);
  return keys.flatMap((keyId) => {
    const twin = matched.get(keyId);
    return twin === undefined ? [] : [twin];
  });
}

/** The other hand, built from `from`'s hand of the work. A key with no mirrored counterpart is left out of it. */
export function mirrorHand(board: LykillBoard, work: AssignWork, from: LykillHand): LykillHandAssignment {
  const source = work[from];
  const matched = matchKeys(board, source, from);
  const mapKeys = (keys: readonly string[]): string[] =>
    keys.flatMap((keyId) => {
      const mapped = matched.get(keyId);
      return mapped === undefined ? [] : [mapped];
    });

  const columns: LykillHandAssignment['columns'] = {};
  const homeKeys: LykillHandAssignment['homeKeys'] = {};
  for (const [column, keys] of Object.entries(source.columns) as Array<[AnatomicalColumnType, string[]]>) {
    columns[column] = mapKeys(keys);
    const home = source.homeKeys[column];
    const mappedHome = home === undefined ? undefined : matched.get(home);
    if (mappedHome !== undefined) homeKeys[column] = mappedHome;
  }
  const primary = source.primaryThumb === undefined ? undefined : matched.get(source.primaryThumb);
  const thumbRows = source.thumbRows.map(mapKeys);
  return normalizeHand({
    columns, homeKeys, thumbRows, neither: mapKeys(source.neither),
    ...(primary === undefined ? {} : { primaryThumb: primary }),
  });
}

/**
 * A click's edit made on the other hand too, on the keys that mirror the ones it touched: `before` and `after` are
 * the work either side of the click of `keyId` on `hand` with `group` armed. What joins a group on the other hand
 * must be a key no group holds there; what leaves, or loses a role, must hold it. Keys marked neither are not
 * carried. The same work back when there is nothing to carry.
 */
export function mirrorClickToOtherHand(
  board: LykillBoard, before: AssignWork, after: AssignWork, hand: LykillHand, group: AssignGroup, keyId: string,
  switchById: AssignSwitchIndex,
): AssignWork {
  if (after === before) return after;
  const other: LykillHand = hand === 'left' ? 'right' : 'left';
  const anyKey = (): boolean => true;
  const unassigned = (id: string): boolean => !isKeyAssigned(after.left, id) && !isKeyAssigned(after.right, id);

  if (group.kind === 'column') {
    // Every column the click changed: the pointer's column, put in first, fills the others with it. The keys that
    // left a column are carried first, every column's, so a key that goes from one column to another frees its
    // twin before the twin is put in the other. A twin is the other side's key nearest the mirrored place among the keys
    // the clicked hand does not hold; it joins only when no group holds it (`applyColumnEditToOtherHand`).
    const touched = [...new Set([...Object.keys(before[hand].columns), ...Object.keys(after[hand].columns)])] as AnatomicalColumnType[];
    const was = (column: AnatomicalColumnType): string[] => before[hand].columns[column] ?? [];
    const is = (column: AnatomicalColumnType): string[] => after[hand].columns[column] ?? [];
    const notMine = (id: string): boolean => !isKeyAssigned(after[hand], id);
    let work = after;
    for (const column of touched) {
      const gone = was(column).filter((k) => !is(column).includes(k));
      work = applyColumnEditToOtherHand(work, hand, column, [], mirroredKeys(board, gone, hand, anyKey), switchById);
    }
    for (const column of touched) {
      const joined = is(column).filter((k) => !was(column).includes(k));
      work = applyColumnEditToOtherHand(work, hand, column, mirroredKeys(board, joined, hand, notMine), [], switchById);
    }
    return work;
  }
  if (group.kind === 'neither') return after;

  const [twin] = mirroredKeys(board, [keyId], hand, anyKey);
  if (twin === undefined) return after;
  const mine = after[hand];
  const theirs = after[other];
  // The click on the twin is the same click: it is made when it would leave the twin as the clicked key now is.
  let carry: boolean;
  if (group.kind === 'thumbRow') {
    const joined = mine.thumbRows[group.row]?.includes(keyId) ?? false;
    const twinIn = theirs.thumbRows[group.row]?.includes(twin) ?? false;
    carry = joined ? !twinIn && unassigned(twin) : twinIn;
  } else if (group.kind === 'primary') {
    const set = mine.primaryThumb === keyId;
    carry = set ? theirs.thumbs.includes(twin) && theirs.primaryThumb !== twin : theirs.primaryThumb === twin;
  } else {
    // The column the key was in before the click: taking the pointer's home key out empties the hand's columns.
    const column = columnOfKey(before[hand], keyId);
    const twinColumn = columnOfKey(theirs, twin);
    if (column === undefined || twinColumn === undefined) return after;
    const set = mine.homeKeys[column] === keyId;
    carry = set ? theirs.homeKeys[twinColumn] !== twin : theirs.homeKeys[twinColumn] === twin;
  }
  return carry ? applyKeyClick(after, other, group, twin, switchById) : after;
}

