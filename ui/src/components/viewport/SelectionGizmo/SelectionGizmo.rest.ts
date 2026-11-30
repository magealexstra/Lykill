/**
 * SelectionGizmo.rest.ts -- the gizmo's target for the WRIST REST: the foot's plane target (`SelectionGizmo.foot.ts`) on
 * the desk's plane, with a turn. The anchor stands on the rest's pivot, the middle of its back edge as the pose
 * puts it, at the floor the rest stands on, in the half's desk frame (the frame the rest is drawn in, flush with the desk
 * whatever the tenting). The move handles slide it along the case's front (X) and toward or away from the user (Y);
 * the turn handle turns it about the vertical through its pivot. `restPoseOf` reads a place the gizmo reports back as
 * the board's stored pose: the one pose of the pair, the right half's figures mirrored (`wristRestPoseFor`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WristRestPose } from '@/types/keyboardTypes.wristRest';
import { WRIST_REST_NO_POSE, wristRestPoseFor } from '../CaseMeshRenderer/WristRestPlan';
import type { WristRestPlace } from '../CaseMeshRenderer/WristRestPivot';
import type { FootPlane } from './SelectionGizmo.foot';

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** The place the rest of `side` stands at with the board's `stored` pose (none: no pose): the pivot as posed, and the
 * turn, in the half's frame. Y is toward the user (the half's -Y), so an offset toward the user lowers it. */
export function restPlaneOf(side: 'left' | 'right', place: WristRestPlace, stored: WristRestPose | undefined): FootPlane {
  const pose = wristRestPoseFor(side, stored ?? WRIST_REST_NO_POSE);
  return { x: place.x + pose.offsetXMm, y: place.y - pose.offsetYMm, yawDeg: pose.angleDeg };
}

/** The board's stored pose a place `at` of the rest of `side` makes; a place with no turn keeps the pose's own turn. */
export function restPoseOf(side: 'left' | 'right', place: WristRestPlace, at: FootPlane, stored: WristRestPose | undefined): WristRestPose {
  const own = wristRestPoseFor(side, stored ?? WRIST_REST_NO_POSE);
  return wristRestPoseFor(side, {
    angleDeg: round2(at.yawDeg ?? own.angleDeg),
    offsetXMm: round2(at.x - place.x),
    offsetYMm: round2(place.y - at.y),
  });
}
