/**
 * Edge Meet: how an extended column stands beside its parent on the welled engine. Solved in the left hand's frame
 * before the tent (the tent is the generator's last step); the right hand is its mirror.
 *
 * Each extended key meets ITS OWN ROW's parent key (`edgeMeetRowPose`): posed as that key continued outward, its inner
 * cap top edge on the parent's outer one, turned about that meeting edge (the outer side up) by the least turn at which
 * the two keys' bodies do not meet, less the column's own figure (`EDGE_MEET_TRIM_DEG`), never past its side's roll cap
 * from the hand's plane (`EXTENDED_ROLL_CAP_DEG`), then slid out in plan to THE GAP (1.0 mm), or further where it
 * stands under the meet, until it clears (the tops keep their line). The extended column takes its parent's arc. A row
 * the parent column has no key in continues the parent's curve (`ColumnClearanceColumn.rowAt`). So the extended column
 * is the parent's row curve continued outward with the tilt at the seam. An unlinked extended column's own height and
 * setback then shift it as one piece, up and along board Y, its turns as met and its walk's slide solved without them;
 * its own spread is part of that slide (`fingerColumnKinematics.columnXOffsets.ts`).
 *
 * Each key of an extended column moves by an `ExtendedColumnTurn` (a rigid move from its pose as its finger's column),
 * solved in the column walk (`fingerColumnKinematics.columnXOffsets.ts`), which then slides the column out where a
 * pair still needs it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { WellPose } from '../../../types/keyboardTypes.poseStages';
import type { ExtendedColumnCode } from '@/types/keyboardTypes.anatomicalColumn';
import { PLACEMENT_TOLERANCE_MM, placementJumpMm } from './boardWellPose.rows';

type Vec3 = [number, number, number];

const DEG2RAD = Math.PI / 180;

// ---------------------------------------------------------------------------------------------------------------------
// The move Edge Meet gives a key
// ---------------------------------------------------------------------------------------------------------------------

/** Edge Meet's plan gap between the two cap top edges, mm. */
export const EDGE_MEET_GAP_MM = 1.0;

/** The furthest Edge Meet's search turns a key from its parent (the outer side straight up). A key that still meets its
 * parent there reads it as its meet, `atLimit`; the roll cap stands it lower still. */
const EDGE_MEET_TURN_LIMIT_RAD = Math.PI / 2;

/** Edge Meet's turn search: a scan in steps of this size from 0, then a bisection of the first clearing step to the
 * turn that moves the cap's outer edge `PLACEMENT_TOLERANCE_MM` (`edgeMeetRowPose`). */
const EDGE_MEET_SCAN_STEP_RAD = 2 * DEG2RAD;

/**
 * One extended key's rigid move, in the frame it was solved in: the pose turned by the quaternion `quat` about the point
 * `from` (the key's seat as its finger's column), which is then carried to `to`.
 */
export interface ExtendedColumnTurn {
  quat: [number, number, number, number];
  from: Vec3;
  to: Vec3;
}

const rotationOf = (pose: WellPose): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...pose.rotation, 'XYZ'));

const poseOf = (position: THREE.Vector3, rotation: THREE.Matrix4): WellPose => {
  const e = new THREE.Euler().setFromRotationMatrix(rotation, 'XYZ');
  return { position: [position.x, position.y, position.z], rotation: [e.x, e.y, e.z] };
};

/** A point of a key, in the key's own frame (`local`), as posed. */
export function posePoint(pose: WellPose, local: Vec3): Vec3 {
  const v = new THREE.Vector3(...local).applyMatrix4(rotationOf(pose));
  return [pose.position[0] + v.x, pose.position[1] + v.y, pose.position[2] + v.z];
}

/** A key's roll about board Y as posed: the angle of its face normal from +Z toward +X. */
function poseRollRad(pose: WellPose): number {
  const n = new THREE.Vector3(0, 0, 1).applyMatrix4(rotationOf(pose));
  return Math.atan2(n.x, n.z);
}

/** The move that takes the pose `from` onto the pose `to`. */
export function turnBetween(from: WellPose, to: WellPose): ExtendedColumnTurn {
  const q = new THREE.Quaternion().setFromRotationMatrix(rotationOf(to).multiply(rotationOf(from).invert()));
  return { quat: [q.x, q.y, q.z, q.w], from: [...from.position], to: [...to.position] };
}

/** `pose` moved by `turn`: its position turned about `from` and carried to `to`, its rotation turned with it. */
export function turnPose(pose: WellPose, turn: ExtendedColumnTurn): WellPose {
  const r = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...turn.quat));
  const v = new THREE.Vector3(
    pose.position[0] - turn.from[0], pose.position[1] - turn.from[1], pose.position[2] - turn.from[2],
  ).applyMatrix4(r);
  return poseOf(new THREE.Vector3(turn.to[0] + v.x, turn.to[1] + v.y, turn.to[2] + v.z), r.multiply(rotationOf(pose)));
}

/** `turn` carried a further `dxMm` along board X (the walk's slide). */
export function slideTurn(turn: ExtendedColumnTurn, dxMm: number): ExtendedColumnTurn {
  return { ...turn, to: [turn.to[0] + dxMm, turn.to[1], turn.to[2]] };
}

/** `turn` in a frame offset by `origin` (the clearance model's frame to the pose's: the pointer home datum). */
export function offsetTurn(turn: ExtendedColumnTurn, origin: Vec3): ExtendedColumnTurn {
  const add = (p: Vec3): Vec3 => [p[0] + origin[0], p[1] + origin[1], p[2] + origin[2]];
  return { ...turn, from: add(turn.from), to: add(turn.to) };
}

/** The cap top: its width and its height over the seat (the stack lift plus the profile's top), mm. */
export interface CapTop {
  widthMm: number;
  heightMm: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Edge Meet, per row
// ---------------------------------------------------------------------------------------------------------------------

/** The outward unit normal, in plan, of a key's cap top edge (its local Y), on the side `outward`. */
function edgePlanNormal(pose: WellPose, outward: -1 | 1): [number, number] {
  const r = rotationOf(pose);
  const along = new THREE.Vector3(0, 1, 0).applyMatrix4(r);
  const across = new THREE.Vector3(outward, 0, 0).applyMatrix4(r);
  const len = Math.hypot(along.x, along.y) || 1;
  const n: [number, number] = [along.y / len, -along.x / len];
  return n[0] * across.x + n[1] * across.y >= 0 ? n : [-n[0], -n[1]];
}

/**
 * Each side's roll cap, degrees: the most an extended key of the pinky's or the pointer's side rolls from the hand's
 * plane (`handRollRad`), read in the left hand's frame before the tent. A key the meet would roll further stands at
 * the cap and clears its parent by sliding out in plan.
 */
export const EXTENDED_ROLL_CAP_DEG: Readonly<Record<'pinky' | 'pointer', number>> = { pinky: 35, pointer: 45 };

/**
 * Each extended column's own figure, degrees: how far under the meet's least turn against its parent it stands, the
 * outer side up; it then clears its parent by sliding out in plan, as at the cap. Read against the hand-posed boards:
 * xpo held 1 to 2 degrees under the meet, xpo1 rolled back about 10 from where it stacks on xpo. A column not listed
 * takes the full meet.
 */
export const EDGE_MEET_TRIM_DEG: Readonly<Partial<Record<ExtendedColumnCode, number>>> = { xpo: 1.5, xpo1: 9 };

/** Edge Meet's slide out in plan past the gap, for a key at its cap or its trim: jumps by the overlap to this far, mm
 * (`placementJumpMm`). A key that still meets its parent there is placed there, `atLimit`. */
const EDGE_MEET_SLIDE_LIMIT_MM = 32;

/**
 * A key's roll from the hand's plane, radians, the side `outward` up positive (-1: the pinky's side on a left hand,
 * +1: the pointer's): the angle of its face normal out of the plane across the hand (board YZ), so a row's pitch reads
 * none of it. A key turned about its own along-column axis by `a` from flat reads `a`.
 */
function handRollRad(pose: WellPose, outward: -1 | 1): number {
  const n = new THREE.Vector3(0, 0, 1).applyMatrix4(rotationOf(pose));
  return -outward * Math.asin(Math.max(-1, Math.min(1, n.x)));
}

/** The least `x` in [lo, hi] at which `holds` (true at `hi`, false at `lo`), by bisection to `tolerance`. */
function bisectLeast(lo: number, hi: number, holds: (x: number) => boolean, tolerance: number): number {
  let a = lo;
  let b = hi;
  while (b - a > tolerance) {
    const mid = (a + b) / 2;
    if (holds(mid)) b = mid;
    else a = mid;
  }
  return b;
}

/**
 * One extended key placed against its row's parent key (`parent`, as placed: the parent column's key in that row, or
 * the parent's curve continued to it), on the side `outward` (-1: -X, the pinky's side on a left hand; +1: the
 * pointer's). The key is posed as the parent continued outward (its inner cap top edge on the parent's outer one), slid
 * along that edge by `alongMm` (the extended column's step back), turned about the meeting edge, its outer side up, and
 * slid out in plan until the two edges are `gapMm` apart.
 *
 * The turn: the least at which the key's body clears its parent's (`separationAt` over 0, the meet), less the column's
 * own figure `trimRad`, never past the turn at which the key's roll from the hand's plane reaches `rollCapRad`
 * (`handRollRad`), never under none. A key turned less than the meet clears its parent by sliding further out in plan,
 * at that turn and the meet's height, so the two cap tops keep their line (a wider gap at the seam, never a drop). The
 * meet and the slide close to `PLACEMENT_TOLERANCE_MM`, on the clear side. Returns the pose, the turn
 * (radians, the outer side up) and the meet's least turn; `limit` where the key meets its parent at every turn tried
 * (`'turn'`: placed at the meet's limit) or at every slide in plan tried (`'slide'`: placed at the last).
 */
export function edgeMeetRowPose(args: {
  parent: WellPose;
  outward: -1 | 1;
  cap: CapTop;
  gapMm: number;
  alongMm: number;
  trimRad: number;
  rollCapRad: number;
  /** The key's keep-out separation from its parent at a pose, mm: the key clears its parent where it is over 0. */
  separationAt: (pose: WellPose) => number;
}): { pose: WellPose; liftRad: number; meetRad: number; limit?: 'turn' | 'slide' } {
  const { parent, outward: s, cap, gapMm, alongMm, trimRad, rollCapRad, separationAt } = args;
  const r = rotationOf(parent);
  const axis = new THREE.Vector3(0, 1, 0).applyMatrix4(r);
  const pivot = new THREE.Vector3(...posePoint(parent, [s * cap.widthMm / 2, alongMm, cap.heightMm]));
  const seat = new THREE.Vector3(...posePoint(parent, [s * cap.widthMm, alongMm, 0]));
  const [nx, ny] = edgePlanNormal(parent, s);
  // The outer side lifting: a turn of -s about the edge (its local +Y); then out in plan by the gap.
  const at = (liftRad: number, planGapMm = gapMm): WellPose => {
    const q = new THREE.Quaternion().setFromAxisAngle(axis, -s * liftRad);
    const p = seat.clone().sub(pivot).applyQuaternion(q).add(pivot).add(new THREE.Vector3(nx * planGapMm, ny * planGapMm, 0));
    return poseOf(p, new THREE.Matrix4().makeRotationFromQuaternion(q).multiply(r.clone()));
  };
  const clearsAt = (pose: WellPose): boolean => separationAt(pose) > 0;
  // The meet: the least turn that clears, a scan then a bisection of the first clearing step, to the turn that moves
  // the cap's outer edge (a cap's width from the meeting edge it turns about) the placement tolerance. The turn is no
  // rigid slide, so it is halved, not jumped.
  let meet = 0;
  let turnLimit = false;
  if (!clearsAt(at(0))) {
    let lo = 0;
    let hi = -1;
    for (let a = EDGE_MEET_SCAN_STEP_RAD; a <= EDGE_MEET_TURN_LIMIT_RAD + 1e-9; a += EDGE_MEET_SCAN_STEP_RAD) {
      if (clearsAt(at(a))) { hi = a; break; }
      lo = a;
    }
    if (hi < 0) {
      meet = EDGE_MEET_TURN_LIMIT_RAD;
      turnLimit = true;
    } else {
      meet = bisectLeast(lo, hi, (a) => clearsAt(at(a)), PLACEMENT_TOLERANCE_MM / cap.widthMm);
    }
  }
  // The cap: the turn at which the key's roll from the hand's plane reaches it (none where the parent stands at it).
  const rollAt = (liftRad: number): number => handRollRad(at(liftRad), s);
  const capLift = rollAt(0) >= rollCapRad ? 0
    : rollAt(EDGE_MEET_TURN_LIMIT_RAD) <= rollCapRad ? EDGE_MEET_TURN_LIMIT_RAD
      : bisectLeast(0, EDGE_MEET_TURN_LIMIT_RAD, (a) => rollAt(a) >= rollCapRad, 1e-6);
  const lift = Math.max(0, Math.min(meet - trimRad, capLift));
  // At the full meet the key stands where the meet left it: still meeting its parent where the turn ran out.
  if (lift >= meet) return { pose: at(lift), liftRad: lift, meetRad: meet, ...(turnLimit ? { limit: 'turn' as const } : {}) };
  // Under the meet: out in plan, a rigid slide, so by jumps of the overlap (`placementJumpMm`): a value short by its
  // overlap stands at least that far under the least that clears, and the jump lands within the tolerance of it.
  const limitMm = gapMm + EDGE_MEET_SLIDE_LIMIT_MM;
  let planGapMm = gapMm;
  let separationMm = separationAt(at(lift));
  while (separationMm <= 0) {
    if (planGapMm >= limitMm) return { pose: at(lift, limitMm), liftRad: lift, meetRad: meet, limit: 'slide' };
    planGapMm = Math.min(planGapMm + placementJumpMm(-separationMm), limitMm);
    separationMm = separationAt(at(lift, planGapMm));
  }
  return { pose: at(lift, planGapMm), liftRad: lift, meetRad: meet };
}

/**
 * What the plate check prints per extended key (its `extendedTurn` stage's reading, `KeyNode.poseTrace`): its meeting
 * edge against its row's parent key (`parentKeyId`, null where the parent column has no key in the row and its curve is
 * continued), in the hand's frame before the tent. `riseMm`: the key's cap face centre over the parent's; `rollDeg`
 * and `parentRollDeg`: each one's roll about board Y, the outer side up; `handRollDeg`: the key's roll from the hand's
 * plane, the one the side's cap reads (`handRollRad`); `meetTurnDeg`: Edge Meet's least turn from the parent that
 * clears it, before the column's trim and the cap; `edgeDzMm` and `planGapMm`: the key's inner
 * cap top edge against the parent's outer one, in height and in plan, as met (before the walk, and before an unlinked
 * column's own height and setback shift it); `edgeSlideMm`: the row walk's slide along the edge; `walkSlideMm`: the
 * walk's slide (Column Gap in it); `planGapAfterMm`: the plan gap after the walk and the shift.
 */
export interface ExtendedMeetReading {
  parentKeyId: string | null;
  riseMm: number;
  rollDeg: number;
  parentRollDeg: number;
  handRollDeg: number;
  meetTurnDeg: number;
  edgeDzMm: number;
  planGapMm: number;
  /** Edge Meet's row walk: how far the key was slid along the meeting edge, away from its column's home row, to clear
   * the row before it, mm. */
  edgeSlideMm: number;
  walkSlideMm: number;
  planGapAfterMm: number;
  /** The search that ran out with the key still short, placed at the last value it tried (`EdgeMeetLimit`); null: none. */
  limit: EdgeMeetLimit | null;
}

/**
 * Which of Edge Meet's searches ran out with the key still short, the first: `'turn'`, no turn up to
 * `EDGE_MEET_TURN_LIMIT_RAD` stops the key meeting its row's parent; `'slide'`, no slide out in plan at its cap or trim
 * does; `'edgeSlide'`, no slide along the meeting edge clears the column's rows before it; `'walk'`, no slide of the
 * column clears the column before it. Each is named only where the shortfall reads at the check's 0.1 mm.
 */
export type EdgeMeetLimit = 'turn' | 'slide' | 'edgeSlide' | 'walk';

/** The meeting-edge reading of `key` against `parent` on the side `outward` (see `ExtendedMeetReading`). */
export function meetReading(
  parent: WellPose, key: WellPose, outward: -1 | 1, cap: CapTop,
): { riseMm: number; rollDeg: number; parentRollDeg: number; handRollDeg: number; edgeDzMm: number; planGapMm: number } {
  const halfW = cap.widthMm / 2;
  // The key's inner edge midpoint against the parent's outer edge at the same place along it (the key may stand
  // stepped back along the edge).
  const inner = new THREE.Vector3(...posePoint(key, [-outward * halfW, 0, cap.heightMm]));
  const outer = new THREE.Vector3(...posePoint(parent, [outward * halfW, 0, cap.heightMm]));
  const along = new THREE.Vector3(0, 1, 0).applyMatrix4(rotationOf(parent));
  outer.addScaledVector(along, inner.clone().sub(outer).dot(along));
  const [nx, ny] = edgePlanNormal(parent, outward);
  return {
    riseMm: posePoint(key, [0, 0, cap.heightMm])[2] - posePoint(parent, [0, 0, cap.heightMm])[2],
    rollDeg: (-outward * poseRollRad(key)) / DEG2RAD,
    parentRollDeg: (-outward * poseRollRad(parent)) / DEG2RAD,
    handRollDeg: handRollRad(key, outward) / DEG2RAD,
    edgeDzMm: inner.z - outer.z,
    planGapMm: (inner.x - outer.x) * nx + (inner.y - outer.y) * ny,
  };
}
