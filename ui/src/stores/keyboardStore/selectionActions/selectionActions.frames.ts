/**
 * selectionActions.frames -- THE three frames a member's edit is read in, and the edits that read them: Zero to World
 * and Zero to Board, and a step read in World, Board or Part. `frameQuaternionOf` is the one definition: the gizmo's
 * handles and drag, the nudge card's steppers, the hotkeys and the compass all read it. A key's frames are the
 * viewport's (`SelectionMemberFrames`); a part's are the store's (`partMemberFrameOf`: its Board is its half's own
 * axes, or in a welled faceplate the Board of the key under it, carried into its half by the writer).
 *
 * - WORLD: the desk; the cant of the halves and the tent taken out (identity).
 * - BOARD: the board as a whole: the half's rotation with the key's pose turn about Y (`H * T`: the cant of the
 *   halves, the tent, the pose). Y follows the columns, X the rows.
 * - PART: the key's own axes as shown (`H * T * own`).
 *
 * A shown key stands at `H * T * own` (`SelectionMemberFrame`): `H` the half's rotation into the scene (split angle and
 * wedge tent, `assemblyViewerTransforms.ts`), `T` the turn about board Y the pose gave the key (`poseTurnAboutYRad`,
 * the last step of the pose: the Ergonomics tent a curved key carries, the counter-turn of the half's tent for an
 * upright key), `own` the key's pose with its adjustment. A key's adjustment (`keyOverrides`, a thumb switch's delta)
 * is a turn pre-multiplied in the frame inside `T` (`applyKeyOverride`: `turn * home`), which is the Board frame: a
 * Board step is written as given, and every other step is carried into Board first, then written per key through
 * `groupMoveWrites` (its mirror rule, its thumb cluster frame), each key about its own centre. Every edit here is held
 * at contact and at the plate's keep-out before it is written (`heldMoveWrites`, `selectionActions.hold.ts`).
 *
 * A Zero is the shortest turn taking the key's up onto the target up: it turns about an axis perpendicular to both,
 * so the key's twist about its own up (its yaw) is what it was, and its centre does not move. World's target is the
 * desk's +Z read back through Board; Board's is Board's own +Z (the board's own plane, turned with the pose: a curved
 * key at 12 deg of Ergonomics tent sits at 12 deg to the desk).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '../types';
import type {
  NudgeFrame, SelectionMember, SelectionMemberFrame, SelectionMemberFrames, ZeroTarget,
} from '@/types/keyboardTypes.selectionSet';
import { partMemberFrameOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import { isPartInEditScope, membersOfIds, storeWritesBase, type GroupMember, type GroupWrites } from './selectionActions.group';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { heldMoveWrites, type StepHold } from './selectionActions.hold';

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

const UP = new THREE.Vector3(0, 0, 1);
const IDENTITY: Quat = [0, 0, 0, 1];

const quatOf = (q: Quat) => new THREE.Quaternion(q[0], q[1], q[2], q[3]);
const arrayOf = (q: THREE.Quaternion): Quat => [q.x, q.y, q.z, q.w];

/**
 * THE three frames as orientations in the scene, for one shown key: World the desk (identity), Board the half's
 * rotation with the key's pose turn, the tent then the tilt (`half * poseTurn`), Part the key's own axes as shown
 * (`half * rotation`).
 */
export function frameQuaternionOf(key: SelectionMemberFrame, frame: NudgeFrame): THREE.Quaternion {
  if (frame === 'world') return new THREE.Quaternion();
  const half = quatOf(key.half);
  if (frame === 'part') return half.multiply(quatOf(key.rotation));
  return half.multiply(quatOf(key.poseTurn));
}

/** The turn taking a vector read in `frame`'s axes into Board's, the frame a key's adjustment is written in. */
const intoBoardOf = (key: SelectionMemberFrame, frame: NudgeFrame): THREE.Quaternion =>
  frameQuaternionOf(key, 'board').invert().multiply(frameQuaternionOf(key, frame));

/** The Zero's turn for one key, in Board; null when it is already level. */
function levelTurnOf(key: SelectionMemberFrame, target: ZeroTarget): Quat | null {
  const up = UP.clone().applyQuaternion(intoBoardOf(key, 'part'));
  const want = UP.clone().applyQuaternion(intoBoardOf(key, target));
  if (up.dot(want) >= 1 - 1e-15) return null;
  return arrayOf(new THREE.Quaternion().setFromUnitVectors(up, want));
}

/** A step's turn `turn` (read in `frame`'s axes) as the turn written for one key; Board's is `turn` itself. */
export function aimedTurnOf(key: SelectionMemberFrame, frame: NudgeFrame, turn: Quat): Quat {
  if (frame === 'board') return turn;
  const by = intoBoardOf(key, frame);
  return arrayOf(by.clone().multiply(quatOf(turn)).multiply(by.clone().invert()));
}

/** A step's shift `delta` (read in `frame`'s axes) as the shift written for one key; Board's is `delta` itself. */
export function aimedShiftOf(key: SelectionMemberFrame, frame: NudgeFrame, delta: Vec3): Vec3 {
  if (frame === 'board') return delta;
  const v = new THREE.Vector3(...delta).applyQuaternion(intoBoardOf(key, frame));
  return [v.x, v.y, v.z];
}

/**
 * A move read in the key's half frame (`H`: the gizmo's drag, the anchor's real move whatever its handles show) as
 * the Board step that makes it: the shift and the turn carried through `T^-1`.
 */
export function boardStepOfHalfMove(key: SelectionMemberFrame, shift: Vec3, turn: Quat): { shift: Vec3; turn: Quat } {
  const by = frameQuaternionOf(key, 'board').invert().multiply(quatOf(key.half));
  const v = new THREE.Vector3(...shift).applyQuaternion(by);
  return { shift: [v.x, v.y, v.z], turn: arrayOf(by.clone().multiply(quatOf(turn)).multiply(by.clone().invert())) };
}

/**
 * The frames of `members` by id: the keys' from `keyFrames` (the viewport's; a key not drawn is left out), each part's
 * its own (`partMemberFrameOf`; a part with no seat yet is left out).
 */
export function memberFramesOf(
  state: KeyboardState, members: readonly SelectionMember[], keyFrames: SelectionMemberFrames,
): Map<string, SelectionMemberFrame> {
  const byId = new Map(keyFrames(members.filter((m) => m.kind !== 'part').map((m) => m.id)).map((f) => [f.id, f]));
  for (const m of members) {
    if (m.kind !== 'part') continue;
    const frame = partMemberFrameOf(state, { id: m.id, side: m.side });
    if (frame) byId.set(m.id, frame);
  }
  return byId;
}

/** One edit per member: each framed member's own turn and shift, and a Zero's target (null: nothing for it). */
type PerMemberEdit = (frame: SelectionMemberFrame) => Pick<GroupMember, 'turn' | 'offset' | 'zero'> | null;

/**
 * What a per-member edit over `members` writes: each framed member (`memberFramesOf`) takes its own turn and shift
 * about its own centre, held (`heldMoveWrites`, against `hold`: the bodies as they stand now unless the move began
 * earlier), through `groupMoveWrites` (the mirror rule under Both, a thumb key in its cluster's frame, a part through
 * its constraint), unrounded. Null when no member takes anything, so no undo step is pushed.
 */
export function perKeyWrites(
  state: KeyboardState, members: readonly SelectionMember[], keyFrames: SelectionMemberFrames, edit: PerMemberEdit,
  hold?: StepHold | null,
): GroupWrites | null {
  const byId = memberFramesOf(state, members, keyFrames);
  const edited = members.flatMap((m): GroupMember[] => {
    const frame = byId.get(m.id);
    const own = frame ? edit(frame) : null;
    return own ? [{ ...m, position: [0, 0, 0], toHalf: IDENTITY, ...own }] : [];
  });
  if (edited.length === 0) return null;
  return heldMoveWrites(state, storeWritesBase(state), edited, { offset: [0, 0, 0], turn: IDENTITY, centre: null, exact: true }, hold);
}

/** Zero to World / Zero to Board over `members`: `perKeyWrites` with each member's level turn; a part always takes the
 * Zero (its constraint answers: a wall part's level hold, nothing where it is level already). */
export function zeroWrites(
  state: KeyboardState, members: readonly SelectionMember[], keyFrames: SelectionMemberFrames, target: ZeroTarget,
): GroupWrites | null {
  return perKeyWrites(state, members, keyFrames, (frame) => {
    const turn = levelTurnOf(frame, target);
    if (frame.kind === 'part') return { turn: turn ?? IDENTITY, zero: target };
    return turn ? { turn } : null;
  });
}

/**
 * Align's write in the app: each key of `shifts`, and each part of `parts` (a faceplate part, its instance id in
 * `shifts`), moved by its own shift in its Board frame, held (`heldMoveWrites`), one write. The caller names the twins it
 * aligned under Both, so they are members and take no mirrored shift; a key whose twin it did not name takes the mirror
 * rule of `groupMoveWrites`; a part's seat carries its own (`groupMoveWrites`). Null when nothing moves.
 */
export function shiftWrites(
  state: KeyboardState, shifts: Readonly<Record<string, Vec3>>, parts: readonly SelectedPart[],
): GroupWrites | null {
  const partIds = new Set(parts.map((p) => p.id));
  const keys = membersOfIds(state, Object.keys(shifts).filter((id) => !partIds.has(id)));
  const named = [...keys, ...parts.filter((p) => shifts[p.id] !== undefined && isPartInEditScope(state, p.side)).map((p): Omit<GroupMember, 'position'> => ({ id: p.id, kind: 'part', side: p.side, toHalf: IDENTITY }))];
  const members = named.map((m): GroupMember => ({ ...m, position: [0, 0, 0], offset: shifts[m.id] }));
  if (!members.some((m) => m.offset && m.offset.some((v) => v !== 0))) return null;
  return heldMoveWrites(state, storeWritesBase(state), members, { offset: [0, 0, 0], turn: IDENTITY, centre: null });
}
