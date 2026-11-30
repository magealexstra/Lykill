/**
 * SelectionGizmo.drag.ts -- what a selection gizmo drag writes, pure of the view: the store fields captured at the
 * start, the keys a row, column or cluster drag moves, and one frame's write. One member (a key or a part) is written
 * by `applySelectionGizmoDrag`; two or more are a group (`SelectionGizmo.group.ts`, `applySelectionGizmoGroupDrag`):
 * its members, keys and parts, move by the same offset and turn about the group's centre, read in the anchor half's
 * frame and carried into each member's own write frame. The drag is the anchor's real move in its half frame, whatever
 * axes the handles show; it is written as the Board step that makes it (`boardStepOfHalfMove`, the one frame
 * definition), through the store's one move writer (`storeMoveWrites`, `groupMoveWrites`), so a drag, a nudge and a
 * hotkey step make the same write, a part's included (its constraint is the writer's).
 *
 * A DRAG'S BASE IS ITS START: every sample is the total move from the press written over the seats as they stood then
 * (`captureSelectionGizmoDragStart`). A part in the faceplate whose seat names no key (none yet, as a part just added;
 * or one read once) stands, for the writer, where its engine last built it, and the engine rebuilds it from each
 * sample's write, so that base would drift by every sample; the start pins such a part at the seat it stands in now
 * (`seatsPinnedAtStanding`), so each sample reads the same base.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { useKeyboardStore, KeyboardState } from '@/stores/keyboardStore';
import { groupMoveWrites, membersOfIds, pivotCentreOf } from '@/stores/keyboardStore/selectionActions';
import { storeMoveWrites } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import { boardStepOfHalfMove, frameQuaternionOf } from '@/stores/keyboardStore/selectionActions/selectionActions.frames';
import type { SelectionMember, SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import { KeyNode } from '@/types/keyboardTypes';
import { partSeatsMoved } from '@/stores/keyboardStore/keyboardStore.partSeat';
import { isWallSeat } from '../mountToWall/mountToWall.seat';
import { askedSeatOf, faceplatePartNow } from '../mountToWall/mountToWall.standing';
import { type SelectionGizmoGroup } from './SelectionGizmo.group';
import type { SelectionGizmoDelta } from './SelectionGizmo.stop';

/** The store fields a drag writes over, captured when it starts. */
export interface SelectionGizmoDragStart {
  keyOverrides: KeyboardState['keyOverrides'];
  thumbSwitchDeltas: KeyboardState['thumbSwitchDeltas'];
  partSeatsByBoard: KeyboardState['partSeatsByBoard'];
  /** The anchor member's frames when the drag began: the drag is written as a Board step in them. */
  anchorFrame: SelectionMemberFrame;
  /** The frames of the group's members when the drag began, by id (a group drag carries each member's move into its
   * own Board). */
  memberFrames: ReadonlyMap<string, SelectionMemberFrame>;
}

/**
 * The seats of `state` with every part in the faceplate among `frames` whose seat names no key (`faceplateStanding`: none
 * yet, a wall seat, or one read once) pinned at the seat it stands in now, under the same scope a move writes it under
 * (`partSeatsMoved`). The map is the drag's base, never stored by itself.
 */
function seatsPinnedAtStanding(state: KeyboardState, frames: readonly SelectionMemberFrame[]): KeyboardState['partSeatsByBoard'] {
  let seats = state.partSeatsByBoard;
  for (const frame of frames) {
    if (frame.kind !== 'part') continue;
    const part = { id: frame.id, side: frame.side };
    const asked = askedSeatOf(state, part, seats);
    if (asked && !isWallSeat(asked) && asked.anchor !== undefined) continue;
    const standing = faceplatePartNow(state, part, seats);
    if (standing) seats = partSeatsMoved(state, seats, part, standing.seat);
  }
  return seats;
}

export function captureSelectionGizmoDragStart(
  state: KeyboardState, anchorFrame: SelectionMemberFrame, memberFrames: readonly SelectionMemberFrame[],
): SelectionGizmoDragStart {
  return {
    anchorFrame,
    memberFrames: new Map(memberFrames.map((f) => [f.id, f])),
    keyOverrides: { ...state.keyOverrides },
    thumbSwitchDeltas: state.thumbSwitchDeltas,
    partSeatsByBoard: seatsPinnedAtStanding(state, [anchorFrame, ...memberFrames]),
  };
}

/** The store as it stood when the drag began, for the fields a drag writes. */
const startStateOf = (state: KeyboardState, start: SelectionGizmoDragStart): KeyboardState => ({
  ...state, keyOverrides: start.keyOverrides, thumbSwitchDeltas: start.thumbSwitchDeltas, partSeatsByBoard: start.partSeatsByBoard,
});

const IDENTITY: [number, number, number, number] = [0, 0, 0, 1];

/**
 * The keys a drag moves for the scope: the shown keys among `scopeIds`, the store's membership for the scope
 * (`selectionTargetIdsOf`: the key, a row or column, the thumb cluster), so what moves is what is lit. The key alone
 * when none of them is shown.
 */
export function resolveSelectionGizmoMembers(nodes: KeyNode[], activeNode: KeyNode, scopeIds: readonly string[]): KeyNode[] {
  const ids = new Set(scopeIds);
  const inScope = nodes.filter((n) => ids.has(n.keyId));
  return inScope.length > 0 ? inScope : [activeNode];
}

/** A drag's delta (the anchor's real move in its half frame) as the Board step the store writes. */
function boardStepOf(start: SelectionGizmoDragStart, delta: SelectionGizmoDelta): ReturnType<typeof boardStepOfHalfMove> {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(delta.rotX, delta.rotY, delta.rotZ, 'XYZ'));
  return boardStepOfHalfMove(start.anchorFrame, [delta.dx, delta.dy, delta.dz], [q.x, q.y, q.z, q.w]);
}

/**
 * Writes one frame of a drag of the single member `member`: `delta` over the store as it stood at `start`, through the
 * store's move writer (`storeMoveWrites`) -- a loaded board's thumb key writes its thumb delta, any other key its
 * override, a part its seat through its constraint, and under Both the mirror partner takes the reflected move.
 */
export function applySelectionGizmoDrag(start: SelectionGizmoDragStart, delta: SelectionGizmoDelta, member: SelectionMember): void {
  const state = useKeyboardStore.getState();
  const step = boardStepOf(start, delta);
  if (member.kind === 'part') {
    state.updateParams(storeMoveWrites(startStateOf(state, start), [{ ...member, toHalf: IDENTITY }], step.shift, step.turn));
    return;
  }
  state.updateParams(storeMoveWrites(startStateOf(state, start), membersOfIds(state, [member.id]), step.shift, step.turn));
}

/**
 * The turn taking a vector read in the anchor's Board into `member`'s own Board, the frame its move is written in
 * (`Qboard_member^-1 * Qboard_anchor`); the group's own `toHalf` where the member's frame was not captured.
 */
function toOwnBoardOf(start: SelectionGizmoDragStart, memberId: string, fallback: [number, number, number, number]): [number, number, number, number] {
  const own = start.memberFrames.get(memberId);
  if (!own) return fallback;
  const q = frameQuaternionOf(own, 'board').invert().multiply(frameQuaternionOf(start.anchorFrame, 'board'));
  return [q.x, q.y, q.z, q.w];
}

/**
 * Writes one frame of a group drag: `delta` (read in the anchor half's frame, the anchor at the centre, written as
 * the Board step) over the store as it stood at `start`, every member by the same offset and the turn about the centre,
 * the mirror rule per member (`groupMoveWrites`). The drag's transaction makes it one undo step.
 */
export function applySelectionGizmoGroupDrag(
  start: SelectionGizmoDragStart, delta: SelectionGizmoDelta, group: SelectionGizmoGroup,
): void {
  const state = useKeyboardStore.getState();
  // The members, the centre and the move all read in the anchor's Board axes, so the orbit and the write agree.
  const step = boardStepOf(start, delta);
  const inBoard = (p: [number, number, number]) => boardStepOfHalfMove(start.anchorFrame, p, [0, 0, 0, 1]).shift;
  const centre = pivotCentreOf(state.selectionPivot, group.centre);
  const base = { keyOverrides: start.keyOverrides, thumbSwitchDeltas: start.thumbSwitchDeltas, partSeatsByBoard: start.partSeatsByBoard };
  state.updateParams(groupMoveWrites(
    state, base,
    group.members.map((m) => ({ ...m, position: inBoard(m.position), toHalf: toOwnBoardOf(start, m.id, m.toHalf) })),
    { offset: step.shift, turn: step.turn, centre: centre ? inBoard(centre) : null },
  ));
}
