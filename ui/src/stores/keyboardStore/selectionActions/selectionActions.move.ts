/**
 * selectionActions.move -- THE path every move and turn takes, for keys, thumb keys and parts alike: the selection's
 * members (`selectionMoveMembersOf`), the frame (`NudgeAim.frame`: World, Board or the member's own), the act
 * (`selectionPivot`: Group or Solo, independent of the frame), then the step holder (`heldMoveWrites`: the move cut
 * back to the last clear place along its own path, at contact and at the plate's keep-out, as the gizmo's drag is),
 * then the one writer (`groupMoveWrites`), which hands a part to its category's constraint.
 *
 * - SOLO: each member on its own, the step read in its own axes for the frame (`aimedShiftOf`, `aimedTurnOf`), turned
 *   about its own centre (`perKeyWrites`). Board needs no shown frames: the step is each member's own Board's.
 * - GROUP: the members as one rigid body, refused where the group rule refuses it (`groupActPasses`: no write, the
 *   refusal recorded for the collisions bar). The step is read once in the anchor's Board (the primary key, else the last part selected),
 *   every member's place and the centre carried into that frame, and each member's write frame reached from it
 *   (`Q_board(member)^-1 * Q_board(anchor)`), so a tented set orbits its centre in the frame the turn is read in. The
 *   thumb cluster scope's Group act is the cluster's own stored move (`groupMoveWrites`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '../types';
import type {
  NudgeAim, SelectionGroupPoses, SelectionMember, SelectionMemberFrame,
} from '@/types/keyboardTypes.selectionSet';
import { halfPointInScene, partScenePointOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import {
  groupActPasses, isGroupSelection, membersOfIds, pivotCentreOf, selectedPartsOf, selectionMembersOf,
  storeWritesBase, type GroupMember, type GroupWrites,
} from './selectionActions.group';
import { heldMoveWrites, type StepHold } from './selectionActions.hold';
import { aimedShiftOf, aimedTurnOf, frameQuaternionOf, memberFramesOf, perKeyWrites } from './selectionActions.frames';
import { selectionTargetIdsOf } from './selectionActions.scope';

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

/** One step of the path: a shift (mm) and a turn (x, y, z, w), both read in the aim's frame. */
export interface SelectionStep {
  shift: Vec3;
  turn: Quat;
}

const IDENTITY: Quat = [0, 0, 0, 1];

const isIdentityTurn = (q: Quat): boolean => Math.abs(q[3]) >= 1 - 1e-12;

const arrayOf = (q: THREE.Quaternion): Quat => [q.x, q.y, q.z, q.w];

/**
 * The members a move, a turn, a Zero or a Snap acts on: the selection's members when it holds a part or more than one
 * member; else the scope's keys for the selected key (`selectionTargetIdsOf`: the key, its row or column, its panel,
 * its cluster). A member on a half the edit scope leaves out is left out.
 */
export function selectionMoveMembersOf(state: KeyboardState): SelectionMember[] {
  if (isGroupSelection(state) || selectedPartsOf(state).length > 0) return selectionMembersOf(state);
  return membersOfIds(state, selectionTargetIdsOf(state)).map(({ id, kind, side }) => ({ id, kind, side }));
}

/** The anchor of a Group act: the primary key, else the last part selected, else the first member. */
function anchorOf(state: KeyboardState, members: readonly SelectionMember[]): SelectionMember {
  const parts = members.filter((m) => m.kind === 'part');
  return members.find((m) => m.kind !== 'part' && m.id === state.selectedKeyId) ?? parts[parts.length - 1] ?? members[0];
}

/**
 * The frame a Group act reads its step in: the anchor's (`anchorOf`), else the first member that has one; null with no
 * member framed. Align reads its set in the same frame.
 */
export function anchorFrameOf(
  state: KeyboardState, members: readonly SelectionMember[], frames: ReadonlyMap<string, SelectionMemberFrame>,
): SelectionMemberFrame | null {
  if (members.length === 0) return null;
  return frames.get(anchorOf(state, members).id) ?? members.map((m) => frames.get(m.id)).find((f) => f) ?? null;
}

/**
 * Where each member stands in the scene for a group turn: a key where the viewport shows it (`poses`, carried out of
 * the anchor key's half), a part at its seat point (`partScenePointOf`). A member with no place is left out.
 */
function scenePointsOf(
  state: KeyboardState, members: readonly SelectionMember[], poses: SelectionGroupPoses | undefined,
): Map<string, THREE.Vector3> {
  const at = new Map<string, THREE.Vector3>();
  const keys = members.filter((m) => m.kind !== 'part');
  const placed = keys.length > 0 && poses ? poses(keys.map((m) => m.id), state.selectedKeyId) : null;
  if (placed && placed.poses.length > 0) {
    // The poses are in the half frame of their anchor: the primary key where it is drawn, else the first drawn key.
    const anchorId = placed.poses.some((p) => p.keyId === state.selectedKeyId) ? state.selectedKeyId : placed.poses[0].keyId;
    const side = keys.find((m) => m.id === anchorId)?.side ?? 'left';
    for (const p of placed.poses) at.set(p.keyId, halfPointInScene(new THREE.Vector3(...p.position), side));
  }
  for (const m of members) {
    if (m.kind !== 'part') continue;
    const point = partScenePointOf(state, { id: m.id, side: m.side });
    if (point) at.set(m.id, point);
  }
  return at;
}

/**
 * The members as one rigid group in the anchor's Board (`anchorFrame`): each member's write frame reached from it
 * (`toHalf`; a member with no frame keeps its own), and, for a turn, each member's place and the centre (the mean of
 * the placed members) in that frame. A member with no place stands at the centre, so it turns about its own.
 */
function groupInAnchorBoard(
  state: KeyboardState, members: readonly SelectionMember[], frames: Map<string, SelectionMemberFrame>,
  anchorFrame: SelectionMemberFrame | null, turns: boolean, poses: SelectionGroupPoses | undefined,
): { members: GroupMember[]; centre: Vec3 | null } {
  const anchorBoard = anchorFrame ? frameQuaternionOf(anchorFrame, 'board') : null;
  const intoMove = anchorBoard ? anchorBoard.clone().invert() : new THREE.Quaternion();
  const placed = new Map<string, Vec3>();
  if (turns) {
    for (const [id, p] of scenePointsOf(state, members, poses)) {
      const v = p.applyQuaternion(intoMove);
      placed.set(id, [v.x, v.y, v.z]);
    }
  }
  const points = [...placed.values()];
  const centre: Vec3 | null = points.length > 0
    ? [0, 1, 2].map((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length) as Vec3
    : null;
  return {
    centre,
    members: members.map((m): GroupMember => {
      const frame = frames.get(m.id);
      const toHalf = frame && anchorBoard ? arrayOf(frameQuaternionOf(frame, 'board').invert().multiply(anchorBoard)) : IDENTITY;
      return { ...m, toHalf, position: placed.get(m.id) ?? centre ?? [0, 0, 0] };
    }),
  };
}

/**
 * What one step writes over the store for `members`: the act and the frame applied, the step held, the writer called.
 * `aim` absent reads the step in Board; `poses` (the viewport's) place the keys for a Group turn; `hold` the bodies
 * the step is held against, as they stand now where none is given (a drag's are its press's). Null when nothing
 * moves, so no undo step is pushed: no member, a World / Part step with none of the members framed, or a Group act
 * the group rule refuses.
 */
export function selectionMoveWrites(
  state: KeyboardState, members: readonly SelectionMember[], step: SelectionStep, aim?: NudgeAim, poses?: SelectionGroupPoses,
  hold?: StepHold | null,
): GroupWrites | null {
  if (members.length === 0) return null;
  const frame = aim?.frame ?? 'board';
  if (state.selectionPivot === 'each') {
    if (!aim) {
      return heldMoveWrites(state, storeWritesBase(state), members.map((m): GroupMember => ({ ...m, toHalf: IDENTITY, position: [0, 0, 0] })),
        { offset: step.shift, turn: step.turn, centre: null }, hold);
    }
    return perKeyWrites(state, members, aim.frames, (key) => ({
      offset: aimedShiftOf(key, frame, step.shift), turn: aimedTurnOf(key, frame, step.turn),
    }), hold);
  }
  if (!groupActPasses(state, isIdentityTurn(step.turn) ? 'move' : 'turn', members)) return null;
  const frames = aim ? memberFramesOf(state, members, aim.frames) : memberFramesOf(state, members.filter((m) => m.kind === 'part'), () => []);
  const anchorFrame = anchorFrameOf(state, members, frames);
  let { shift, turn } = step;
  if (frame !== 'board') {
    if (!anchorFrame) return null;
    shift = aimedShiftOf(anchorFrame, frame, shift);
    turn = aimedTurnOf(anchorFrame, frame, turn);
  }
  const turns = !isIdentityTurn(turn);
  const group = members.length > 1
    ? groupInAnchorBoard(state, members, frames, anchorFrame, turns, poses)
    : { members: members.map((m): GroupMember => ({ ...m, toHalf: IDENTITY, position: [0, 0, 0] })), centre: null };
  return heldMoveWrites(state, storeWritesBase(state), group.members,
    { offset: shift, turn, centre: turns ? pivotCentreOf(state.selectionPivot, group.centre) : null }, hold);
}
