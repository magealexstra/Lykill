/**
 * Ergonomics tenting: the posed hand -- the finger matrix, the thumb cluster and any other key of the hand -- turns
 * as ONE RIGID PIECE through the matrix's centre key (the middle finger's home key): the TENT about board Y, the
 * inner (thumb) side up, as a dactyl's own tent, then the TILT about board X, the far edge up, in the same step. It is
 * the last step of the pose: every rule in the hand's frame (the column fit test, the thumb home and its fit test,
 * the bleacher steps, the joins) has already run, and everything downstream reads the turned keys. The one key the
 * turn does not move rigidly is a "neither" key (`tentPoses`): it stays upright to the world, so its turn against the
 * finger keys it was levelled beside changes here, after its height was set; nothing in the pose guards it, the
 * collisions bar reads it as it stands.
 *
 * Not the wedge: the wedge (flat and PCB boards' tenting, `tentingAngle` and `tiltAngle`) is applied after a board is
 * generated and is untouched by this.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { HandTent, Vec3 } from '@/types/keyboardTypes.handTent';

/** The welled tent's range and declared value: the reach is the shared tenting pair's (`TENT_TILT_RANGE_DEG`, -30 to
 * +30, 0 the centre), declared 12. The store's `ergonomicsTentingDeg` is the value. */
export const ERGONOMICS_TENT_RANGE: Readonly<{ minDeg: number; maxDeg: number; defaultDeg: number }> = {
  minDeg: -30, maxDeg: 30, defaultDeg: 12,
};

/** The tent's signed turn about board Y, radians: a left hand's inner side is +X (by -tent), a right hand's -X (by
 * +tent). */
function tentAboutYRad(hand: 'left' | 'right', tentDeg: number): number {
  return ((hand === 'left' ? -1 : 1) * tentDeg * Math.PI) / 180;
}

/** The tilt's turn about board X, radians: positive raises the far edge (+Y), the same sign on both hands. */
function tiltAboutXRad(tiltDeg: number): number {
  return (tiltDeg * Math.PI) / 180;
}

/** The turn about board Y `tentPoses` gives an UPRIGHT pose, radians: the counter-turn of the half's own tent
 * (`halfTentDeg`), 0 when the half has none. What an upright key carries (`KeyNode.poseTurnAboutYRad`). */
export function uprightTurnAboutYRad(hand: 'left' | 'right', halfTentDeg: number): number {
  return halfTentDeg !== 0 ? -tentAboutYRad(hand, halfTentDeg) : 0;
}

/** The hand's turn by `tentDeg` and `tiltDeg` about `pivot`, as a posed key carries it (`KeyNode.handTent`). */
export function makeHandTent(
  hand: 'left' | 'right', tentDeg: number, tiltDeg: number, pivot: readonly [number, number, number],
): HandTent {
  return { aboutYRad: tentAboutYRad(hand, tentDeg), aboutXRad: tiltAboutXRad(tiltDeg), pivot: [pivot[0], pivot[1], pivot[2]] };
}

/** The turn alone, about the origin: the tent about board Y, then the tilt about board X. */
function handTurn(tent: HandTent): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationX(tent.aboutXRad).multiply(new THREE.Matrix4().makeRotationY(tent.aboutYRad));
}

/** `turn` about `pivot`. */
function aboutPivot(turn: THREE.Matrix4, pivot: Vec3): THREE.Matrix4 {
  const [px, py, pz] = pivot;
  return new THREE.Matrix4().makeTranslation(px, py, pz)
    .multiply(turn)
    .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
}

/** The hand's turn as one matrix: the hand's frame to the pose as shown. */
export function handTentMatrix(tent: HandTent): THREE.Matrix4 {
  return aboutPivot(handTurn(tent), tent.pivot);
}

/** The inverse of `handTentMatrix`: the pose as shown to the hand's frame, the tilt taken out, then the tent. */
export function handTentInverseMatrix(tent: HandTent): THREE.Matrix4 {
  const turn = new THREE.Matrix4().makeRotationY(-tent.aboutYRad).multiply(new THREE.Matrix4().makeRotationX(-tent.aboutXRad));
  return aboutPivot(turn, tent.pivot);
}

/**
 * `poses` turned as one rigid piece about `pivot` by the tent (about board Y, the inner side up: a left hand's inner
 * side is +X, rotation by -tent, a right hand's -X, by +tent) and then the tilt (about board X, positive the far edge
 * up, the same on both hands). Each pose's position turns about the pivot and its Euler rotation (XYZ, radians) is
 * turned by the same rotation, so a key keeps its place in the piece. Returns the same array when both angles are 0
 * (and no upright pose takes a half's tent).
 *
 * An UPRIGHT pose (`upright.is`: a "neither" key, a thing interacted with outside the board's
 * frame, an encoder knob) keeps its place in the piece (its position turns with the hand) but stays upright to the
 * world: its rotation is turned by neither angle, and it is turned back by the half's own tent (`upright.halfTentDeg`,
 * the half's tenting wedge, which the viewport turns the half by about the same axis with the same sign,
 * `composeHalfRotation`), so its up is world +Z after both. The wedge's tilt is not turned back.
 */
export function tentPoses<T extends { position: Vec3; rotation: Vec3 }>(
  poses: readonly T[], pivot: readonly [number, number, number], hand: 'left' | 'right', tentDeg: number, tiltDeg: number,
  upright?: { is: (pose: T) => boolean; halfTentDeg: number },
): readonly T[] {
  const halfTentDeg = upright?.halfTentDeg ?? 0;
  const turned = tentDeg !== 0 || tiltDeg !== 0;
  if (!turned && !(halfTentDeg !== 0 && poses.some((p) => upright!.is(p)))) return poses;
  const turn = handTurn(makeHandTent(hand, tentDeg, tiltDeg, pivot));
  const counter = new THREE.Matrix4().makeRotationY(uprightTurnAboutYRad(hand, halfTentDeg));
  const about = (p: readonly [number, number, number]): Vec3 => {
    const v = new THREE.Vector3(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]).applyMatrix4(turn);
    return [pivot[0] + v.x, pivot[1] + v.y, pivot[2] + v.z];
  };
  return poses.map((pose) => {
    const isUpright = upright?.is(pose) ?? false;
    if (!turned && !isUpright) return pose;
    const own = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...pose.rotation, 'XYZ'));
    const e = new THREE.Euler().setFromRotationMatrix((isUpright ? counter : turn).clone().multiply(own), 'XYZ');
    return { ...pose, position: about(pose.position), rotation: [e.x, e.y, e.z] as Vec3 };
  });
}

/** One point carried with the turned piece (a pivot the pose keeps, such as the thumb cluster's). */
export function tentPoint(
  point: readonly [number, number, number], pivot: readonly [number, number, number], hand: 'left' | 'right',
  tentDeg: number, tiltDeg: number,
): Vec3 {
  return tentPoses([{ position: [...point] as Vec3, rotation: [0, 0, 0] as Vec3 }], pivot, hand, tentDeg, tiltDeg)[0].position;
}
