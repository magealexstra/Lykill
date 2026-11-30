/**
 * selectionActions.match -- the maths and the writes of Match Angles and Match Plane, the DOF card's two arm-and-pick
 * tools (`EditNudgeSection.alignZero.tsx`). The card arms the selection (`armMatch`), the next click on a key or a part is the target
 * (`matchSelection`, the keymap pick's seat), and `matchWrites` answers with the records that click writes.
 *
 * Everything is read as SHOWN: a member's frames are the ones the nudge card and the gizmo read (`memberFramesOf`: a
 * key's from the viewport's published nodes, a part's from its seat as it stands), its place the node's, or a part's
 * seat point (`partScenePointOf`), carried into the scene by its half's transform. The result is written as a per-member
 * move through the one writer every nudge, Zero and Align takes (`perKeyWrites`, then `groupMoveWrites`): a key's
 * Board-frame adjustment (its override, or on a loaded board's thumb key its delta in the cluster's frame), a part's
 * seat through its constraint, and under Both half each key's mirrored twin takes the reflected change.
 *
 * - MATCH ANGLES: each armed member takes the target's orientation as shown, so its pitch, roll and yaw equal the
 *   target's. The turn written is the scene turn `Q_target * Q_member^-1` carried into the member's Board
 *   (`aimedTurnOf` in World), about the member's own centre; its place is kept.
 * - MATCH PLANE: each armed member is moved along its half's own Z axis (the Z of the half frame the board file keeps
 *   x, y and z in, so its x and y in that frame stay) until it lies in the target's plane, the plane through the
 *   target's place with the target's up as its normal, extended as far as the member's x and y. The shift is written in
 *   the member's Board (`boardStepOfHalfMove`); its angles are kept.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '../types';
import type { SelectionMember, SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import type { MatchArm, MatchKind } from '@/types/keyboardTypes.keymapEdit';
import {
  aimedTurnOf, boardStepOfHalfMove, frameQuaternionOf, memberFramesOf, perKeyWrites,
} from './selectionActions.frames';
import type { GroupWrites } from './selectionActions.group';
import { halfPointInScene, partScenePointOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import { readShownKeyPoses, shownSelectionKeyFrames } from '@/components/viewport/SelectionGizmo/SelectionGizmo.shownKeys';

type Quat = [number, number, number, number];

/** The button and log name of each Match. */
export const MATCH_NAMES: Record<MatchKind, string> = { matchAngles: 'Match Angles', matchPlane: 'Match Plane' };

/** A target plane whose normal is closer than this (cosine) to level with a member's half Z axis meets that axis too
 * far off to be a Z the member could take: Match Plane refuses it. */
const STEEPEST_PLANE_COS = 0.05;

/** A turn closer to the identity than this (its w) and a shift smaller than this (mm) write nothing. */
const IDENTITY_W = 1 - 1e-12;
const NO_SHIFT_MM = 1e-9;

/** What a Match click leaves unwritten, and why: a `warn` for a refusal, a `note` for a member that already stands as asked. */
interface MatchUnwritten {
  level: 'warn' | 'note';
  why: string;
}

const quatOf = (q: Quat): THREE.Quaternion => new THREE.Quaternion(q[0], q[1], q[2], q[3]);
const arrayOf = (q: THREE.Quaternion): Quat => [q.x, q.y, q.z, q.w];

/** The scene orientation of a member as shown: its half's rotation with its own axes (the nudge card's Part frame). */
const orientationOf = (frame: SelectionMemberFrame): THREE.Quaternion => frameQuaternionOf(frame, 'part');

/** Where a member stands in the scene: a key at its shown node, a part at its seat point; null when it is not placed. */
function scenePointOf(state: KeyboardState, frame: SelectionMemberFrame): THREE.Vector3 | null {
  if (frame.kind === 'part') return partScenePointOf(state, { id: frame.id, side: frame.side });
  const shown = readShownKeyPoses();
  const node = (frame.side === 'right' ? shown?.rightNodes : shown?.leftNodes)?.find((n) => n.keyId === frame.id);
  return node ? halfPointInScene(new THREE.Vector3(...node.position), frame.side) : null;
}

/** The reason Match cannot arm on `members` (none of them has a shown frame), or null when it can. */
export function matchBlockedReason(state: KeyboardState, members: readonly SelectionMember[]): string | null {
  if (members.length === 0) return 'nothing is selected';
  if (memberFramesOf(state, members, shownSelectionKeyFrames).size === 0) {
    return 'nothing selected is drawn yet, so it has no angles or plane to move (a part waits for its engine to place it)';
  }
  return null;
}

/** The turn that carries `member` onto the target's orientation, written in the member's Board; null when it already stands so. */
function angleTurnOf(member: SelectionMemberFrame, target: SelectionMemberFrame): Quat | null {
  const scene = orientationOf(target).multiply(orientationOf(member).invert());
  const turn = aimedTurnOf(member, 'world', arrayOf(scene));
  return Math.abs(turn[3]) >= IDENTITY_W ? null : turn;
}

/**
 * The shift that puts `member` in the target's plane, written in the member's Board: null when it lies in it already,
 * a string (why not) when the plane is too steep to meet the member's half Z axis or either has no place.
 */
function planeShiftOf(
  state: KeyboardState, member: SelectionMemberFrame, target: SelectionMemberFrame,
): [number, number, number] | string | null {
  const at = scenePointOf(state, member);
  const through = scenePointOf(state, target);
  if (!at || !through) return `${at ? target.id : member.id} has no place in the viewport yet`;
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(orientationOf(target));
  const up = new THREE.Vector3(0, 0, 1).applyQuaternion(quatOf(member.half));
  const cos = normal.dot(up);
  if (Math.abs(cos) < STEEPEST_PLANE_COS) {
    return `the plane of ${target.id} stands too steep to the Z of ${member.id}'s half to meet it`;
  }
  const along = normal.dot(through.sub(at)) / cos;
  if (Math.abs(along) < NO_SHIFT_MM) return null;
  return boardStepOfHalfMove(member, [0, 0, along], [0, 0, 0, 1]).shift;
}

/**
 * What a click on `target` writes with `arm` armed: the armed members matched to it, or why nothing is written. The
 * target stays as it is; if it is itself armed it matches itself, which writes nothing.
 */
export function matchWrites(
  state: KeyboardState, arm: MatchArm, target: SelectionMember,
): { writes: GroupWrites } | { unwritten: MatchUnwritten } {
  const targetFrame = memberFramesOf(state, [target], shownSelectionKeyFrames).get(target.id);
  if (!targetFrame) return { unwritten: { level: 'warn', why: `${target.id} has no shown frame to match` } };
  const refused: { why: string | null } = { why: null };
  const writes = perKeyWrites(state, arm.members, shownSelectionKeyFrames, (frame) => {
    if (arm.kind === 'matchAngles') {
      const turn = angleTurnOf(frame, targetFrame);
      return turn ? { turn } : null;
    }
    const shift = planeShiftOf(state, frame, targetFrame);
    if (typeof shift === 'string') {
      refused.why ??= shift;
      return null;
    }
    return shift ? { offset: shift } : null;
  });
  if (refused.why) return { unwritten: { level: 'warn', why: refused.why } };
  if (!writes) return { unwritten: { level: 'note', why: `nothing changed: the armed members already ${arm.kind === 'matchAngles' ? 'stand at the angles of' : 'lie in the plane of'} ${target.id}, or their wall holds the pose` } };
  return { writes };
}
