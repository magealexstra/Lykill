/**
 * The well pose's reading of a board's saved assignment. A key's finger column, thumb membership,
 * thumb order and rows, primary thumb and each column's home key come from the assignment, the board's own
 * identity. No matrix column, no matrix row, no positional guess. A board with no saved assignment is not curved.
 *
 * A user-added (off-PCB) key is not in the board file; its add writes it into the session's assignment, where its
 * cell puts it (`keyboardStore.offPcbSwitches.cells.ts`). A key the assignment lists in no column, no thumb and not
 * `neither` belongs to no hand: the hand split leaves it out, and the caller poses it at its flat seat.
 *
 * A key the user deleted is absent from the board's switches and carried beside them (`deletedSwitchesOf`). The hand
 * split puts every one with its hand's switches (`splitBodyByAssignedHand`): the pose reads it as a full member of its
 * column, its thumb rows or `neither`, at its seat, and builds no key for it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillHand, LykillHandAssignment, LykillSwitch } from '@/types/lykillBoard';
import { deletedSwitchesOf } from '@/types/lykillBoard.deleted';
import { resolveBoardAssignment } from '@/data/boardLoader.assignment';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** What one key is on an assigned hand. */
type AssignedKeyRole =
  | { role: 'finger'; anatomicalCol: AnatomicalColumnType }
  | { role: 'thumb' }
  | { role: 'neither' };

/** One assigned hand, in the lookups the pose needs. */
export interface AssignedHandIdentity {
  hand: LykillHand;
  /** Every assigned key of the hand. */
  roleOf: ReadonlyMap<string, AssignedKeyRole>;
  /**
   * Each finger column's home key, by anatomical column: the key the file names. Its seat in the file is the
   * column's home whether the key stands in the column or another finger's; a reader that needs the key itself in
   * its column checks the key's role (`roleOf`).
   */
  homeKeyOf: ReadonlyMap<string, string>;
  /** The thumbs in their assigned order, T1 first. */
  thumbOrder: readonly string[];
  /** The thumb cluster's rows as marked in Assign (`LykillHandAssignment.thumbRows`). */
  thumbRows: readonly (readonly string[])[];
  primaryThumb: string | undefined;
}

/** One hand's switches within the body being posed (the ones the user deleted among them), with the hand's
 * identity. */
interface AssignedHandSwitches {
  identity: AssignedHandIdentity;
  switches: LykillSwitch[];
}

function resolveAssignedHandIdentity(hand: LykillHand, h: LykillHandAssignment): AssignedHandIdentity {
  const roleOf = new Map<string, AssignedKeyRole>();
  for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
    for (const keyId of keys) roleOf.set(keyId, { role: 'finger', anatomicalCol: column });
  }
  for (const keyId of h.thumbs) roleOf.set(keyId, { role: 'thumb' });
  for (const keyId of h.neither) roleOf.set(keyId, { role: 'neither' });
  return {
    hand,
    roleOf,
    homeKeyOf: new Map(Object.entries(h.homeKeys).filter((e): e is [string, string] => typeof e[1] === 'string')),
    thumbOrder: [...h.thumbs],
    thumbRows: h.thumbRows.map((row) => [...row]),
    primaryThumb: h.primaryThumb && h.thumbs.includes(h.primaryThumb) ? h.primaryThumb : undefined,
  };
}

/** A key's role on an assigned hand, the assignment's. Every key the hand split hands a hand is in one of its groups;
 * a key in no group is a caller's error and is named. */
export function assignedKeyRole(identity: AssignedHandIdentity, sw: LykillSwitch): AssignedKeyRole {
  const assigned = identity.roleOf.get(sw.id);
  if (!assigned) throw new Error(`assignedKeyRole: key "${sw.id}" is in no column, thumb or neither group of the ${identity.hand} hand`);
  return assigned;
}

/** The hand's pointer home key among its switches, whichever finger holds it (absent only when the assignment
 * names none). */
export function assignedPointerHomeKey(
  identity: AssignedHandIdentity, handSwitches: readonly LykillSwitch[],
): LykillSwitch | undefined {
  const id = identity.homeKeyOf.get('po');
  return id === undefined ? undefined : handSwitches.find((s) => s.id === id);
}

/**
 * The hand's thumb cluster as the pose reads it, from `handSwitches` (a split hand's: `splitBodyByAssignedHand`).
 * The order is the assigned order (the keys among `handSwitches`). The
 * rows are the assigned rows (the keys among `handSwitches`); a thumb in no row is seated by the solve.
 *
 * The primary is the key the hand's identity names (the assignment's), whether that key is on the board or
 * deleted: a split hand's switches hold every deleted key's, so a deleted thumb stands in the order and its row at
 * its place in the file, and the cluster is anchored on the primary either way. A delete never hands the primary to another
 * thumb, and no thumb is ever taken as the primary: a hand whose identity names none has none (`primaryKeyId`
 * undefined), its cluster stands on the half's origin, its keys held where they stood by its cluster move
 * (`assignStore.thumbHold.ts`); the collisions bar names the hand (`wellGapsOf`).
 */
export function assignedThumbCluster(
  identity: AssignedHandIdentity, handSwitches: readonly LykillSwitch[],
): { order: string[]; rows: string[][]; primaryKeyId: string | undefined } {
  const present = new Set(handSwitches.map((s) => s.id));
  const order = identity.thumbOrder.filter((id) => present.has(id));
  const rows = identity.thumbRows.map((row) => row.filter((id) => present.has(id))).filter((row) => row.length > 0);
  return { order, rows, primaryKeyId: identity.primaryThumb };
}

/**
 * The body being posed, split by assigned hand: one entry per hand with keys in it, in hand order (left, right),
 * each hand's identity and switches. A split board's body is one hand; a one-body board's carries both. A hand the
 * assignment does not carry has no entry, and a key the assignment lists in no group is in no entry: both are the
 * caller's to keep unassigned. Undefined when the board
 * carries no saved assignment: it is not curved.
 *
 * A DELETED KEY IS A FULL MEMBER of its hand: every switch of the body the user deleted (`deletedSwitchesOf`: the
 * file's and the added ones, at the pitch and seat of the rest) joins its hand's switches after the ones in
 * `bodySwitches` (a switch `bodySwitches` already holds is not read twice). So the hand is read exactly as it is with
 * the key on the board, and a delete moves no other key; the pose builds no key for it, and every reader of the
 * board's own `switches` sees it gone.
 */
export function splitBodyByAssignedHand(
  board: LykillBoard, bodySwitches: readonly LykillSwitch[], bodySide: LykillHand,
): AssignedHandSwitches[] | undefined {
  const assignment = resolveBoardAssignment(board);
  if (!assignment) return undefined;
  const identities = (['left', 'right'] as const)
    .map((hand) => {
      const h = assignment.hands[hand];
      return h ? resolveAssignedHandIdentity(hand, h) : undefined;
    })
    .filter((i): i is AssignedHandIdentity => i !== undefined);
  if (identities.length === 0) return undefined;

  const handOfAssigned = new Map<string, LykillHand>();
  for (const identity of identities) for (const id of identity.roleOf.keys()) handOfAssigned.set(id, identity.hand);
  const given = new Set(bodySwitches.map((s) => s.id));
  const deleted = deletedSwitchesOf(board).filter((s) => !given.has(s.id) && (s.side === bodySide || s.side === 'center'));
  const switchesOfBody = [...bodySwitches, ...deleted];

  const out: AssignedHandSwitches[] = [];
  for (const identity of identities) {
    const switches = switchesOfBody.filter((s) => handOfAssigned.get(s.id) === identity.hand);
    if (switches.length > 0) out.push({ identity, switches });
  }
  return out;
}
