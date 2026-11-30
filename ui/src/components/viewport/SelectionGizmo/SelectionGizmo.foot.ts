/**
 * SelectionGizmo.foot.ts -- the gizmo's BASEPLATE'S PLANE target: a foot (a placed foot or a half's mount leg), moved on
 * the underside of its half's baseplate. The half's frame in the scene's lifted frame is the target's frame: the anchor
 * stands on the foot's bottom face with the half's axes, so the two move handles slide along the half's x and y. A
 * foot takes no step along z and no turn, so the target draws the move tool alone. A drag reads the anchor back into
 * the half's plane; the feet's gizmo (`flat/flatEdits/flatEdits.footGizmo.tsx`) shows the foot there while the drag
 * runs and writes the store once at the release (`moveFoot`, one undo step).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { SelectedFoot } from '@/types/keyboardTypes.feet';

/** A place on the baseplate's plane, the half's own frame, mm. `yawDeg`: the turn about the vertical through the place,
 * degrees counter-clockwise seen from above, for a target that takes a turn (the wrist rest); absent on one that does not. */
export interface FootPlane {
  x: number;
  y: number;
  yawDeg?: number;
}

/** The foot a drag moves and the plane it moves in. */
export interface FootPlaneTarget {
  /** The foot moved; none for a hole on its surface's plane (`SelectionGizmo.hole.ts`). */
  foot?: SelectedFoot;
  /** The half's frame in the scene's lifted frame (the per-half group's position, rotation and scale). */
  frame: THREE.Matrix4;
  at: FootPlane;
  /** The foot's bottom face in the half's frame, mm: the floor less the foot's leg. */
  z: number;
}

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** The anchor's pose in the lifted frame: the foot's bottom face, the half's own axes. */
export function footAnchorOf(target: FootPlaneTarget): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const position = new THREE.Vector3(target.at.x, target.at.y, target.z).applyMatrix4(target.frame);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(target.frame));
  if (target.at.yawDeg) quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(target.at.yawDeg)));
  return { position, quaternion };
}

/** The turn about the vertical the anchor's orientation `anchor` (in the lifted frame) stands at in the half's `frame`,
 * degrees in (-180, 180]. */
export function footYawOf(frame: THREE.Matrix4, anchor: THREE.Quaternion): number {
  const frameRotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(frame));
  const local = frameRotation.invert().multiply(anchor);
  const deg = THREE.MathUtils.radToDeg(2 * Math.atan2(local.z, local.w)) % 360;
  return deg > 180 ? deg - 360 : deg <= -180 ? deg + 360 : deg;
}

/** The foot's place read off the anchor's position `anchor` (in the lifted frame) in the half's `frame`. */
export function footPlaceOf(frame: THREE.Matrix4, anchor: THREE.Vector3): FootPlane {
  const local = anchor.clone().applyMatrix4(frame.clone().invert());
  return { x: round2(local.x), y: round2(local.y) };
}
