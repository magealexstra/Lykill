/**
 * selectionActions.hold -- THE STEP HOLDER. A move of the selection made from where it stands (the nudge card's steps,
 * the hotkeys, a Zero, Match, Align, the dev API's drag) is held as the gizmo's drag is: every key it moves is tested by
 * the drag's own stop (`SelectionGizmo.stop.ts`: the contact stop, and on a welled half the plate's keep-out), and where
 * the move would bring a pair under its floor, or where the plate would name it, the whole move is cut back to the last
 * clear place along its own path (`holdSteps`). A part is never held (the stop's A PART IS NEVER HELD): a move of parts
 * alone is taken whole, in a collision or out of one, and a part the move carries is no body the keys are held against.
 * Every member takes the same fraction of its own step, so nothing moves along another axis; the pairs it is held
 * against are the collisions bar's lines (`publishStopLines`; none when the move is clear). The writer itself holds
 * nothing (`groupMoveWrites`).
 *
 * The holder reads the move as the writer writes it: each member's shift and turn, read in the move's frame, carried
 * into its own Board (`toHalf`) and from there into its half frame by the pose turn its Board carries (`poseTurn`: a
 * key's as shown, a part's the key it rides); about the group's centre where the move has one (read in the move's
 * frame, the anchor's Board, and carried into the member's half), else about the key's own centre (its node). The
 * bodies are the halves' as shown and as their engines built them when the move began (`captureStepHold`): a step
 * captures them as it is made, the dev API's drag at its press, as the gizmo's drag does.
 * Each half the move reaches is tested on its own, and the move takes the least fraction any half allows. A key's
 * mirrored twin under Both follows its key and is not tested, as in the drag.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeyboardState } from '../types';
import type { SelectionMember, SelectionMemberFrame } from '@/types/keyboardTypes.selectionSet';
import type { KeycapCollisionResult } from '@/components/viewport/validation/types';
import { useGeometryStore } from '@/stores/geometryStore';
import { halfMatrixOf, readShownKeyPoses, shownKeyFramesOf } from '@/components/viewport/SelectionGizmo/SelectionGizmo.shownKeys';
import {
  captureSelectionGizmoStop, holdSteps, type MoverStep, type SelectionGizmoStop,
} from '@/components/viewport/SelectionGizmo/SelectionGizmo.stop';
import { publishStopLines } from '@/components/viewport/SelectionGizmo/SelectionGizmo.stopLines';
import { groupMoveWrites, type GroupMember, type GroupMove, type GroupWrites, type GroupWritesBase } from './selectionActions.group';

type Half = 'left' | 'right';
type Quat = [number, number, number, number];
type Vec3 = [number, number, number];

/** A move's bodies as they stood when it began (see the header): each half's stop, each moving member's frames and own
 * centre in its half frame by id, and each half's transform into the scene. */
export interface StepHold {
  stops: SelectionGizmoStop[];
  frames: ReadonlyMap<string, SelectionMemberFrame>;
  centres: ReadonlyMap<string, THREE.Vector3>;
  halves: Record<Half, THREE.Matrix4>;
}

const quatOf = (q: Quat): THREE.Quaternion => new THREE.Quaternion(q[0], q[1], q[2], q[3]).normalize();

const arrayOf = (q: THREE.Quaternion): Quat => [q.x, q.y, q.z, q.w];

/**
 * The bodies a move of `members` is held against, as they stand now (see the header): the drawn keys among them against
 * the rest of each half's keys and its parts set in the faceplate the move does not carry, at the seats their engine
 * placed them. Null where no key layout is shown to test against; no stop on a half where the move carries no key.
 */
export function captureStepHold(state: KeyboardState, members: readonly SelectionMember[]): StepHold | null {
  const shown = readShownKeyPoses();
  if (!shown || members.length === 0) return null;
  const keyFrames = shownKeyFramesOf(members.filter((m) => m.kind !== 'part').map((m) => m.id), shown);
  const frames = new Map(keyFrames.map((f) => [f.id, f]));
  const centres = new Map<string, THREE.Vector3>();
  const geometry = useGeometryStore.getState();
  const stops = (['left', 'right'] as const).flatMap((side) => {
    const nodes = side === 'left' ? shown.leftNodes : shown.rightNodes;
    const keyIds = new Set(keyFrames.filter((f) => f.side === side).map((f) => f.id));
    if (keyIds.size === 0) return [];
    for (const n of nodes) if (keyIds.has(n.keyId)) centres.set(n.keyId, new THREE.Vector3(...n.position));
    const reports = side === 'right' ? geometry.faceplatePartsRight : geometry.faceplatePartsLeft;
    const partIds = new Set(members.filter((m) => m.kind === 'part' && m.side === side).map((m) => m.id));
    const stop = captureSelectionGizmoStop(state, nodes, keyIds, [0, 0, 0], { side, reports, parts: state.parts, movingIds: partIds });
    return stop ? [stop] : [];
  });
  return { stops, frames, centres, halves: { left: halfMatrixOf(shown.leftTransform), right: halfMatrixOf(shown.rightTransform) } };
}

/** Each moving member's step of `move` in its half frame, as the writer makes it (see the header), by its id. */
function moverStepsOf(hold: StepHold, members: readonly GroupMember[], move: GroupMove): Map<string, MoverStep> {
  const centre = move.centre ? new THREE.Vector3(...move.centre) : null;
  const steps = new Map<string, MoverStep>();
  for (const m of members) {
    const frame = hold.frames.get(m.id);
    const own = hold.centres.get(m.id);
    if (!frame || !own) continue;
    const axes = quatOf(frame.poseTurn).multiply(quatOf(m.toHalf));
    const turn = quatOf(m.turn ?? move.turn);
    // The move's frame is the anchor's Board (`half * axes`): the centre carried into the scene by it, then into the
    // member's half.
    const pivot = centre
      ? centre.clone().applyQuaternion(quatOf(frame.half).multiply(axes)).applyMatrix4(hold.halves[frame.side].clone().invert())
      : own;
    steps.set(m.id, {
      pivot,
      shift: new THREE.Vector3(...(m.offset ?? move.offset)).applyQuaternion(axes),
      turn: axes.clone().multiply(turn).multiply(axes.clone().invert()),
    });
  }
  return steps;
}

/** `v` a fraction `t` of the way. */
const scaled = (v: Vec3, t: number): Vec3 => [v[0] * t, v[1] * t, v[2] * t];

/** `q` a fraction `t` of the way from none. */
const slerped = (q: Quat, t: number): Quat => arrayOf(new THREE.Quaternion().slerp(quatOf(q), t));

/**
 * What `move` of `members` writes over `base` (`groupMoveWrites`), held (see the header) against `hold`: the bodies as
 * they stand now unless the move began earlier (a drag's press). The move as asked where it is clear; else the move and
 * every member's own step taken the fraction of the way the stop allows. The pairs it is held against are published
 * for the collisions bar, none where it is clear.
 */
export function heldMoveWrites(
  state: KeyboardState, base: GroupWritesBase, members: readonly GroupMember[], move: GroupMove,
  hold: StepHold | null = captureStepHold(state, members),
): GroupWrites {
  let t = 1;
  let lines: KeycapCollisionResult[] = [];
  if (hold) {
    const steps = moverStepsOf(hold, members, move);
    for (const stop of hold.stops) {
      const held = holdSteps(stop, steps);
      if (held.t < t) ({ t, lines } = held);
    }
  }
  publishStopLines(lines);
  if (t === 1) return groupMoveWrites(state, base, members, move);
  return groupMoveWrites(state, base, members.map((m): GroupMember => ({
    ...m,
    ...(m.offset ? { offset: scaled(m.offset, t) } : {}),
    ...(m.turn ? { turn: slerped(m.turn, t) } : {}),
  })), { ...move, offset: scaled(move.offset, t), turn: slerped(move.turn, t) });
}
