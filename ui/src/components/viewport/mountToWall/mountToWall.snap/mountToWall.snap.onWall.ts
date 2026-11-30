/**
 * mountToWall.snap.onWall -- a seat on its wall: whether a seat is one, its pose (square, pushed out, tilted, held inside
 * the outer face), and the turns and squares read back from a pose.
 *
 * The public API is re-exported from `index.ts`.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat, LykillPartSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import type { WallFace } from '@/data/wallParts';
import { type WallTris } from '../mountToWall.rays';
import { isWallSeat, movedSeat, proudFields, seatTurnOf, tiltFields } from '../mountToWall.seat';
import { resolveWallSeat } from '../mountToWall.wallSeat';
import { anchorFieldOf } from '../mountToWall.anchor';
import { type MountHand, type WallRegion, type SeatBoxMm } from '../mountToWall.types';
import { readWallAt, squaredSeat } from './mountToWall.snap.read';
import { attachFaceOf, planDirectionOf } from './mountToWall.snap.surface';

/** A seat field this near its snapped value is that value (a micron, a thousandth of a degree). */
export const SEAT_TOL = 1e-3;

/** Whether `seat` is a seat on its wall (see the header): a wall seat at the part's distance. */
export function isOnWallSeat(seat: LykillPartSeat | null, face: WallFace | null): boolean {
  return !!seat && !!face && isWallSeat(seat) && Math.abs(seat.gapMm + face.intoMm) < SEAT_TOL;
}

/** Whether `seat` is a snapped part's (see the header): a seat on its wall, square to it (no turn, no pitch). */
export function isSnappedWallSeat(seat: LykillPartSeat | null, face: WallFace | null): boolean {
  return !!seat && isWallSeat(seat) && isOnWallSeat(seat, face) && Math.abs(seat.turnDeg) < SEAT_TOL && Math.abs(seat.pitchDeg ?? 0) < SEAT_TOL;
}

/** Whether the wall seat `read` (a pose read against its wall) is where the part stands ON its wall: its end's point at
 * the part's own distance, or past it into the wall (`face.intoMm`). A part short of that stands off its wall. */
export function isOnWallRead(read: LykillPartWallSeat, face: WallFace): boolean {
  return read.gapMm <= -face.intoMm + SEAT_TOL;
}

/** A seat on its wall with no tilt: the square it is turned from (its place, its level hold, its push out). */
export const untiltedOf = (seat: LykillPartWallSeat): LykillPartWallSeat => ({
  wall: seat.wall, alongMm: seat.alongMm, gapMm: seat.gapMm, turnDeg: 0, heightMm: seat.heightMm, ...(seat.level ? { level: true as const } : {}),
  ...proudFields(seat.proudMm), ...anchorFieldOf(seat),
});

/** `seat` moved `byMm` along its face's axis (out past the wall's face positive; see the header). */
export function pushedOut(seat: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number, byMm: number): LykillPartPlanSeat {
  if (!byMm) return seat;
  const f = attachFaceOf(seat, box, datumZ);
  return movedSeat(seat, datumZ, f.centre, f.centre.clone().addScaledVector(f.axis, byMm), new THREE.Quaternion());
}

/** `square` (a seat squared on its wall) pushed out LEVEL by `byMm` (see the header): along its axis's plan direction,
 * so the push never changes the part's height and the wall stays read at the height the part stands at; a part
 * standing on end, along its axis. */
function pushedLevel(square: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number, byMm: number): LykillPartPlanSeat {
  if (!byMm) return square;
  const f = attachFaceOf(square, box, datumZ);
  const out = planDirectionOf(f.axis) ?? f.axis;
  return movedSeat(square, datumZ, f.centre, f.centre.clone().addScaledVector(out, byMm), new THREE.Quaternion());
}

/** A seat on its wall's tilt off its square, a turn in the part's own axes (see the header). */
const tiltOf = (seat: LykillPartWallSeat): THREE.Quaternion =>
  seatTurnOf({ x: 0, y: 0, z: 0, yawDeg: seat.turnDeg, pitchDeg: seat.pitchDeg, rollDeg: seat.rollDeg });

/** The squared pose `square` turned about its seat point by `seat`'s tilt (see the header). */
function tiltedOn(square: LykillPartPlanSeat, seat: LykillPartWallSeat, box: SeatBoxMm, datumZ: number): LykillPartPlanSeat {
  if (!seat.turnDeg && !seat.pitchDeg && !seat.rollDeg) return square;
  const s = seatTurnOf(square);
  const centre = attachFaceOf(square, box, datumZ).centre;
  return movedSeat(square, datumZ, centre, centre, s.clone().multiply(tiltOf(seat)).multiply(s.invert()));
}

/** `plan`, the place of a seat on its wall resolved with no tilt on `region`, squared to the wall at its face (leaning
 * with it, or `level`), pushed out by its `proudMm` and turned by its tilt (see the header); `null` where its face meets
 * no wall. */
export function stoodOnWall(
  region: WallRegion, tris: WallTris, plan: LykillPartPlanSeat, seat: LykillPartWallSeat, box: SeatBoxMm, datumZ: number, face: WallFace,
): LykillPartPlanSeat | null {
  const square = squaredSeat(tris, plan, box, datumZ, face, seat.level === true);
  const stood = square ? tiltedOn(pushedLevel(square, box, datumZ, seat.proudMm ?? 0), seat, box, datumZ) : null;
  return stood && face.embedMm !== undefined ? heldInsideOuterFace(region, tris, stood, box, datumZ) : stood;
}

/** A face SET INTO its wall on `pose`, drawn back along its axis wherever a push or a tilt carried it past the wall's
 * outer face at any ray that starts inside `region` (see the header): it is never through the outside. */
function heldInsideOuterFace(region: WallRegion, tris: WallTris, pose: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number): LykillPartPlanSeat {
  const reading = readWallAt(tris, pose, box, datumZ, null, region);
  return reading && reading.embed.outerMm < 0 ? pushedOut(pose, box, datumZ, reading.embed.outerMm) : pose;
}

/** THE POSE OF A SEAT ON ITS WALL (see the header) on `region` and `tris`; `null` where its place or its wall does
 * not hold it. */
export function onWallPose(
  region: WallRegion, tris: WallTris, seat: LykillPartWallSeat, box: SeatBoxMm, datumZ: number, face: WallFace, hand: MountHand,
): LykillPartPlanSeat | null {
  const plan = resolveWallSeat(region, untiltedOf(seat), box, hand);
  return plan ? stoodOnWall(region, tris, plan, seat, box, datumZ, face) : null;
}

/**
 * A seat on its wall's relative tilt for a part standing on `pose`, read against `square` (the seat's place squared with
 * no tilt): the turn that takes the square to the pose, in the part's own axes, as the seat's turn, pitch and roll
 * (`turnedOnWall`, from the square). So a pose stored as a seat on its wall stands back where it stood.
 */
export function tiltOffSquare(seat: LykillPartWallSeat, square: LykillPartPlanSeat, pose: LykillPartPlanSeat): LykillPartWallSeat {
  const to = seatTurnOf(pose).multiply(seatTurnOf(square).invert());
  return turnedOnWall(untiltedOf(seat), square, to);
}

/** A seat on its wall after its part, standing on `pose`, is turned by `turn` (the half's frame) about its seat point:
 * the same place, the turn added to its tilt (see the header). */
function turnedOnWall(seat: LykillPartWallSeat, pose: LykillPartPlanSeat, turn: THREE.Quaternion): LykillPartWallSeat {
  const now = seatTurnOf(pose);
  const tilt = tiltOf(seat).multiply(now.clone().invert()).multiply(turn).multiply(now);
  const e = new THREE.Euler().setFromQuaternion(tilt, 'ZXY');
  const deg = THREE.MathUtils.radToDeg;
  const turnDeg = Math.abs(e.z) > 1e-9 ? deg(e.z) : 0;
  return { ...untiltedOf(seat), turnDeg, ...tiltFields(deg(e.x), deg(e.y)) };
}

/** THE SQUARE a seat on its wall is pushed out of and turned from (its place squared to its wall at its face, leaning
 * with it or held level, no push and no tilt; see the header): the squared pose, its seat point there, and the
 * direction its push runs (`pushedLevel`: the wall's normal there laid level, out of the case). The part's seat point
 * stands at `centre + out * proudMm` whatever its tilt, so a drag reads a moved pose back as a seat on its wall against
 * this square (`mountToWall.move.ts`). `null` where its place or its wall does not hold it, or its axis stands upright. */
export function wallSquareOf(
  region: WallRegion, tris: WallTris, seat: LykillPartWallSeat, box: SeatBoxMm, datumZ: number, face: WallFace, hand: MountHand,
): { pose: LykillPartPlanSeat; centre: THREE.Vector3; out: THREE.Vector3 } | null {
  const plan = resolveWallSeat(region, untiltedOf(seat), box, hand);
  const square = plan ? squaredSeat(tris, plan, box, datumZ, face, seat.level === true) : null;
  if (!square) return null;
  const f = attachFaceOf(square, box, datumZ);
  const out = planDirectionOf(f.axis);
  return out ? { pose: square, centre: f.centre, out } : null;
}
