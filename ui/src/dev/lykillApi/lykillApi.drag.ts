/**
 * lykillApi.drag -- a drag of the selection, headless: pressed, moved, released, as the viewport's drag writes it. The
 * press starts the undo step and the drag-in-progress signal (a set holding a part freezes the case until the drop) and
 * takes the fields a drag writes over as they stand; each move writes the TOTAL from the press over those fields
 * through the store's one move writer (`selectionMoveWrites`, a part's seat through its constraint, a key's override,
 * the mirror rule under Both), held against the bodies as they stood at the press (`captureStepHold`), so a drag here
 * and a drag in the viewport make the same write and stop at the same place; the release ends the signal and the
 * step. Any selection: a key, a row, a column, a cluster, parts, or a mix.
 *
 *   drag start                  the press on the selection
 *   drag <dx> <dy> <dz> [rx ry rz]   the selection moved from the press by that total, mm, in the nudge card's frame
 *                               (`frame`), turned by rx, ry, rz degrees about the same axes
 *   drag end                    the release: one undo step
 *   drag                        the read: whether a drag is held and its members
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { useKeyboardStore, type KeyboardState } from '@/stores/keyboardStore';
import { selectionMoveMembersOf, selectionMoveWrites } from '@/stores/keyboardStore/selectionActions/selectionActions.move';
import { captureStepHold, type StepHold } from '@/stores/keyboardStore/selectionActions/selectionActions.hold';
import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';
import type { CommandOutcome } from './lykillApi.types';

/** A drag held between its press and its release: the fields it writes over as they stood, its members, the bodies it
 * is held against as they stood, the signal's end. */
interface HeldDrag {
  start: Pick<KeyboardState, 'keyOverrides' | 'thumbSwitchDeltas' | 'partSeatsByBoard'>;
  members: SelectionMember[];
  hold: StepHold | null;
  endSignal: () => void;
}

let held: HeldDrag | null = null;

const readOf = (): CommandOutcome => ({ held: held !== null, members: held?.members ?? null });

export const DRAG_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  drag: async (args) => {
    if (args.length === 0) return readOf();
    if (args.length === 1 && args[0] === 'start') {
      if (held) return { error: 'drag start: a drag is already held (drag end first)' };
      const state = useKeyboardStore.getState();
      const members = selectionMoveMembersOf(state);
      if (members.length === 0) return { error: 'drag start: nothing is selected' };
      const { beginViewportDrag } = await import('@/components/viewport/SelectionGizmo/SelectionGizmo.dragSignal');
      state.startTransaction();
      held = {
        start: { keyOverrides: { ...state.keyOverrides }, thumbSwitchDeltas: state.thumbSwitchDeltas, partSeatsByBoard: state.partSeatsByBoard },
        members,
        hold: captureStepHold(state, members),
        endSignal: beginViewportDrag(members.some((m) => m.kind === 'part') ? 'parts' : 'keys'),
      };
      return readOf();
    }
    if (args.length === 1 && args[0] === 'end') {
      if (!held) return { error: 'drag end: no drag is held' };
      held.endSignal();
      held = null;
      useKeyboardStore.getState().commitTransaction();
      return readOf();
    }
    const n = args.map(Number);
    if ((n.length !== 3 && n.length !== 6) || n.some((v) => !Number.isFinite(v))) {
      return { error: 'drag takes start, end, nothing, or a total move: <dx> <dy> <dz> [rx ry rz]' };
    }
    if (!held) return { error: 'drag: no drag is held (drag start first)' };
    const [dx, dy, dz, rx = 0, ry = 0, rz = 0] = n;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...[rx, ry, rz].map(THREE.MathUtils.degToRad) as [number, number, number], 'XYZ'));
    const state = useKeyboardStore.getState();
    const { shownSelectionKeyFrames } = await import('@/components/viewport/SelectionGizmo');
    const writes = selectionMoveWrites(
      { ...state, ...held.start }, held.members, { shift: [dx, dy, dz], turn: [q.x, q.y, q.z, q.w] },
      { frame: state.nudgeFrame, frames: shownSelectionKeyFrames }, undefined, held.hold,
    );
    if (writes) state.updateParams(writes);
    return readOf();
  },
};
