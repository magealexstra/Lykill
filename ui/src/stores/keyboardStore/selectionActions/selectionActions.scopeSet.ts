/**
 * selectionActions.scopeSet -- THE selected set of a Row or Column scope: one function over the board's EFFECTIVE
 * switches (the keys the user added in, the ones deleted out), read by the highlight, the moves, the gizmo, the add,
 * the delete and both markers, so what is lit is what moves, what an add extends and what a delete removes.
 *
 * On a board with an assignment the set is the assignment's (`resolveAssignmentScope`: a finger column, the keys at
 * one step from their columns' home keys, a thumb row), with every added key laid into it first:
 *  - an added finger key joins the column it was added to (`anatomicalCol`) on the hand of its nearest assigned
 *    finger key; a column the user made has no home key in the file, so its home is its key nearest a home key of
 *    the hand (the key added beside a home key);
 *  - an added thumb key joins the thumb row the cluster's row solve reads it into (`resolveThumbRowMembers`), a row
 *    of its own when it shares none.
 * A board with no assignment has the matrix rule (`resolveRowMembers` / `resolveColumnMembers`): a finger row is the side's keys of
 * one matrix row, a finger column the side's keys of one `anatomicalCol` (the matrix column where a key has none), and
 * a thumb anchor's row or column its thumb row or the thumb keys stacked over it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAssignment, LykillBoard, LykillHand, LykillSwitch } from '@/types/lykillBoard';
import { resolveBoardAssignment } from '@/data/boardLoader.assignment';
import { flatPositionsOf, resolveAssignmentScope, type AssignmentLike } from '@/data/assignmentRowsColumns';
import { resolveColumnMembers, resolveRowMembers, resolveThumbRowMembers } from '../keyboardStore.offPcbSwitches.placement';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

const HANDS: readonly LykillHand[] = ['left', 'right'];

interface WorkingHand {
  columns: Partial<Record<AnatomicalColumnType, string[]>>;
  homeKeys: Partial<Record<AnatomicalColumnType, string>>;
  thumbRows: string[][];
}

/** Every key of the columns, in one list. */
const idsOfColumns = (columns: WorkingHand['columns']): string[] =>
  Object.values(columns).flatMap((keys) => keys ?? []);

const distance = (a: LykillSwitch, b: LykillSwitch): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The hand whose keys (`idsOf`) hold the one nearest `sw` on its body; null when no hand has one there. */
function nearestHand(
  sw: LykillSwitch, hands: Partial<Record<LykillHand, WorkingHand>>, byId: ReadonlyMap<string, LykillSwitch>,
  idsOf: (hand: WorkingHand) => string[],
): LykillHand | null {
  let best: LykillHand | null = null;
  let bestDistance = Infinity;
  for (const hand of HANDS) {
    const h = hands[hand];
    if (!h) continue;
    for (const id of idsOf(h)) {
      const other = byId.get(id);
      if (!other || other.side !== sw.side) continue;
      const d = distance(sw, other);
      if (d < bestDistance) { bestDistance = d; best = hand; }
    }
  }
  return best;
}

/** `assignment` with every switch of `all` it does not name (the keys the user added) laid into its columns and thumb rows. */
function withAddedKeys(assignment: LykillAssignment, all: readonly LykillSwitch[]): AssignmentLike {
  const byId = new Map(all.map((sw) => [sw.id, sw]));
  const hands: Partial<Record<LykillHand, WorkingHand>> = {};
  const named = new Set<string>();
  for (const hand of HANDS) {
    const h = assignment.hands[hand];
    if (!h) continue;
    const columns: WorkingHand['columns'] = {};
    for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) columns[column] = [...keys];
    hands[hand] = { columns, homeKeys: { ...h.homeKeys }, thumbRows: h.thumbRows.map((row) => [...row]) };
    for (const id of [...idsOfColumns(h.columns), ...h.thumbs, ...h.neither]) named.add(id);
  }
  const added = all.filter((sw) => !named.has(sw.id));
  if (added.length === 0) return assignment;

  const fingerIds = (h: WorkingHand): string[] => idsOfColumns(h.columns);
  for (const sw of added) {
    if (sw.isThumb) {
      const hand = nearestHand(sw, hands, byId, (h) => h.thumbRows.flat());
      const h = hand ? hands[hand] : undefined;
      if (!h) continue;
      const solved = new Set(resolveThumbRowMembers(all, sw).map((m) => m.id));
      const row = h.thumbRows.find((r) => r.some((id) => solved.has(id)));
      if (row) row.push(sw.id); else h.thumbRows.push([sw.id]);
    } else if (sw.anatomicalCol) {
      const hand = nearestHand(sw, hands, byId, fingerIds);
      const h = hand ? hands[hand] : undefined;
      if (!h) continue;
      (h.columns[sw.anatomicalCol] ??= []).push(sw.id);
    }
  }
  // A column the user made: its home is its key nearest one of the hand's home keys.
  for (const hand of HANDS) {
    const h = hands[hand];
    if (!h) continue;
    const homes = Object.values(h.homeKeys).map((id) => (id === undefined ? undefined : byId.get(id))).filter((sw): sw is LykillSwitch => sw !== undefined);
    for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
      if (h.homeKeys[column] !== undefined || homes.length === 0) continue;
      let home: string | undefined;
      let homeDistance = Infinity;
      for (const id of keys) {
        const sw = byId.get(id);
        if (!sw) continue;
        const d = Math.min(...homes.map((other) => distance(sw, other)));
        if (d < homeDistance) { homeDistance = d; home = id; }
      }
      if (home !== undefined) h.homeKeys[column] = home;
    }
  }
  return { hands };
}

/**
 * The keys of `keyId`'s row or column on `board`, `keyId` included, over `all` (the board's effective switches):
 * the board's assignment, else the matrix rule. Null with no board loaded.
 */
export function resolveScopeSetIds(
  board: LykillBoard | null, all: readonly LykillSwitch[], keyId: string, scope: 'row' | 'column',
): string[] | null {
  const assignment = resolveBoardAssignment(board);
  if (board && assignment) return resolveAssignmentScope(withAddedKeys(assignment, all), flatPositionsOf(all), keyId, scope);
  if (!board) return null;
  const anchor = all.find((sw) => sw.id === keyId);
  if (!anchor) return [keyId];
  const members = scope === 'row' ? resolveRowMembers(all, anchor) : resolveColumnMembers(all, anchor);
  return members.length > 0 ? members.map((sw) => sw.id) : [keyId];
}
