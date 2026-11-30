/**
 * Row and column sets from a board's assignment: the one resolver behind the app's row / column selection scopes on a loaded board.
 *
 * The rule, from the assigned groups and the keys' FLAT positions only (the board's own `x`, `y`; never a matrix
 * column or row, never a solved pose):
 *  - COLUMN of a finger key: the keys of the same assigned finger column of the same hand.
 *  - ROW of a finger key: across the hand's finger columns, the keys at the same STEP from their own column's
 *    home key. A column's keys are ordered along it by flat Y (the board's +Y is away from the user), step 0 is
 *    the home key, +1 the next key away from the user, -1 the next toward the user. A column with no home key
 *    (an assignment in progress) takes no part; a column the step falls off the end of has no key in that row.
 *  - A thumb key: its ROW is its marked thumb row; its column is itself only.
 *  - A "neither" key, an unassigned key, or a key not in the pool: itself only.
 *
 * Pure: no store, no viewport. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHand, LykillHandAssignment } from '@/types/lykillBoard';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** A key's flat position (the board's `x`, `y`, mm). */
interface FlatPoint {
  x: number;
  y: number;
}

/** An assignment, complete or in progress: each hand's groups, any of which may be missing. */
export interface AssignmentLike {
  hands: Partial<Record<LykillHand, Partial<LykillHandAssignment>>>;
}

export type FlatPositions = ReadonlyMap<string, FlatPoint>;

const HANDS: readonly LykillHand[] = ['left', 'right'];

/** The positions of `switches`, by id. */
export const flatPositionsOf = (switches: ReadonlyArray<{ id: string; x: number; y: number }>): FlatPositions =>
  new Map(switches.map((sw) => [sw.id, { x: sw.x, y: sw.y }]));

/** A column's keys ordered along it: ascending flat Y (toward the user first); a key with no position is left out. */
export function orderColumnKeys(keys: readonly string[], positions: FlatPositions): string[] {
  return keys
    .filter((id) => positions.has(id))
    .sort((a, b) => {
      const pa = positions.get(a)!;
      const pb = positions.get(b)!;
      return pa.y - pb.y || pa.x - pb.x || a.localeCompare(b);
    });
}

/**
 * The first pair of keys of the column that cannot be ordered along it: two at the same flat Y within `tolMm`
 * of each other. Null when the column orders cleanly.
 */
export function findColumnTie(keys: readonly string[], positions: FlatPositions, tolMm: number): [string, string] | null {
  const ordered = orderColumnKeys(keys, positions);
  for (let i = 1; i < ordered.length; i++) {
    if (positions.get(ordered[i])!.y - positions.get(ordered[i - 1])!.y <= tolMm) return [ordered[i - 1], ordered[i]];
  }
  return null;
}

type ColumnEntries = Array<[AnatomicalColumnType, string[]]>;

/**
 * The keys that share `keyId`'s row or column under `assignment`, `keyId` included. A key the assignment does
 * not place in a finger column or a thumb row is its own set.
 */
export function resolveAssignmentScope(
  assignment: AssignmentLike, positions: FlatPositions, keyId: string, scope: 'row' | 'column',
): string[] {
  for (const hand of HANDS) {
    const h = assignment.hands[hand];
    if (!h) continue;
    const thumbRow = h.thumbRows?.find((row) => row.includes(keyId));
    if (thumbRow) return scope === 'row' ? thumbRow.filter((id) => positions.has(id)) : [keyId];
    const columns = Object.entries(h.columns ?? {}) as ColumnEntries;
    const mine = columns.find(([, keys]) => keys.includes(keyId));
    if (!mine) continue;
    const ordered = orderColumnKeys(mine[1], positions);
    if (scope === 'column') return ordered.length > 0 ? ordered : [keyId];

    const home = h.homeKeys?.[mine[0]];
    const homeIndex = home === undefined ? -1 : ordered.indexOf(home);
    const keyIndex = ordered.indexOf(keyId);
    if (homeIndex < 0 || keyIndex < 0) return [keyId];
    const step = keyIndex - homeIndex;
    const row: string[] = [];
    for (const [column, keys] of columns) {
      const columnHome = h.homeKeys?.[column];
      const order = orderColumnKeys(keys, positions);
      const at = columnHome === undefined ? -1 : order.indexOf(columnHome);
      if (at < 0) continue;
      const member = order[at + step];
      if (member !== undefined) row.push(member);
    }
    return row.includes(keyId) ? row : [keyId];
  }
  return [keyId];
}
