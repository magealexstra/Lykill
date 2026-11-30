/**
 * What a consumer needs of a board's finger assignment, asked where it is consumed. The loader keeps only the
 * assignment's integrity (`boardLoader.validation.ts`): an assignment the user has half made is the user's work in
 * progress and the file describes it. Completeness is the question of each consumer, and each asks it here so they
 * agree with each other and with Assign's check list:
 *   - the welled engine poses every hand it is asked to, whatever the assignment lacks; what it lacks is named
 *     (`wellGapsOf`: a pointer column and a home key in every finger column of each hand, the slots the pose derives
 *     when the assignment names none; the primary thumb key of a hand with thumbs, without which its cluster is not
 *     placed and its thumbs have no names; a column made in the app, every key of it added there, has the home cell
 *     the add gave it and lacks nothing; `handUnassignedGapsOf`: a key in no group, which the pose leaves at its flat seat). A key in
 *     `neither` is in a group and never named;
 *   - the thumb swap needs the hand's primary thumb key (`swapGapsOf`);
 *   - the flat hand pose needs each hand's pointer home key, and the primary thumb key for its thumb (`flatPoseGapsOf`,
 *     asked only while the Hand Pose is on: off, a flat board is not posed and needs nothing);
 *   - Assign's list shows every gap, and every key in no group (`allGapsOf`).
 * A gap carries the plain line a refusal shows, naming what is missing and where to set it.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAssignment, LykillBoard, LykillHand, LykillHandAssignment, LykillSwitch } from '@/types/lykillBoard';
import { isUserAddedSwitch } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import type { AssignmentCheckId } from './boardLoader.validation.assignment';

const HANDS: readonly LykillHand[] = ['left', 'right'];

/** Where a missing piece is set. */
const WHERE = 'with Homing';

/** One thing a consumer needs that the assignment does not yet have. */
export interface AssignmentGap {
  /** The Assign check line it belongs to. */
  check: AssignmentCheckId;
  /** The hand it is on; null for a gap that belongs to the board. */
  hand: LykillHand | null;
  /** The plain line for a refusal or a check detail: what is missing and where to set it. */
  line: string;
  /** The keys the gap is about (the column's keys, the thumbs), which the bar lights; empty when it names none. */
  keyIds: string[];
  /** `primaryThumb`: the welled engine's gap of a hand with thumbs and no primary thumb key (`wellGapsOf`). */
  missing?: 'primaryThumb';
}

const handName = (hand: LykillHand): string => (hand === 'right' ? 'Right hand' : 'Left hand');
const columnName = (column: string): string => column.replace(/_/g, ' ');

function pointerGapsOf(hand: LykillHand, h: LykillHandAssignment): AssignmentGap[] {
  if (Object.keys(h.columns).length === 0 || 'po' in h.columns) return [];
  return [{ check: 'pointer-and-primary', hand, line: `${handName(hand)}: it has finger columns but no pointer column; set one ${WHERE}`, keyIds: [] }];
}

/** Is a column one made in the app: every key of it added in the app (`added`)? An add gives a column it makes its home
 * cell, row 0 at the hand's homing row (the grid's read, `keyboardStore.offPcbSwitches.cells.ts`), whether or not a key
 * stands in it. */
const madeInApp = (keys: readonly string[] | undefined, added: ReadonlySet<string>): boolean =>
  (keys ?? []).length > 0 && (keys ?? []).every((id) => added.has(id));

/** The finger columns of `hand` with no home key (`only`: that column alone). A column made in the app (`added`: the
 * ids of the keys added in the app) has its home cell, and no gap. */
function homeKeyGapsOf(hand: LykillHand, h: LykillHandAssignment, added: ReadonlySet<string>, only?: string): AssignmentGap[] {
  return Object.entries(h.columns).flatMap(([column, keys]) => (
    (only !== undefined && column !== only) || h.homeKeys[column as keyof typeof h.homeKeys] !== undefined
      || madeInApp(keys, added) ? [] : [{
      check: 'home-keys' as const, hand, line: `${handName(hand)}: its ${columnName(column)} column has no home key; set one ${WHERE}`, keyIds: keys ?? [],
    }]));
}

/** What the thumb swap needs of `hand`'s assignment and lacks: the primary thumb key. */
export function swapGapsOf(hand: LykillHand, h: LykillHandAssignment): AssignmentGap[] {
  if (h.primaryThumb !== undefined) return [];
  return [{ check: 'pointer-and-primary', hand, line: `${handName(hand)}: it has no primary thumb key; set one ${WHERE}`, keyIds: h.thumbs }];
}

/** A hand with thumbs and no primary thumb key: its thumbs have no cells, so no names and no plus, and the pose takes no
 * other key as the primary, so its cluster stands on the half's origin, not the thumb tip. */
function primaryThumbGapsOf(hand: LykillHand, h: LykillHandAssignment): AssignmentGap[] {
  if (h.thumbs.length === 0 || h.primaryThumb !== undefined) return [];
  return [{
    check: 'pointer-and-primary', hand, keyIds: h.thumbs, missing: 'primaryThumb',
    line: `${handName(hand)}: it has no primary thumb key, so its thumb keys have no names and offer no plus; name a primary thumb in Assign, ${WHERE}`,
  }];
}

/** What the welled engine names of the assignment, per hand it carries: a missing pointer column (the pose derives the
 * pointer slot from its neighbours' home keys), a finger column with no home key (the pose takes the column's home
 * at the hand's homing row), but for a column made in the app, every key of it among `switches` added in the app
 * (`isUserAddedSwitch`), whose home cell the add gave it, and a hand with thumbs and no primary thumb (its cluster
 * stands on the half's origin). None of it keeps a hand from being welled. Empty for no assignment. */
export function wellGapsOf(assignment: LykillAssignment | undefined, switches: readonly LykillSwitch[]): AssignmentGap[] {
  const added = new Set(switches.filter(isUserAddedSwitch).map((sw) => sw.id));
  return HANDS.flatMap((hand) => {
    const h = assignment?.hands[hand];
    return h ? [...pointerGapsOf(hand, h), ...homeKeyGapsOf(hand, h, added), ...primaryThumbGapsOf(hand, h)] : [];
  });
}

/** What the flat hand pose needs of the assignment and lacks, per hand it carries: the pointer home key (a pointer
 * column and its home key), the datum its columns and its thumb measure from, and, for a hand with thumbs, the primary
 * thumb key its cluster is placed by. Each line is the well's or the swap's own, word for word. Empty for no
 * assignment: a flat board needs none, and one with none is not posed by the hand. The caller asks it only while the
 * Hand Pose is on (`flatHandPose`). */
export function flatPoseGapsOf(assignment: LykillAssignment | undefined): AssignmentGap[] {
  return HANDS.flatMap((hand) => {
    const h = assignment?.hands[hand];
    if (!h) return [];
    return [...pointerGapsOf(hand, h), ...homeKeyGapsOf(hand, h, new Set(), 'po'), ...(h.thumbs.length > 0 ? swapGapsOf(hand, h) : [])];
  });
}

/** The keys of `switches` listed in no group of `assignment`: no finger column, no thumb, not `neither`. */
function keysInNoGroup(assignment: LykillAssignment | undefined, switches: readonly LykillSwitch[]): LykillSwitch[] {
  const listed = new Set<string>();
  for (const hand of HANDS) {
    const h = assignment?.hands[hand];
    if (!h) continue;
    Object.values(h.columns).forEach((keys) => keys?.forEach((id) => listed.add(id)));
    [...h.thumbs, ...h.neither].forEach((id) => listed.add(id));
  }
  return switches.filter((sw) => !listed.has(sw.id));
}

/** The line naming `ids`, keys in no group, with `prefix` before it. */
function noGroupLine(prefix: string, ids: readonly string[]): string {
  const one = ids.length === 1;
  return `${prefix}${ids.length} ${one ? 'key is' : 'keys are'} in no group (${ids.join(', ')}); assign ${one ? 'it' : 'them'} ${WHERE}`;
}

/** Every key of the board listed in no group of the assignment (the board's own count, a user's add included). */
function unassignedGapsOf(board: Pick<LykillBoard, 'assignment' | 'switches'>): AssignmentGap[] {
  const unlisted = keysInNoGroup(board.assignment, board.switches).map((sw) => sw.id);
  return unlisted.length === 0 ? [] : [{ check: 'assigned-once', hand: null, keyIds: unlisted, line: noGroupLine('', unlisted) }];
}

/** The keys of `switches` listed in no group of `assignment`, one gap per hand their body is (a one-body board's
 * `center` keys in a gap that belongs to the board): what the welled engine names of a key it does not pose. */
export function handUnassignedGapsOf(
  assignment: LykillAssignment | undefined, switches: readonly LykillSwitch[],
): AssignmentGap[] {
  const unlisted = keysInNoGroup(assignment, switches);
  return [...HANDS, null].flatMap((hand) => {
    const ids = unlisted.filter((sw) => (sw.side === 'center' ? null : sw.side) === hand).map((sw) => sw.id);
    return ids.length === 0 ? [] : [{
      check: 'assigned-once' as const, hand, keyIds: ids, line: noGroupLine(hand ? `${handName(hand)}: ` : '', ids),
    }];
  });
}

/** Everything Assign's list shows as not yet done: the gaps the welled engine names (the primary thumb among them) and
 * the keys in no group. */
export function allGapsOf(board: Pick<LykillBoard, 'assignment' | 'switches'>): AssignmentGap[] {
  return [...unassignedGapsOf(board), ...wellGapsOf(board.assignment, board.switches)];
}
