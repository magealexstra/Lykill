/**
 * mountToWall.snap.snapped -- the snapped seat (Snap to Surface's and the Alt drop's): the wall a part faces and the
 * seat that stands it square on that wall.
 *
 * The public API is re-exported from `index.ts`.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import type { WallFace } from '@/data/wallParts';
import { type WallTris } from '../mountToWall.rays';
import { mountPoseOf, seatTurnOf, tiltFields } from '../mountToWall.seat';
import { readWallSeat, regionAnchorField, wallFacedBy, type FacedWall } from '../mountToWall.wallSeat';
import { anchorFieldOf } from '../mountToWall.anchor';
import { type MountHand, type WallRegion, type SeatBoxMm } from '../mountToWall.types';
import { SEAT_TOL, onWallPose } from './mountToWall.snap.onWall';
import { attachCentreOf } from './mountToWall.snap.surface';

/** A snapped seat's place is read and corrected by its square this many times at most. */
const SNAPPED_READS = 4;

/** `pose` laid flat about its seat point, its turn about its axis kept as its roll; `null` for a part standing on end. */
function flatAboutSeatPoint(pose: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number): LykillPartPlanSeat | null {
  const turn = seatTurnOf(pose);
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
  const level = new THREE.Vector3(axis.x, axis.y, 0);
  if (level.lengthSq() < 1e-12) return null;
  level.normalize();
  const flatTurn = new THREE.Quaternion().setFromUnitVectors(axis, level).multiply(turn);
  const e = new THREE.Euler().setFromQuaternion(flatTurn, 'ZXY');
  const flat: LykillPartPlanSeat = { x: 0, y: 0, z: 0, yawDeg: THREE.MathUtils.radToDeg(Math.atan2(-level.x, level.y)), rollDeg: THREE.MathUtils.radToDeg(e.y) };
  // The seat's place where the flat part's seat point stands on the posed one's.
  const centre = attachCentreOf(mountPoseOf(pose, box, datumZ), box);
  const offset = attachCentreOf(mountPoseOf(flat, box, datumZ), box).sub(new THREE.Vector3(0, 0, datumZ));
  return { ...flat, x: centre.x - offset.x, y: centre.y - offset.y, z: centre.z - offset.z - datumZ };
}

/**
 * THE SNAPPED SEAT (see the header) of a part standing on `pose`, on `region` (the region inside the walls the part's
 * engine built, with its walls' corners) and `tris` (those walls): the part laid flat about its seat point, read against `wall` (or the nearest
 * wall where `null`), its gap set to the part's distance and its turn to square, its roll kept, its place and height
 * corrected until the seat stands the part at the place along its wall and the height where it stood. `null` where no
 * wall holds the flat part, or the seat does not resolve and square on these walls.
 */
export function snappedWallSeat(
  region: WallRegion, tris: WallTris, pose: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number, face: WallFace, hand: MountHand,
  wall: LykillPartWallSeat['wall'] | null,
): LykillPartWallSeat | null {
  const flat = flatAboutSeatPoint(pose, box, datumZ);
  const read = flat ? readWallSeat(region, flat, box, hand, wall) : null;
  return read ? snappedAtPlace(region, tris, read, box, datumZ, face, hand) : null;
}

/** THE SNAPPED SEAT standing the squared part at `place` (its wall, the place along it, the height, the roll): the seat
 * at the part's distance, square, its place and height corrected by what the square moves them (see the header). */
function snappedAtPlace(
  region: WallRegion, tris: WallTris, place: LykillPartWallSeat, box: SeatBoxMm, datumZ: number, face: WallFace, hand: MountHand,
): LykillPartWallSeat | null {
  let seat: LykillPartWallSeat = {
    wall: place.wall, alongMm: place.alongMm, gapMm: -face.intoMm, turnDeg: 0, heightMm: place.heightMm, ...tiltFields(undefined, place.rollDeg),
    ...anchorFieldOf(place),
  };
  for (let pass = 0; pass < SNAPPED_READS; pass++) {
    const stood = onWallPose(region, tris, seat, box, datumZ, face, hand);
    const flatStood = stood ? flatAboutSeatPoint(stood, box, datumZ) : null;
    const back = flatStood ? readWallSeat(region, flatStood, box, hand, seat.wall) : null;
    if (!back) return null;
    const alongOff = place.alongMm - back.alongMm, heightOff = place.heightMm - back.heightMm;
    if (Math.abs(alongOff) < SEAT_TOL && Math.abs(heightOff) < SEAT_TOL) return seat;
    seat = { ...seat, alongMm: seat.alongMm + alongOff, heightMm: seat.heightMm + heightOff };
  }
  return onWallPose(region, tris, seat, box, datumZ, face, hand) ? seat : null;
}

/** The wall other than its own (`own`) a part standing on `pose` faces (`wallFacedBy`, its pose laid flat about its
 * seat point); `null` where it faces its own wall, for a part standing on end, or where no wall reads. */
export function facedWallOf(
  region: WallRegion, pose: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number, hand: MountHand, own: LykillPartWallSeat['wall'] | null,
): FacedWall | null {
  const flat = flatAboutSeatPoint(pose, box, datumZ);
  return flat ? wallFacedBy(region, flat, box, hand, own) : null;
}

/**
 * THE SNAPPED SEAT ON THE WALL A PART FACES (see the header) of a part standing on `pose`, `faced` its faced wall and
 * the place on it (`facedWallOf`): square to that wall at that place, at the height it stood at, its roll kept; where
 * the seat there does not resolve and square, at the place of that wall nearest the part (`snappedWallSeat` on that
 * wall). `null` where neither holds on these walls.
 */
export function snappedFacingSeat(
  region: WallRegion, tris: WallTris, pose: LykillPartPlanSeat, faced: FacedWall, box: SeatBoxMm, datumZ: number, face: WallFace, hand: MountHand,
): LykillPartWallSeat | null {
  const flat = flatAboutSeatPoint(pose, box, datumZ);
  if (!flat) return null;
  const at = snappedAtPlace(region, tris, {
    wall: faced.wall, alongMm: faced.alongMm, gapMm: -face.intoMm, turnDeg: 0, heightMm: flat.z, ...tiltFields(undefined, flat.rollDeg),
    ...regionAnchorField(region),
  }, box, datumZ, face, hand);
  return at ?? snappedWallSeat(region, tris, pose, box, datumZ, face, hand, faced.wall);
}
