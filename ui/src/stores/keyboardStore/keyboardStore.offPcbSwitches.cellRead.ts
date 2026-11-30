/**
 * THE READ of one hand's cells for the table (`keyboardStore.offPcbSwitches.cells.ts`, whose head states the rules):
 * its finger cells (`fingerCells`), by column and by order from each column's home row, and its thumb cells
 * (`thumbCells`), by row and by place along the row in the frame the table is read in (`thumbFrameOf`: the primary
 * thumb's own, or about the hand's ring, `boardWellPose.thumbRing.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHand, LykillHandAssignment, LykillSwitch } from '@/types/lykillBoard';
import type { PitchMm } from '@/data/keyPitch.footprints';
import { offPcbSeatAt, SLOT_TOLERANCE_MM } from './keyboardStore.offPcbSwitches.placement';
import { thumbTableFrame, type ThumbTableFrame } from '@/components/viewport/boardWellPose/boardWellPose.thumbRing';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';
import { chainOrder } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { type GridCell } from './keyboardStore.offPcbSwitches.keyName';
import { fingerRowsFromHome } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.thumbAssembly';

/** The unit vectors one pitch inboard and one pitch up of `sw` in its own frame, in plan, for `hand` (a one-body
 * board's right hand reads its inboard toward -X, as the right body's does). */
function frameOf(sw: LykillSwitch, hand: LykillHand, pitch: PitchMm): { inboard: [number, number]; up: [number, number] } {
  const unit = (dx: number, dy: number): [number, number] => {
    const [x, y] = offPcbSeatAt(sw, dx, dy, 1, pitch);
    const length = Math.hypot(x - sw.x, y - sw.y);
    return [(x - sw.x) / length, (y - sw.y) / length];
  };
  const [ix, iy] = unit(1, 0);
  const flip = sw.side === 'center' && hand === 'right' ? -1 : 1;
  return { inboard: [flip * ix, flip * iy], up: unit(0, 1) };
}

/** The frame `hand`'s thumb table is read in (`thumbTableFrame`): about its ring, else in `primary`'s own frame. */
export function thumbFrameOf(
  rows: ReadonlyArray<readonly LykillSwitch[]>, primary: LykillSwitch, hand: LykillHand, pitch: PitchMm,
): ThumbTableFrame {
  const { inboard, up } = frameOf(primary, hand, pitch);
  return thumbTableFrame(rows, primary, inboard, up, (sw) => (sw.rotationDeg * Math.PI) / 180);
}

/**
 * Each finger column's home row height: its home key's Y; a column the hand names no home key for reads the nearest
 * column's in the chain that has one; with none, its rows count from its top key.
 */
function columnHomeYOf(h: LykillHandAssignment, switchOf: ReadonlyMap<string, LykillSwitch>): Record<string, number> {
  const homeY: Record<string, number> = {};
  const columns = Object.keys(h.columns) as AnatomicalColumnType[];
  for (const column of columns) {
    const home = h.homeKeys[column];
    const sw = home === undefined ? undefined : switchOf.get(home);
    if (sw) homeY[column] = sw.y;
  }
  const homed = columns.filter((column) => homeY[column] !== undefined);
  for (const column of columns) {
    if (homeY[column] !== undefined || homed.length === 0) continue;
    const gap = (other: AnatomicalColumnType) => Math.abs((chainOrder(other) ?? 0) - (chainOrder(column) ?? 0));
    homeY[column] = homeY[homed.reduce((best, other) => (gap(other) < gap(best) ? other : best))];
  }
  return homeY;
}

/**
 * The rows of a column with no home key of its own, from the home row `homeY` it reads: the key at the home row
 * (within half a pitch of it, the nearest) is row 0, the keys above it +1, +2 in order, the keys below -1, -2. With no
 * key there, row 0 is empty: the first key above it takes its own distance from it in rows (a pitch each, at least
 * one), and each key past it one row more, the keys below the same way down. A column an add makes keeps its home cell
 * at the hand's homing row, and a key an add puts in it at its parent's row two rows up is row +2.
 */
function homelessRows(
  keys: ReadonlyArray<{ keyId: string; y: number }>, homeY: number | undefined, pitch: PitchMm,
): Map<string, number> {
  const datum = homeY ?? Math.max(...keys.map((k) => k.y));
  const ordered = [...keys].sort((a, b) => a.y - b.y).map((k) => ({ ...k, d: k.y - datum }));
  const nearest = ordered.reduce((best, k) => (Math.abs(k.d) < Math.abs(best.d) ? k : best));
  const at = Math.abs(nearest.d) <= pitch.y / 2 ? ordered.indexOf(nearest) : -1;
  if (at >= 0) return new Map(ordered.map((k, i) => [k.keyId, i - at]));
  const below = ordered.filter((k) => k.d < 0).length;
  const firstUp = below < ordered.length ? Math.max(1, Math.round(ordered[below].d / pitch.y)) : 1;
  const firstDown = below > 0 ? Math.min(-1, Math.round(ordered[below - 1].d / pitch.y)) : -1;
  return new Map(ordered.map((k, i) => [k.keyId, i < below ? firstDown - (below - 1 - i) : firstUp + i - below]));
}

/** The finger cells of one hand (the head of `keyboardStore.offPcbSwitches.cells.ts`). */
export function fingerCells(
  hand: LykillHand, h: LykillHandAssignment, switchOf: ReadonlyMap<string, LykillSwitch>, pitch: PitchMm,
  cells: Map<string, GridCell>,
): void {
  const homeY = columnHomeYOf(h, switchOf);
  for (const [column, ids] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
    const keys = ids.flatMap((id) => {
      const sw = switchOf.get(id);
      return sw ? [{ keyId: id, column, y: sw.y }] : [];
    });
    if (keys.length === 0) continue;
    const home = h.homeKeys[column];
    // A column holding its home key counts as the pose counts (+1 per key nearer the palm); a name counts + up.
    const rows = home !== undefined && keys.some((k) => k.keyId === home)
      ? new Map([...fingerRowsFromHome(keys, homeY, new Set())].map(([id, row]) => [id, -row || 0]))
      : homelessRows(keys, homeY[column], pitch);
    for (const { keyId } of keys) {
      cells.set(keyId, { kind: 'finger', side: switchOf.get(keyId)!.side, hand, column, row: rows.get(keyId)! });
    }
  }
}

/** The thumb cells of one hand (the head of `keyboardStore.offPcbSwitches.cells.ts`); none without a primary thumb. */
export function thumbCells(
  hand: LykillHand, h: LykillHandAssignment, switchOf: ReadonlyMap<string, LykillSwitch>, pitch: PitchMm,
  cells: Map<string, GridCell>,
): void {
  const primary = h.primaryThumb === undefined ? undefined : switchOf.get(h.primaryThumb);
  if (!primary) return;
  const rows = h.thumbRows.map((row) => row.flatMap((id) => switchOf.get(id) ?? [])).filter((row) => row.length > 0);
  const table = thumbFrameOf(rows, primary, hand, pitch);
  const height = (row: readonly LykillSwitch[]) => row.reduce((sum, sw) => sum + table.across(sw), 0) / row.length;
  const fromUser = [...rows].sort((a, b) => height(a) - height(b));
  const primaryRank = fromUser.findIndex((row) => row.includes(primary));
  // A primary in no row has no row to count the others from: the hand's thumbs are named nowhere, as with no primary.
  if (primaryRank < 0) return;
  const set = (sw: LykillSwitch, rank: number, key: number) =>
    cells.set(sw.id, { kind: 'thumb', side: sw.side, hand, row: rank - primaryRank, key });
  // The primary's row, by order along the inboard from the primary's place.
  const primaryRow = fromUser[primaryRank].map((sw) => ({ sw, u: table.along(sw) })).sort((a, b) => a.u - b.u);
  const at = primaryRow.findIndex((k) => k.sw === primary);
  primaryRow.forEach(({ sw }, i) => set(sw, primaryRank, i - at));
  const slots = primaryRow.map(({ u }, i) => ({ u, key: i - at }));
  fromUser.forEach((row, rank) => {
    if (rank === primaryRank) return;
    const placed = row.map((sw) => ({ sw, u: table.along(sw) })).sort((a, b) => a.u - b.u);
    for (const [sw, key] of linedUpKeys(placed, slots, pitch.x / 2, table.ring !== undefined)) set(sw, rank, key);
  });
}

/**
 * The positions of a thumb row's keys other than the primary's (`placed`, in order along the row, `u` from the
 * primary's place, `thumbFrameOf`) on the primary row's (`slots`), never by their order alone (the head of
 * `keyboardStore.offPcbSwitches.cells.ts`): a key standing on a slot's line across the rows (within `SLOT_TOLERANCE_MM`
 * of it along the row; on a ring, the arc at the primary's radius) LINES UP with it and takes its
 * position, as a key an add puts above or below one does. On a ring (`ring`) the slots' lines are its radial lines, and
 * a key lines up with the nearest within half the ring's step there (half the arc to the slot's nearer neighbour): a
 * key on another ring steps round its own ring by its own angle, which seldom lands on a slot's line, and its name
 * says which of the primary ring's keys it stands beside. A key that lines up with none counts by order from the
 * nearest key before it that does (from the first that does, for the keys outboard of it); in a row where none does,
 * from the primary's place, the key there (within `half` a pitch of it) `0`, `+1` the first key inboard of it and `-1`
 * the first outboard. Each key stands past the one before it, so no two share a cell.
 */
function linedUpKeys(
  placed: ReadonlyArray<{ sw: LykillSwitch; u: number }>, slots: ReadonlyArray<{ u: number; key: number }>, half: number,
  ring: boolean,
): Array<[LykillSwitch, number]> {
  // On a ring, each slot's reach: half the arc to its nearer neighbour (the slots are in order along the row).
  const reach = slots.map((s, i) => (!ring || slots.length < 2 ? SLOT_TOLERANCE_MM
    : Math.max(SLOT_TOLERANCE_MM, Math.min(...[slots[i - 1], slots[i + 1]].flatMap((n) => (n ? [Math.abs(n.u - s.u)] : []))) / 2)));
  const linedUp = placed.map(({ u }) => {
    const nearest = slots.reduce<number>((best, s, i) => (best < 0 || Math.abs(s.u - u) < Math.abs(slots[best].u - u) ? i : best), -1);
    return nearest >= 0 && Math.abs(slots[nearest].u - u) <= reach[nearest] ? slots[nearest].key : undefined;
  });
  const first = linedUp.findIndex((key) => key !== undefined);
  const nearest = placed.reduce((best, k) => (Math.abs(k.u) < Math.abs(best.u) ? k : best));
  const atPlace = Math.abs(nearest.u) <= half ? placed.indexOf(nearest) : -1;
  const outboard = placed.filter((k) => k.u < 0).length;
  const fromPlace = (i: number) => (atPlace >= 0 ? i - atPlace : i < outboard ? i - outboard : i - outboard + 1);
  let last = Number.NEGATIVE_INFINITY;
  let before = -1;
  return placed.map(({ sw }, i) => {
    if (linedUp[i] !== undefined) before = i;
    const own = first < 0 ? fromPlace(i) : before >= 0 ? linedUp[before]! + i - before : linedUp[first]! - (first - i);
    last = Math.max(own, last + 1);
    return [sw, last];
  });
}
