/**
 * Finger-column identity on a loaded board: the fixed anatomical chain order,
 * each switch's resolved anatomical column, the user-added (off-PCB)
 * switch marker the column-home resolver honours, the file's finger switches
 * the user deleted (posed, never built), and the pointer home position.
 *
 * The placement module and the off-PCB add actions
 * (`keyboardStore.offPcbSwitches.ts`) resolve column identity from this ONE
 * source: the add action decides which column a new key belongs to with
 * exactly the resolver the well later groups it by, so the two can never
 * disagree about which column a key is in.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { assignedPointerHomeKey, type AssignedHandIdentity } from '../boardWellPose/boardWellPose.assignment';
import { resolveBoardAssignment } from '@/data/boardLoader.assignment';
import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import {
  extendedColumnN, extendedColumnOf, extendedFingerOf, type AnatomicalColumnType,
} from '@/types/keyboardTypes.anatomicalColumn';
import type { LykillSide } from '@/types/lykillBoard.side';

/**
 * Fixed anatomical order, independent of the matrix's column: 0 = `po` (the
 * datum), negative = pinky side (more negative = further out:
 * `mi` -1, `ri` -2, `pi` -3, the extended pinky column N beyond it at `-3-N`: `xpi` -4, `xpi1` -5), positive =
 * pointer side (the extended pointer column N at `+N`: `xpo` 1, `xpo1` 2). `undefined` = not part of the
 * finger chain (thumb or genuinely unassigned). Purely a function of
 * `AnatomicalColumnType`, never of a board's matrix col numbering.
 */
export function chainOrder(anatomicalCol: AnatomicalColumnType | undefined): number | undefined {
  if (!anatomicalCol) return undefined;
  if (anatomicalCol === 'po') return 0;
  if (anatomicalCol === 'mi') return -1;
  if (anatomicalCol === 'ri') return -2;
  if (anatomicalCol === 'pi') return -3;
  const n = extendedColumnN(anatomicalCol);
  const finger = extendedFingerOf(anatomicalCol);
  if (finger === 'pinky') return -3 - n;
  if (finger === 'pointer') return n;
  return undefined;
}

/** Inverse of `chainOrder`: the anatomical column at chain position `order`. */
export function anatomicalColumnAtOrder(order: number): AnatomicalColumnType {
  if (order > 0) return extendedColumnOf('pointer', order);
  if (order === 0) return 'po';
  if (order === -1) return 'mi';
  if (order === -2) return 'ri';
  if (order === -3) return 'pi';
  return extendedColumnOf('pinky', -3 - order);
}

/** The native key pitch, mm: the column pitch of a hand with one home key to read none from. */
const NATIVE_COLUMN_PITCH_MM = 19.05;

/**
 * The file's finger switches on `bodySide` the user deleted (`deletedSwitchesOf`): the ones the assignment lists
 * in a finger column, which a stored pose places with the rest and does not build. `board` is the shown board, so the
 * assignment it lists is the one shown (`withShownAssignment`). The well reads every deleted key of a hand through the
 * hand split (`splitBodyByAssignedHand`).
 */
export function deletedFingerSwitches(board: LykillBoard, bodySide: LykillSide): LykillSwitch[] {
  const deleted = deletedSwitchesOf(board);
  const assignment = deleted.length > 0 ? resolveBoardAssignment(board) : undefined;
  if (!assignment) return [];
  const fingerIds = new Set(Object.values(assignment.hands).flatMap((h) => Object.values(h.columns).flat()));
  return deleted.filter((s) => (s.side === bodySide || s.side === 'center') && fingerIds.has(s.id));
}

/**
 * The pointer home position every column's anchor and the thumb's home measure from, in the hand's flat frame
 * (z 0): the pointer home key's own seat. `handSwitches` holds every finger switch the file gives the hand, the
 * deleted ones too (`splitBodyByAssignedHand`), so the key is found whether it is on the board or not, and whichever
 * finger the user's override gives it to.
 *
 * A hand whose assignment names no pointer home key (a draft shown welled before its pointer home key is marked)
 * has no seat to read; its pointer slot is then DERIVED, never zeroed: x is one column pitch from its
 * nearest neighbours' home keys (the middle's outward, `xpo`'s inward; midway when both are
 * present), the pitch per chain step and its sign read off the home keys of neighbouring columns (the native
 * pitch, toward the hand's inner side, when there is one home key alone); y is the home row, the same
 * neighbours' home keys. Undefined only when the hand has no finger home key at all.
 */
export function pointerHomePosition(
  identity: AssignedHandIdentity, handSwitches: readonly LykillSwitch[],
): [number, number, number] | undefined {
  const own = assignedPointerHomeKey(identity, handSwitches);
  if (own) return [own.x, own.y, 0];
  const switchOf = new Map(handSwitches.map((s) => [s.id, s]));
  const homes = [...identity.homeKeyOf].flatMap(([column, id]) => {
    const order = chainOrder(column as AnatomicalColumnType);
    const sw = switchOf.get(id)!;
    return order === undefined ? [] : [{ order, x: sw.x, y: sw.y }];
  });
  if (homes.length === 0) return undefined;
  const steps = homes.flatMap((a) => homes.filter((b) => b.order === a.order + 1).map((b) => b.x - a.x));
  const pitch = steps.length > 0
    ? steps.reduce((sum, d) => sum + d, 0) / steps.length
    : (identity.hand === 'right' ? -1 : 1) * NATIVE_COLUMN_PITCH_MM;
  const nearest = Math.min(...homes.map((h) => Math.abs(h.order)));
  const neighbours = homes.filter((h) => Math.abs(h.order) === nearest);
  const mean = (f: (h: (typeof homes)[number]) => number) => neighbours.reduce((sum, h) => sum + f(h), 0) / neighbours.length;
  return [mean((h) => h.x - h.order * pitch), mean((h) => h.y), 0];
}

/**
 * The marker `withOffPcbSwitches` stamps on every user-added switch
 * when it merges them into the board at the KeyNode evaluation boundary. The
 * board file never carries it (renderer contract: off-PCB switches are
 * store-side additions only). The column-home resolver reads it so an added
 * key can never take a column's home-row role from a key the board declares.
 */
export const USER_ADDED_SWITCH_MARKER = 'offPcb' as const;

/** True when `sw` was merged in as a user-added (off-PCB) switch. */
export function isUserAddedSwitch(sw: LykillSwitch): boolean {
  return (sw as LykillSwitch & { [USER_ADDED_SWITCH_MARKER]?: unknown })[USER_ADDED_SWITCH_MARKER] === true;
}

/**
 * Every non-thumb switch's anatomical column on one body, by switch id: the column it declares (on a loaded board,
 * its assignment's, `applyBoardAssignment`), and none for a key that declares none. No column is guessed from the
 * key's place in the matrix: a key with no declared column has no finger.
 */
export function resolveSwitchAnatomicalColumns(
  switches: readonly LykillSwitch[],
  side: LykillSide,
): Map<string, AnatomicalColumnType | undefined> {
  return new Map(switches
    .filter((s) => (s.side === side || s.side === 'center') && !s.isThumb)
    .map((s): [string, AnatomicalColumnType | undefined] => [s.id, s.anatomicalCol]));
}
