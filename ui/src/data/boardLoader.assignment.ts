/**
 * The board's saved finger assignment, as the loader reads it: whether a board carries one, the
 * assignment carried onto the in-memory per-switch fields the rest of the app reads. The assignment is the ONE
 * source of a key's finger, thumb role and primary thumb; a board file never carries them.
 *
 * Validation lives with the rest of the load-time checks (`boardLoader.validation.ts`,
 * `validateBoardAssignment`). The pose reads the assignment through `boardWellPose.assignment.ts`. The session's edit
 * of a board's assignment goes over the file's through `applyBoardAssignment` too
 * (`keyboardStore.assignmentEdits.ts`); the loaded board is never written.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAssignment, LykillBoard, LykillHand, LykillSwitch } from '@/types/lykillBoard';
import type { AnatomicalColumnType } from '@/types/keyboardTypes.anatomicalColumn';

/** The board's saved assignment, whole or part of one; undefined with none. */
export function resolveBoardAssignment(
  board: Pick<LykillBoard, 'assignment'> | null | undefined,
): LykillAssignment | undefined {
  return board?.assignment;
}

/** Does the board's file carry an assignment, however much of the board it names? Completeness is asked where it is
 * consumed (`boardLoader.assignmentNeeds.ts`), never here. */
export const carriesAssignment = (board: Pick<LykillBoard, 'assignment'> | null | undefined): boolean =>
  resolveBoardAssignment(board) !== undefined;

/**
 * `board` with every key of kind `encoder` that the assignment lists nowhere put in `neither`: an encoder key belongs to
 * neither the finger matrix nor the thumb cluster by its kind and takes no finger identity, so it is never "in no
 * group". It joins the `neither` list of its own side's hand, else (a one-body board's keys carry the body's side) of the
 * hand the assignment holds; never a hand the assignment lacks. A board with no assignment, or with no such key, comes
 * back as it is.
 */
export function seedEncoderKeys(board: LykillBoard): LykillBoard {
  const assignment = resolveBoardAssignment(board);
  if (!assignment) return board;
  const listed = new Set<string>();
  for (const hand of ['left', 'right'] as const) {
    const h = assignment.hands[hand];
    if (!h) continue;
    Object.values(h.columns).forEach((keys) => keys?.forEach((id) => listed.add(id)));
    [...h.thumbs, ...h.neither].forEach((id) => listed.add(id));
  }
  const added: Partial<Record<LykillHand, string[]>> = {};
  for (const sw of board.switches) {
    if (sw.kind !== 'encoder' || listed.has(sw.id)) continue;
    const own = sw.side === 'left' || sw.side === 'right' ? sw.side : undefined;
    const hand = own && assignment.hands[own] ? own : assignment.hands.left ? 'left' : assignment.hands.right ? 'right' : undefined;
    if (hand) (added[hand] ??= []).push(sw.id);
  }
  if (Object.keys(added).length === 0) return board;
  const hands = { ...assignment.hands };
  for (const [hand, ids] of Object.entries(added) as Array<[LykillHand, string[]]>) {
    const h = hands[hand];
    if (h) hands[hand] = { ...h, neither: [...h.neither, ...ids] };
  }
  return { ...board, assignment: { ...assignment, hands } };
}

/**
 * The assignment carried onto the in-memory per-switch fields the rest of the app reads (set here, never in a
 * file): each switch's `isThumb` and `anatomicalCol` and `hardware.primaryThumb` per hand come from the
 * assignment, so every reader of those fields agrees with the pose. A key the assignment does not name, and a
 * "neither" key, has neither; a hand with no primary thumb listed gets none. A board with no assignment is returned
 * as it is (the same object), carrying none of the three. Pure: a new board when anything changes.
 */
export function applyBoardAssignment(board: LykillBoard): LykillBoard {
  const assignment = resolveBoardAssignment(board);
  if (!assignment) return board;
  const columnOf = new Map<string, AnatomicalColumnType>();
  const thumbs = new Set<string>();
  const primaryThumb: Partial<Record<LykillHand, string>> = {};
  for (const hand of ['left', 'right'] as const) {
    const h = assignment.hands[hand];
    if (!h) continue;
    for (const [column, keys] of Object.entries(h.columns) as Array<[AnatomicalColumnType, string[]]>) {
      for (const keyId of keys) columnOf.set(keyId, column);
    }
    h.thumbs.forEach((keyId) => thumbs.add(keyId));
    if (h.primaryThumb) primaryThumb[hand] = h.primaryThumb;
  }
  const switches = board.switches.map((sw): LykillSwitch => {
    const next: LykillSwitch = { ...sw };
    delete next.anatomicalCol;
    delete next.isThumb;
    const column = columnOf.get(sw.id);
    if (thumbs.has(sw.id)) next.isThumb = true;
    if (column) next.anatomicalCol = column;
    return next;
  });
  return { ...board, switches, hardware: { ...board.hardware, primaryThumb } };
}
