/**
 * partSeatMirror -- a part's seat mirrored to the other half: the one rule the seat reader (`mountToWall.seat.ts`: a `both`
 * seat is the left half's, read mirrored on the right) and the board-halves rewrite (`boardHalves.ts`) both take.
 *
 * Pure, with relative imports only: the board write endpoint (node side) imports it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillPartPlanSeat, LykillPartSeat, LykillPartWallSeat, LykillStampPose } from '../types/lykillBoard';

/** Whether a seat is held relative to its wall; else it is a pose. */
export const isWallSeat = (seat: LykillPartSeat): seat is LykillPartWallSeat => 'wall' in seat;

/** A tilt as a seat stores it: left out at 0. */
export const tiltFields = (pitchDeg: number | undefined, rollDeg: number | undefined): { pitchDeg?: number; rollDeg?: number } => ({
  ...(pitchDeg && Math.abs(pitchDeg) > 1e-9 ? { pitchDeg } : {}),
  ...(rollDeg && Math.abs(rollDeg) > 1e-9 ? { rollDeg } : {}),
});

/** A seat on its wall's push out past the wall's outer face (negative: set in short of it) as a seat stores it: left out
 * at flush. */
export const proudFields = (proudMm: number | undefined): { proudMm?: number } =>
  (proudMm && Math.abs(proudMm) > 1e-9 ? { proudMm } : {});

/** The anchor a seat was measured from (`LykillStampPose`) mirrored to the other half: reflected in the half's x, its
 * place's x and its turn about y and z negated. */
export const mirrorAnchorStamp = (stamp: LykillStampPose): LykillStampPose => ({
  position: [-stamp.position[0], stamp.position[1], stamp.position[2]],
  rotationDeg: [stamp.rotationDeg[0], -stamp.rotationDeg[1], -stamp.rotationDeg[2]],
});

/** A pose's anchor (`LykillPartPlanSeat.anchor`) mirrored, as a seat stores it: left out where it has none (a pose held
 * in the half's own frame). */
const mirroredAnchorFields = (anchor: LykillStampPose | undefined): { anchor?: LykillStampPose } =>
  (anchor ? { anchor: mirrorAnchorStamp(anchor) } : {});

/** A pose mirrored to the other half: x, yaw and roll negated, its anchor mirrored. */
export const mirrorPlanSeat = (seat: LykillPartPlanSeat): LykillPartPlanSeat => ({
  x: -seat.x, y: seat.y, z: seat.z, yawDeg: -seat.yawDeg, ...tiltFields(seat.pitchDeg, -(seat.rollDeg ?? 0)),
  ...mirroredAnchorFields(seat.anchor),
});

/** A seat mirrored to the other half: a pose by `mirrorPlanSeat`; a wall seat's turn and roll negated and its anchor
 * mirrored (the wall, the place along it, the gap, the height, the level hold and the push out are the same on both
 * halves: each half reads its place along its own wall from its own anchor). */
export const mirrorPartSeat = (seat: LykillPartSeat): LykillPartSeat => (isWallSeat(seat)
  ? {
    wall: seat.wall, alongMm: seat.alongMm, gapMm: seat.gapMm, turnDeg: -seat.turnDeg, heightMm: seat.heightMm,
    ...tiltFields(seat.pitchDeg, -(seat.rollDeg ?? 0)), ...(seat.level ? { level: true as const } : {}), ...proudFields(seat.proudMm),
    anchor: mirrorAnchorStamp(seat.anchor),
  }
  : mirrorPlanSeat(seat));
