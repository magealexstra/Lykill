/**
 * mountToWall.seat.ts -- the seat of a part on a wall (the MCU's, the TRRS's): the file's and
 * the project's seats resolved for a half, a move written by the edit scope, and the pose a seat gives the mount (and
 * the part on it) in the half's own frame.
 *
 * THE POSE: THE FLAT STANCE. The mount's seated frame (`data/wallParts.ts`): the
 * back plate's outer face at `box.min.y`, the rails on +y, the part's width along x and its length along z, the end that
 * faces the wall (the MCU's port end, the TRRS's jack face) at the low-z end. On its
 * seat the mount lies FLAT: the back plate parallel to the floor (the mount's +y up, the board face up), at yaw 0 its
 * port end toward the back wall (the mount's -z to +y, the top of the plan) and its x along +x. Its height is its y
 * extent. That turn is its own mirror as a rigid part (the mount mirrored in its own x and in the half's x is the same
 * turn), so both halves take it, a right half's seat mirrored (x, yaw and roll negated) with no mirrored solid. The
 * seat's (x, y) is THE SEAT POINT in plan (`seatBoxOf`, `mountToWall.box.ts`), its `z` the mount's bottom over the
 * floor datum (the baseplate's top). A part with no mount stands the same way on its own outline, its board's underside
 * on the seat.
 *
 * THE SEAT POINT IS THE MOUNT'S MIDDLE: a mount carries its seat at the middle of its end face across its width, at
 * the height of its first opening (its folder's `part.mount.openings`: the MCU's USB-C window, the TRRS's jack bore;
 * a mount that declares none, the end face's middle height); a part with no mount at the middle of its own outline. One point
 * every reader takes: the pose, the seat relative to its wall and the landing (`mountToWall.wallSeat/`), the snap
 * and the move's pivot (`mountToWall.snap/`), the seat the stores hold (`mountToWall.standing.ts`). Mirrored to the
 * other half, the point mirrors with the seat, so THE TWO HALVES' MOUNTS LINE UP AS A WHOLE: a port off its mount's
 * middle (the Lemon's USB-C) stands at the mirror of the mount's place, never the mount at the mirror of the port's.
 *
 * THE SPAN: the mount is the same solid on both halves (not mirrored), so a parent box off its mount's middle has its
 * longer side outboard on one half and inboard on the other. A part on BOTH halves under one seat (`spannedOnHalf`:
 * the `both` seat, or none, so it lands on each; a room read only, never where the part lands) has its room read over its span (`spanBoxOf`,
 * `mountToWall.box.ts` `roomBoxOf`): the box and its mirror about the seat point's line, so both halves ask the same of
 * both halves. Its cut and its union stay its body's own (a mirror is not printed). A half's own seat reads the box
 * alone.
 *
 * A SEAT IS PER ENGINE: the flat board and the welled board are built apart, their walls stand elsewhere, so a part has a
 * seat for each (the file's `seat.flat` and `seat.welled`, the project's entries under each engine). Everything below
 * works on the seats of ONE engine, the one that builds the half; a part with none for that engine lands as an added part
 * does, and never takes the other engine's seat as a start.
 *
 * A HALF STANDS ON ITS OWN: a half with no seat of its own (`seatForHalf`: its entry, else `both`, else none) lands the
 * part itself, on its own walls, and keeps what its own engine answered; it never takes the other half's landing, and an
 * edit on one half never moves the other's part. The two halves of a board that differ can land the
 * same part at different places; a seat written for Both is what makes them mirror.
 *
 * THE TILT (no degree of freedom is hidden): the turn is yaw about the up axis, then pitch about the
 * half's x axis as yawed (positive lifts the port end), then roll about the mount's own length (`seatTurnOf`), all
 * about the seat's point. A move (the gizmo's, the DOF card's) turns the pose about a pivot in the half's axes
 * (`movedSeat`): the seat point as posed (`mountToWall.snap/`).
 *
 * TWO FORMS: a seat is held relative to its wall (`LykillPartWallSeat`) or as a pose (`LykillPartPlanSeat`); the rule turns the first into the second on the walls as built (`mountToWall.wallSeat/`, and
 * `mountToWall.snap/` for a snapped part).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartEngine, LykillPartPlanSeat, LykillPartSeat, LykillPartSeats } from '@/types/lykillBoard';
import type { MountHand, SeatBoxMm } from './mountToWall.types';
import { mountFaceSign, type WallPartOption } from '@/data/wallParts';
import { SEAT_KEYS, type PartHalves, type PartSeatOverrides, type SeatKey } from '@/types/keyboardTypes.partSeat';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import type { FitSeat } from '@/stores/partFitStore';
/** The engine a PCB board's parts are seated for: a PCB board is built by the flat engine alone, whose seat is the
 * board's own (`LykillPartRecord.seat.flat`). */
export const PCB_SEAT_ENGINE = 'flat' as const satisfies LykillPartEngine;

/** The seats as they stand (`mergedPartSeats`): the file's and the project's, each a wall seat or a pose. */
export type PartSeatsNow = { [K in SeatKey]?: LykillPartSeat };

// The seat forms and the mirror rule live in `data/partSeatMirror.ts` (pure, the board write endpoint reads it too); this
// module is where the mount's readers take them from.
import { isWallSeat, mirrorPartSeat, mirrorPlanSeat, proudFields, tiltFields } from '@/data/partSeatMirror';
export { isWallSeat, mirrorPlanSeat, proudFields, tiltFields };

/** Two seats the same to a micron: the same form (a wall seat or a pose; a pose measured from the half's anchor or held
 * in the half's own frame, `LykillPartPlanSeat.anchor`), every field. The anchor's stamp itself is no field of the
 * place: a seat rides the anchor as it stands. */
export function sameSeat(a: LykillPartSeat, b: LykillPartSeat): boolean {
  const near = (p: number | undefined, q: number | undefined): boolean => Math.abs((p ?? 0) - (q ?? 0)) < 1e-3;
  if (isWallSeat(a) || isWallSeat(b)) {
    return isWallSeat(a) && isWallSeat(b) && a.wall === b.wall && near(a.alongMm, b.alongMm) && near(a.gapMm, b.gapMm)
      && near(a.turnDeg, b.turnDeg) && near(a.heightMm, b.heightMm) && near(a.pitchDeg, b.pitchDeg) && near(a.rollDeg, b.rollDeg)
      && !a.level === !b.level && near(a.proudMm, b.proudMm);
  }
  if (!a.anchor !== !b.anchor) return false;
  return near(a.x, b.x) && near(a.y, b.y) && near(a.z, b.z) && near(a.yawDeg, b.yawDeg)
    && near(a.pitchDeg, b.pitchDeg) && near(a.rollDeg, b.rollDeg);
}

/** The seats as they stand: the project's over the file's, entry by entry; empty when neither has one. */
export function mergedPartSeats(file: LykillPartSeats | undefined, project: PartSeatOverrides | undefined): PartSeatsNow {
  const out: PartSeatsNow = {};
  for (const key of SEAT_KEYS) {
    const seat = project && project[key] !== undefined ? project[key] : file?.[key];
    if (seat) out[key] = seat;
  }
  return out;
}

/** Whether the board stands on one body alone (a unibody, or a half saved alone): its parts are seated under `both` only,
 * in that body's own frame. A split board (both halves) is not; nor is a list not yet read (`undefined`: a split one). */
export const hasOneBody = (bodies: readonly string[] | undefined): boolean => !(bodies && bodies.includes('left') && bodies.includes('right'));

/**
 * Whether `side`'s slot stands on a body of the board: a split board stands on both slots; a one-body board (a half alone
 * or a unibody) is its one body, which is built once in the left slot, except a right-only board's, which is the right.
 * The other slot of a one-body board stands on nothing, so no part is placed on it: a part on `both` is placed on the one
 * body, once.
 */
export const sideHasBody = (bodies: readonly string[] | undefined, side: 'left' | 'right'): boolean =>
  bodies === undefined || !hasOneBody(bodies) || side === (bodies.includes('right') ? 'right' : 'left');

/** The seat of one half: its own entry, else `both` (mirrored on the right); a one-body board (`oneBody`) reads `both`
 * only, as its body's own frame holds it, never mirrored. `null`: none, the starting spot. */
export function seatForHalf(seats: PartSeatsNow, hand: MountHand, oneBody: boolean): LykillPartSeat | null {
  if (oneBody || hand === 'center') return seats.both ?? null;
  const own = seats[hand];
  if (own) return own;
  if (!seats.both) return null;
  return hand === 'right' ? mirrorPartSeat(seats.both) : seats.both;
}

/**
 * The project's seats after a move of `hand`'s part to `seat` (in that half's frame), as the header's edit scope says:
 * Both writes `both` (in the left's frame) and clears the halves' own seats; Left or Right writes that half's own seat.
 * A one-body board (`oneBody`) writes `both`, as its body holds it.
 */
export function seatsAfterMove(
  current: PartSeatOverrides | undefined, hand: MountHand, seat: LykillPartSeat, scope: 'left' | 'both' | 'right', oneBody: boolean,
): PartSeatOverrides {
  if (oneBody || hand === 'center') return { ...current, both: seat };
  if (scope === 'both') return { both: hand === 'right' ? mirrorPartSeat(seat) : seat, left: null, right: null };
  return { ...current, [hand]: seat };
}

/**
 * A part's widths about its seat point's line: `widthMm` its span's (`spanBoxOf`: the width a wall's face is read
 * over), `faceHalfMm` its nearer side (the face it surely has on both halves), and `setbackMm`, how far the seat point
 * stands behind its wall-facing end (the seated frame's low z), mm.
 */
export function seatSpanOf(box: SeatBoxMm): { widthMm: number; faceHalfMm: number; setbackMm: number } {
  const [px, , pz] = box.pointMm;
  const near = px - box.min[0], far = box.max[0] - px;
  return { widthMm: 2 * Math.max(near, far), faceHalfMm: Math.min(near, far), setbackMm: pz - box.min[2] };
}

/** THE SPAN of `box` (the seated frame) about the seat point's line (x = `pointX`): the box with its mirror about that
 * line, as one box, its x its farther side taken on both sides of the point (see the header). */
export function spanBoxOf(box: PartBoxMm, pointX: number): PartBoxMm {
  const half = Math.max(pointX - box.min[0], box.max[0] - pointX);
  return { min: [pointX - half, box.min[1], box.min[2]], max: [pointX + half, box.max[1], box.max[2]] };
}

/** Whether a part on `halves` is read over its span on `hand`'s half (see the header): it stands on both halves of a
 * split board and the half has no seat of its own (it takes the `both` seat mirrored, or none and lands). A one-body
 * board (`oneBody`) has no other half to span. */
export const spannedOnHalf = (halves: PartHalves, seats: PartSeatsNow, hand: MountHand, oneBody: boolean): boolean =>
  !oneBody && hand !== 'center' && halves === 'both' && !seats[hand];

/** The flat stance's base turn (see the header): x to +x, y (the board face) up, z to -y (the port end to the back). */
function baseTurn(): THREE.Matrix4 {
  return new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
}

/** The point of the mount (in its own frame) that stands on the seat: the seat point over the back plate's outer face. */
const seatAnchor = (box: SeatBoxMm): THREE.Vector3 => new THREE.Vector3(box.pointMm[0], box.min[1], box.pointMm[2]);

/** A pose's turn in the half's frame: yaw about the up axis, then pitch about x, then roll about y (see the header). */
export function seatTurnOf(seat: LykillPartPlanSeat): THREE.Quaternion {
  const rad = THREE.MathUtils.degToRad;
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(seat.pitchDeg ?? 0), rad(seat.rollDeg ?? 0), rad(seat.yawDeg), 'ZXY'));
}

/**
 * A pose after a move in the half's axes (the gizmo's drag, a DOF card step): turned by `turn` about `pivotFrom` and
 * carried with the pivot to `pivotTo` (both in the half's frame, their z absolute; `datumZ` is the floor datum the
 * pose's `z` stands over). The seat's point orbits the pivot, so the mount turns in place.
 */
export function movedSeat(
  seat: LykillPartPlanSeat, datumZ: number, pivotFrom: THREE.Vector3, pivotTo: THREE.Vector3, turn: THREE.Quaternion,
): LykillPartPlanSeat {
  const at = new THREE.Vector3(seat.x, seat.y, datumZ + seat.z).sub(pivotFrom).applyQuaternion(turn).add(pivotTo);
  const e = new THREE.Euler().setFromQuaternion(turn.clone().multiply(seatTurnOf(seat)), 'ZXY');
  const deg = THREE.MathUtils.radToDeg;
  return { x: at.x, y: at.y, z: at.z - datumZ, yawDeg: deg(e.z), ...tiltFields(deg(e.x), deg(e.y)) };
}

/**
 * The mount on `seat` in the half's own frame: a point of the mount's own frame to the half's. `datumZ` is the floor
 * datum (the baseplate's top) the seat's `z` stands over. A proper rotation always (see the header).
 */
export function mountPoseOf(seat: LykillPartPlanSeat, box: SeatBoxMm, datumZ: number): THREE.Matrix4 {
  const at = new THREE.Vector3(seat.x, seat.y, datumZ + seat.z);
  const turn = new THREE.Matrix4().makeRotationFromQuaternion(seatTurnOf(seat)).multiply(baseTurn());
  const anchor = seatAnchor(box);
  return new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-anchor.x, -anchor.y, -anchor.z));
}

/**
 * An MCU's board model as its mount holds it (`modelFrame` `board`), in the mount's frame: its GLB (width x, length y with the port at +y, height z up from
 * the board's underside) stood on the mount's board seat, its width along the mount's x, its length along the mount's
 * z (the port at the low-z end) and its height along the mount's +y. Its origin stands `boardSeatXMm` across, `boardSeatYMm`
 * up and `boardSeatZMm` along the mount (the seated frame's x, y and z: the file's, turned by `mountFaceSign` on x and z).
 */
function mcuInMount(boardSeatXMm: number, boardSeatYMm: number, boardSeatZMm: number): THREE.Matrix4 {
  return new THREE.Matrix4().set(
    1, 0, 0, boardSeatXMm,
    0, 0, 1, boardSeatYMm,
    0, -1, 0, boardSeatZMm,
    0, 0, 0, 1,
  );
}

/** A mount's file frame in the seated frame: the half turn about y where its wall-facing end is at the file's high z,
 * else nothing (the part node draws the mount's GLB under it). */
export function mountFileInSeated(option: WallPartOption): THREE.Matrix4 {
  const sign = mountFaceSign(option.mount);
  return new THREE.Matrix4().makeScale(sign, 1, sign);
}

/** A part's own model as its mount holds it, in the seated frame: an MCU's board model stood on the mount's board seat
 * (`mcuInMount`), at the folder's seat (its x, y and z; a folder with no x reads 0) or at `fit`'s (Fit to Mount's session figures, in the mount's file frame, the
 * ones the part node passes while the session holds any for the part); a model already in the mount's own axes
 * (`modelFrame: 'mount'`, the TRRS breakout) raised onto the seat face and turned with its mount; a part set in its
 * socket from below (the joystick, a rotary part) raised along the mount's z till its face meets the socket's
 * (`seatFaces`) and moved across the socket's plane to centre it (`seatCentreMm`). */
export function partModelInMount(option: WallPartOption, fit?: FitSeat): THREE.Matrix4 {
  const sign = mountFaceSign(option.mount);
  const seatY = option.mount?.boardSeatYMm ?? 0;
  if (option.modelFrame !== 'mount') {
    return fit
      ? mcuInMount(sign * fit.x, fit.y, sign * fit.z)
      : mcuInMount(sign * (option.mount?.boardSeatXMm ?? 0), seatY, sign * (option.mount?.boardSeatZMm ?? 0));
  }
  const lift = option.seatFaces ? option.seatFaces.socketZMm - option.seatFaces.partZMm : 0;
  const [cx, cy] = option.seatCentreMm ?? [0, 0];
  return mountFileInSeated(option).multiply(new THREE.Matrix4().makeTranslation(cx, seatY + cy, lift));
}

/** A part's own model as the part node draws it in the seated frame (`partModelInMount`, with `fit` as it takes it): a
 * part whose components face down is turned over about its own length on its seat (the board's mid-height), standing in
 * the same room, its components toward the mount. */
export function partModelDrawnInMount(option: WallPartOption, components: 'up' | 'down', fit?: FitSeat): THREE.Matrix4 {
  const standing = partModelInMount(option, fit);
  if (components === 'up') return standing;
  const seatY = (fit?.y ?? option.mount?.boardSeatYMm ?? 0) + (option.boardHeightMm ?? 0) / 2;
  const turnOver = new THREE.Matrix4().makeTranslation(0, seatY, 0)
    .multiply(new THREE.Matrix4().makeRotationZ(Math.PI))
    .multiply(new THREE.Matrix4().makeTranslation(0, -seatY, 0));
  return turnOver.multiply(standing);
}

/** The pose of a part on `seat` in the build frame (`mirrored`: the half's own reflected in x). */
export function buildFramePoseOf(seat: Parameters<typeof mountPoseOf>[0], box: SeatBoxMm, datumZ: number, mirrored: boolean): THREE.Matrix4 {
  const half = mountPoseOf(seat, box, datumZ);
  return mirrored ? new THREE.Matrix4().makeScale(-1, 1, 1).multiply(half) : half;
}

/** The project's seats of a board's parts for one engine, by the instance's id (that engine's entry of the board's in the
 * store's `partSeatsByBoard`, `engineSeatsOf`). */
export type ProjectPartSeats = Readonly<Record<string, PartSeatOverrides>> | undefined;
