/**
 * keyboardStore.moveCompose -- THE ONE RULE a move is laid by, for finger, Hand Pose and thumb moves alike, and the
 * stamp's arithmetic over it.
 *
 * A move is six figures over a place (its default): the offsets add to the place's position in the half frame, and
 * the turn (an XYZ Euler, radians) pre-multiplies the place's turn about its own centre (`applyKeyOverride`,
 * `adjustPose`: `turn * home`). Two moves laid in order are one move by the same rule: the offsets add, the later
 * turn pre-multiplies the earlier (`composeMove`). Every composed and every solved move is rounded once, here: the
 * offsets to 0.001 mm and the turns to 0.0001 rad, which no print can show.
 *
 * The stamp is the default the move was measured from (`LykillStampPose`). The absolute place a move stands at is its
 * stamp with the move laid on; a move solved again over a new default is the move that lays the new default onto that
 * place (`moveOver`), in the frame the move is laid in (a thumb switch's, the cluster's flat frame before the anchor)
 * and with the place carried by any rigid change it rides (a thumb switch's, its cluster's).
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillStampPose } from '@/types/lykillBoard.stamp';
import type { ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';

/** A move's six figures, every one present (mm, radians). */
export type SixMove = ThumbSwitchDelta;

/** A move's six figures, any of them absent (absent reads 0). */
export type PartialMove = Partial<SixMove>;

const OFFSETS = ['offsetX', 'offsetY', 'offsetZ'] as const;
const TURNS = ['rotX', 'rotY', 'rotZ'] as const;
const DEG = 180 / Math.PI;

const roundTo = (v: number, places: number): number => {
  const r = parseFloat(v.toFixed(places));
  return r === 0 ? 0 : r;
};
/** An offset as a move holds it, to 0.001 mm. */
const roundMm = (v: number): number => roundTo(v, 3);
/** A turn as a move holds it, to 0.0001 rad. */
const roundRad = (v: number): number => roundTo(v, 4);

const turns = (m: PartialMove | undefined): boolean => TURNS.some((f) => (m?.[f] ?? 0) !== 0);
const quatOfMove = (m: PartialMove): THREE.Quaternion =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rotX ?? 0, m.rotY ?? 0, m.rotZ ?? 0, 'XYZ'));
const quatOfStamp = (s: LykillStampPose): THREE.Quaternion =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(s.rotationDeg[0] / DEG, s.rotationDeg[1] / DEG, s.rotationDeg[2] / DEG, 'XYZ'));

/**
 * `edit` laid on `base` as one move, every figure present and rounded (see the file's head): the offsets add and
 * the edit's turn pre-multiplies the base's. One turn alone is kept as it is (rounded); neither present is no move.
 */
export function composeMove(base: PartialMove | undefined, edit: PartialMove | undefined): SixMove {
  const move = {} as SixMove;
  for (const f of OFFSETS) move[f] = roundMm((base?.[f] ?? 0) + (edit?.[f] ?? 0));
  let turn: PartialMove | undefined = turns(edit) ? edit : base;
  if (base && edit && turns(base) && turns(edit)) {
    const e = new THREE.Euler().setFromQuaternion(quatOfMove(edit).multiply(quatOfMove(base)), 'XYZ');
    turn = { rotX: e.x, rotY: e.y, rotZ: e.z };
  }
  for (const f of TURNS) move[f] = roundRad(turn?.[f] ?? 0);
  return move;
}

/** `move` with its zero figures left out: a finger key's or a Hand Pose key's move as the store and the file hold it. */
export function sparseMove(move: SixMove): PartialMove {
  const out: PartialMove = {};
  for (const f of [...OFFSETS, ...TURNS]) if (move[f] !== 0) out[f] = move[f];
  return out;
}

/** True when `move` moves nothing. */
export const isNoMove = (move: PartialMove | undefined): boolean => [...OFFSETS, ...TURNS].every((f) => (move?.[f] ?? 0) === 0);

/** A stamp from a pose in the terms of `KeyNode`: `position` mm, `rotation` an XYZ Euler in radians; held to 0.0001 mm and 0.0001 degree. */
export function stampOf(position: readonly [number, number, number], rotationRad: readonly [number, number, number]): LykillStampPose {
  return {
    position: [roundTo(position[0], 4), roundTo(position[1], 4), roundTo(position[2], 4)],
    rotationDeg: [roundTo(rotationRad[0] * DEG, 4), roundTo(rotationRad[1] * DEG, 4), roundTo(rotationRad[2] * DEG, 4)],
  };
}

/** `move` as it acts once its frame is turned by `frame`: the offset turned, the turn conjugated (`frame * turn * frame^-1`). */
function turnedMove(move: PartialMove, frame: THREE.Quaternion): { offset: THREE.Vector3; turn: THREE.Quaternion } {
  return {
    offset: new THREE.Vector3(move.offsetX ?? 0, move.offsetY ?? 0, move.offsetZ ?? 0).applyQuaternion(frame),
    turn: frame.clone().multiply(quatOfMove(move)).multiply(frame.clone().invert()),
  };
}

/**
 * The move that lays `fresh` (the default as computed now) onto the place `move` stood at over `stamp` (the default
 * it was measured from), rounded as every move is. Over a `fresh` that is the stamp it is `move` itself.
 *
 * `frames`, for a move laid in a frame of its own before a rigid placement carries it (a thumb switch's move, laid in
 * the cluster's flat frame before the anchor): that frame's turn into the stamp's terms when the move was saved
 * (`then`) and now (`now`). The move acts in the stamp's terms as itself turned by the frame (`turnedMove`); the place
 * is held in the stamp's terms and the move read back into the frame as it stands now.
 */
export function moveOver(
  stamp: LykillStampPose, move: PartialMove, fresh: LykillStampPose,
  frames?: { then: THREE.Quaternion; now: THREE.Quaternion }, carry?: THREE.Matrix4,
): SixMove {
  const laid = frames ? turnedMove(move, frames.then) : { offset: new THREE.Vector3(move.offsetX ?? 0, move.offsetY ?? 0, move.offsetZ ?? 0), turn: quatOfMove(move) };
  const place = {
    position: new THREE.Vector3(...stamp.position).add(laid.offset),
    turn: laid.turn.multiply(quatOfStamp(stamp)),
  };
  // `carry`: a rigid change the place rides (a thumb switch's place carried by its cluster's), laid on before the solve.
  if (carry) {
    const m = carry.clone().multiply(new THREE.Matrix4().compose(place.position, place.turn, new THREE.Vector3(1, 1, 1)));
    m.decompose(place.position, place.turn, new THREE.Vector3());
  }
  const shift = place.position.sub(new THREE.Vector3(...fresh.position));
  let turn = place.turn.multiply(quatOfStamp(fresh).invert());
  if (frames) {
    const back = frames.now.clone().invert();
    shift.applyQuaternion(back);
    turn = back.clone().multiply(turn).multiply(frames.now);
  }
  const e = new THREE.Euler().setFromQuaternion(turn, 'XYZ');
  return {
    offsetX: roundMm(shift.x), offsetY: roundMm(shift.y), offsetZ: roundMm(shift.z),
    rotX: roundRad(e.x), rotY: roundRad(e.y), rotZ: roundRad(e.z),
  };
}

/** A stamp's turn as a quaternion. */
export const turnOfStamp = (stamp: LykillStampPose): THREE.Quaternion => quatOfStamp(stamp);

/** The rigid change that takes the place `from` to the place `to` (`to * from^-1`, as pose matrices). */
export function changeBetween(from: LykillStampPose, to: LykillStampPose): THREE.Matrix4 {
  const matrixOf = (s: LykillStampPose): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(...s.position), quatOfStamp(s), new THREE.Vector3(1, 1, 1));
  return matrixOf(to).multiply(matrixOf(from).invert());
}

/** How far a default may stand from its stamp and be the same: under what a stamp's own rounding and a move's figures can show. */
const SAME_MM = 0.0005;
const SAME_RAD = 0.00005;

/** True when the default `fresh` is the stamp `stamp` (within `SAME_MM` and `SAME_RAD`): the computation under the move has not changed. */
export function sameDefault(stamp: LykillStampPose, fresh: LykillStampPose): boolean {
  const far = Math.max(...[0, 1, 2].map((i) => Math.abs(stamp.position[i] - fresh.position[i])));
  return far <= SAME_MM && quatOfStamp(stamp).angleTo(quatOfStamp(fresh)) <= SAME_RAD;
}

/** How far a default stands from its stamp, for the log: the distance in mm and the turn in degrees. */
export function defaultShift(stamp: LykillStampPose, fresh: LykillStampPose): { mm: number; deg: number } {
  const mm = Math.hypot(stamp.position[0] - fresh.position[0], stamp.position[1] - fresh.position[1], stamp.position[2] - fresh.position[2]);
  return { mm, deg: quatOfStamp(stamp).angleTo(quatOfStamp(fresh)) * DEG };
}
