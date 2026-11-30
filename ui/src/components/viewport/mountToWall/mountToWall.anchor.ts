/**
 * mountToWall.anchor.ts -- THE HALF'S ANCHOR AS THE PARTS READ IT: the one frame a half's parts find their place from
 * (`LykillPartSeat.anchor`, `lykillBoard.partSeat.ts`), never a key. A welled half's is the thumb's anchor as drawn
 * (`halfAnchorOf`, `boardWellPose.anchor.ts`: the posed pointer home with the hand's thumb home, the tents laid on);
 * a flat half's, and a welled half the well refuses, is the half's own frame (`HALF_ORIGIN`).
 *
 * The anchor travels as a matrix in the half's own frame (`AnchorMatrix`, `THREE.Matrix4.elements`, column-major) to
 * the readers that ride it (a faceplate part's frame, a floor part's plan point, a wall's place along it), and as a
 * stamp (`LykillStampPose`) on every seat measured from it: the place the load re-solves it against
 * (`boardSave.partSeatHold.ts`).
 *
 * Pure: the anchor itself is read by the app's side (`partAnchorNow`, `mountToWall.hook.ts`), never here, so the
 * sculpted worker reads none of the pose.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartWallSeat, LykillStampPose } from '@/types/lykillBoard';
import { stampOf } from '@/stores/keyboardStore/keyboardStore.moveCompose';

/** The anchor's frame in the half's own frame, as drawn (column-major, 16 numbers). */
export type AnchorMatrix = readonly number[];

/** The half's own frame: a flat half's anchor (and a welled half the well refuses). */
export const HALF_ORIGIN: AnchorMatrix = Object.freeze(new THREE.Matrix4().elements.slice());

/** The anchor as a matrix. */
export const anchorMatrixOf = (anchor: AnchorMatrix): THREE.Matrix4 => new THREE.Matrix4().fromArray(anchor as number[]);

/** The anchor's point in plan, the half's own frame: what a floor part and a wall's place are measured from. */
export const anchorPointOf = (anchor: AnchorMatrix): [number, number] => [anchor[12], anchor[13]];

/** The anchor as a seat's stamp (`LykillStampPose`: its place and its turn as an XYZ Euler, degrees). */
export function anchorStampOf(anchor: AnchorMatrix): LykillStampPose {
  const m = anchorMatrixOf(anchor);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');
  return stampOf([m.elements[12], m.elements[13], m.elements[14]], [e.x, e.y, e.z]);
}

/** A stamp as a matrix (the inverse of `anchorStampOf`, to the stamp's rounding). */
export function stampMatrixOf(stamp: LykillStampPose): THREE.Matrix4 {
  const r = THREE.MathUtils.degToRad;
  const turn = new THREE.Euler(r(stamp.rotationDeg[0]), r(stamp.rotationDeg[1]), r(stamp.rotationDeg[2]), 'XYZ');
  return new THREE.Matrix4().makeRotationFromEuler(turn).setPosition(...stamp.position);
}

/** A wall seat's anchor stamp, for a seat made from it: the anchor its place is measured from. */
export const anchorFieldOf = (seat: Pick<LykillPartWallSeat, 'anchor'>): Pick<LykillPartWallSeat, 'anchor'> => ({ anchor: seat.anchor });
