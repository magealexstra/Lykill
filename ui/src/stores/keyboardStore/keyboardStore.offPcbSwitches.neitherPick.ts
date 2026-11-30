/**
 * A `neither` KEY FROM THE PICKER: the part picker's Add with a switch card tapped puts a new key in a hand's `neither`
 * group, on each hand the header's half selector names (Both: each hand of the assignment; on a one-body board the
 * selector's hand). It lands ABOVE THE OUTERMOST COLUMN: over the hand's `xpi` column's top key, else its `pi` column's,
 * at the height where its footprint stands just clear of the hand's table (`tableBoxOf`), a 1u key unturned. Where a
 * key's footprint already stands there (a key the picker added before), it steps one key further outboard until clear.
 * It is named the next `neither` name of its hand (`nextNeitherName`) and takes the part and socket tapped.
 *
 * `pickedNeitherPlan` is the plan, or why there is none (no board, no assignment, a hand with no `xpi` or `pi` key),
 * which the picker shows on its Add; `addPickedNeitherKeys` commits it in one undo step and selects the new key.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillHand, LykillSwitch } from '@/types/lykillBoard';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';
import { applyAdd } from '@/components/studio/edit/EditAssign.work';
import { assignmentAfterAdds, neitherPlacesAfterAdds } from '@/stores/assignStore.adds';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyboardState } from './types';
import {
  addPitchOf, getEffectiveSwitches, getOffPcbSwitches, getRemovedNativeSwitchIds, offPcbSwitchesAtFilePitch, resolveLoadedBoard,
} from './keyboardStore.offPcbSwitches';
import { boardGridOf } from './keyboardStore.offPcbSwitches.cells';
import { neitherNames, nextNeitherName } from './keyboardStore.offPcbSwitches.keyName';
import { footprintBoxOf, tableBoxOf, type PlanBox } from './keyboardStore.offPcbSwitches.neither';
import { shownAssignmentOf } from './keyboardStore.assignmentEdits';

/** The part and socket the new key takes. */
export interface PickedKeyPart {
  part: LykillKeyPart;
  socket: LykillKeySocket;
}

/** The new keys of a picker add, each with its hand, or why there are none. */
type PickedNeitherPlan = { ok: true; keys: Array<{ sw: LykillSwitch; hand: LykillHand }> } | { ok: false; reason: string };

/** Do two plan boxes overlap (touching is clear)? */
const overlaps = (a: PlanBox, b: PlanBox): boolean => a.minX < b.maxX - 1e-6 && b.minX < a.maxX - 1e-6
  && a.minY < b.maxY - 1e-6 && b.minY < a.maxY - 1e-6;

/** The new keys the picker's Add makes with `picked` on the loaded board now (see the file's head), or why it makes none. */
export function pickedNeitherPlan(state: KeyboardState, picked: PickedKeyPart): PickedNeitherPlan {
  const board = resolveLoadedBoard();
  if (!board) return { ok: false, reason: 'no board is loaded' };
  const assignment = shownAssignmentOf(state.assignmentEditsByBoard, board);
  if (!assignment) return { ok: false, reason: 'the board has no assignment: assign it in Assign first, so the key has a hand' };
  const all = getEffectiveSwitches(state, board);
  const grid = boardGridOf(board, getOffPcbSwitches(state, board.id), assignment, getRemovedNativeSwitchIds(state, board.id));
  const pitch = addPitchOf(state);
  const chosen: LykillHand[] = state.activeBorderSide === 'both' ? ['left', 'right'] : [state.activeBorderSide === 'right' ? 'right' : 'left'];
  const hands = chosen.filter((hand) => assignment.hands[hand] !== undefined);
  if (hands.length === 0) return { ok: false, reason: 'the half chosen in the header has no hand in the assignment' };
  const made: Array<{ sw: LykillSwitch; hand: LykillHand }> = [];
  for (const hand of hands) {
    const h = assignment.hands[hand]!;
    const column = (h.columns.xpi ?? []).some((id) => all.some((sw) => sw.id === id)) ? 'xpi' : 'pi';
    const keys = all.filter((sw) => (h.columns[column] ?? []).includes(sw.id));
    const top = keys.reduce<LykillSwitch | undefined>((best, sw) => {
      const row = (id: string) => { const c = grid.cellOf(id); return c?.kind === 'finger' ? c.row : -Infinity; };
      return best === undefined || row(sw.id) > row(best.id) ? sw : best;
    }, undefined);
    const box = tableBoxOf(assignment, hand, all, pitch);
    if (!top || !box) return { ok: false, reason: `the ${hand} hand has no xpi or pi key to stand the new key above` };
    const outboard = hand === 'right' ? 1 : -1;
    const standing = [...all, ...made.map((m) => m.sw)];
    const ids = standing.map((sw) => sw.id);
    const read = neitherNames(hand, h.neither.filter((id) => ids.includes(id)), ids);
    const base: LykillSwitch = {
      id: nextNeitherName(hand, [...ids, ...read.values()]), side: top.side, x: top.x, y: box.maxY + pitch.y / 2, z: 0,
      rotationDeg: 0, col: top.col, row: top.row, thumbGroupId: null, thumbGroupModular: false, unitWidth: 1,
      part: picked.part, socket: picked.socket,
    };
    let sw = base;
    for (let step = 1; standing.some((o) => overlaps(footprintBoxOf(o, pitch), footprintBoxOf(sw, pitch))); step++) {
      sw = { ...base, x: base.x + outboard * step * pitch.x };
    }
    made.push({ sw, hand });
  }
  return { ok: true, keys: made };
}

/** Commits the picker's Add of a `neither` key (`pickedNeitherPlan`) in one undo step, the new key on the first hand
 * selected; the new keys' ids, or why none was added. */
export function addPickedNeitherKeys(picked: PickedKeyPart): { added: string[] } | { error: string } {
  const state = useKeyboardStore.getState();
  const board = resolveLoadedBoard();
  const plan = pickedNeitherPlan(state, picked);
  if (!plan.ok || !board) return { error: plan.ok ? 'no board is loaded' : plan.reason };
  const switches = offPcbSwitchesAtFilePitch(state, board, plan.keys.map((k) => k.sw));
  const handOf = new Map(plan.keys.map((k) => [k.sw.id, k.hand]));
  const assigned = assignmentAfterAdds(state, board, switches.map((added) => ({
    added, assign: (work) => applyAdd(work, handOf.get(added.id)!, added.id, { kind: 'neither' }, new Map()),
  })));
  const first = switches[0].id;
  const writes: Partial<KeyboardState> = {
    offPcbSwitchesByBoard: { ...state.offPcbSwitchesByBoard, [board.id]: [...getOffPcbSwitches(state, board.id), ...switches] },
    ...(assigned ?? {}),
  };
  state.startTransaction();
  useKeyboardStore.setState({
    ...writes,
    // Each new key takes its place on its hand's anchor in the same undo step.
    ...neitherPlacesAfterAdds(state, board, writes),
    selectedKeyId: first, selectedMembers: [first],
  });
  useKeyboardStore.getState().commitTransaction();
  return { added: switches.map((sw) => sw.id) };
}
