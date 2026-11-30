/**
 * One finger row on its solved reach curve: the seat-placement datum (`halfCompressionReferenceHeight`), the home
 * seat, and `evaluateFingerRow`, which lands a row a seat chord from the previous one and returns its pose in the
 * home key's frame.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { FingerChainInput, FingerReachCurve, FingerRowAnchor, FingerRowPose } from './handKinematics.types';
import { forwardKinematicsAt } from './handKinematics.fingerChain';
import type { SwitchType, KeycapProfile } from '@/types/keyboardTypes';
import { getKeycapProfileHeight, getSwitchTravel, getSwitchStemOffset } from '@/data/switchGeometry.figures';

/**
 * Height of the keycap top above the switch seat at half compression travel.
 * Row-tilt geometry reference height only (not the full-compression height).
 *
 * `hRef = switchStemOffset + keycapProfileHeight - switchTravel / 2`
 *
 * The three figures come from `validation/types.ts` (`getSwitchStemOffset`,
 * `getKeycapProfileHeight`, `getSwitchTravel`); their sources are noted there.
 *
 * `hRef` is the SEAT-PLACEMENT datum (`evaluateFingerRow`'s
 * `seat = tip - hRef * normal`) and nothing else -- the cap-body clearance
 * geometry is a rest-height question and does not use it.
 */
export function halfCompressionReferenceHeight(
  switchType: SwitchType,
  keycapProfile: KeycapProfile
): number {
  return (
    getSwitchStemOffset(switchType) +
    getKeycapProfileHeight(keycapProfile) -
    getSwitchTravel(switchType) / 2
  );
}

/**
 * `halfCompressionReferenceHeight` at the app's default switch and profile
 * (MX, XDA; `initialKeyboardState.ts`), 14.8 mm. A caller with the board's own
 * switch and profile calls the function.
 */
export const HREF_DEFAULT_MM = halfCompressionReferenceHeight('MX', 'XDA');

/** Bisection depth of the exact chord solve: resolves `s` to 2^-30 of its range. */
const CHORD_SOLVE_ITERATIONS = 30;

function chainOf(curve: FingerReachCurve): FingerChainInput {
  return {
    finger: curve.finger,
    segments: curve.segments,
    rom: curve.rom,
  };
}

/** This curve's home-row seat: the datum every row's `dz`/`dy` is expressed
 * against, and the default anchor of a seat-chord step. */
export function homeSeatOf(curve: FingerReachCurve, hRef: number): [number, number] {
  return [
    curve.restTip[0] - curve.restNormal[0] * hRef,
    curve.restTip[1] - curve.restNormal[1] * hRef,
  ];
}

/**
 * One posture on the comfort path, the anatomy's own pitch and seat. Row-to-row
 * clearance comes from the seat chord (`boardWellPose.rows.ts`,
 * `solveClearanceSeatChordMm`), never from turning a posture.
 */
interface RowPosture {
  pitchRad: number;
  seat: [number, number];
}

/**
 * Each curve's postures as read, by `hRef` and `s`: every row step's chord solve bisects from its anchor to the same
 * boundary, so the steps from one anchor read the same first postures, and every step reads its side's boundary. A
 * posture depends on nothing else, so it is read once. A curve's table goes with the curve, and is emptied when it
 * reaches `POSTURE_TABLE_LIMIT` entries.
 */
const postures = new WeakMap<FingerReachCurve, Map<number, Map<number, RowPosture>>>();
const POSTURE_TABLE_LIMIT = 20000;

function postureAt(curve: FingerReachCurve, s: number, hRef: number): RowPosture {
  let byHRef = postures.get(curve);
  if (byHRef === undefined) { byHRef = new Map(); postures.set(curve, byHRef); }
  let table = byHRef.get(hRef);
  if (table === undefined) { table = new Map(); byHRef.set(hRef, table); }
  const kept = table.get(s);
  if (kept !== undefined) return kept;
  if (table.size >= POSTURE_TABLE_LIMIT) table.clear();
  const fk = forwardKinematicsAt(s, chainOf(curve));
  const normal = fk.normal;
  const posture: RowPosture = {
    pitchRad: fk.pitchRad,
    seat: [fk.tip[0] - normal[0] * hRef, fk.tip[1] - normal[1] * hRef],
  };
  table.set(s, posture);
  return posture;
}

const chordBetween = (a: [number, number], b: [number, number]): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Exact SEAT-chord solve: the `s` between the anchor posture and
 * this side's boundary whose SEAT sits `targetChordMm` from the anchor's own
 * seat. The seat here is always the anatomy's own.
 *
 * Why the seat and not the fingertip: the seat is the switch plate's own
 * point, so holding the seat step at the board's native row pitch is what
 * keeps a column the board's own size. The fingertip lands wherever the curve
 * puts it (15-17mm per row at medium).
 *
 * The seat chord from the anchor is monotone in |s| beyond the anchor (the
 * seat trails the tip rigidly once the cap binds, and the curvature radius is
 * far larger than `hRef` where it does not), so bisection converges; a target
 * at or past the boundary's own seat chord returns the boundary.
 */
function solveSeatChordParameter(
  curve: FingerReachCurve,
  targetChordMm: number,
  isFar: boolean,
  anchor: FingerRowAnchor,
  hRef: number,
): number {
  const boundary = isFar ? curve.boundarySExt : 1;
  if (targetChordMm <= 0) return anchor.s;
  let lo = anchor.s;
  let hi = boundary;
  for (let i = 0; i < CHORD_SOLVE_ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    const seat = postureAt(curve, mid, hRef).seat;
    if (chordBetween(seat, anchor.seat) < targetChordMm) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

/**
 * Evaluates the continuous finger reach curve for ONE row STEP.
 *
 * @param curve The solved reach curve for a finger.
 * @param stepChordMm Signed SEAT chord from the anchor row: positive = far
 *   (extension), negative = near (flexion). The row lands where
 *   `|seat(s) - anchor.seat|` EQUALS this distance; a seat step is only
 *   meaningful against the previous seat.
 * @param opts.anchor The row this step is measured from (`FingerRowAnchor`) --
 *   defaults to the home row, which is what a column's first step past home
 *   passes.
 * @param opts.hRef Seat-placement datum: the seat sits `hRef` below the
 *   fingertip along the key normal. Neighbour clearance is bought by the seat
 *   chord the caller asks for, never by rotating a key.
 * @returns The row's pose: seat displacement from the HOME key's seat in the
 *   home key's frame (`dz` normal to the home key, `dy` along the column) --
 *   unchanged in meaning and frame, whatever the step was anchored on --
 *   plus the pitch delta, `s`, boundary state, and this row's own seat/pitch
 *   for the next step's anchor.
 */
export function evaluateFingerRow(
  curve: FingerReachCurve,
  stepChordMm: number,
  opts: {
    hRef: number;
    anchor?: FingerRowAnchor;
  }
): FingerRowPose {
  const { hRef } = opts;
  const anchor: FingerRowAnchor = opts.anchor ?? {
    seat: homeSeatOf(curve, hRef),
    pitchRad: curve.restPitchRad,
    s: 0,
  };

  // stepChordMm > 0 (far) corresponds to extension (s < 0).
  // stepChordMm < 0 (near) corresponds to flexion (s > 0).
  const isFar = stepChordMm > 0;
  const targetChordMm = Math.abs(stepChordMm);

  const boundary = isFar ? curve.boundarySExt : 1;
  const boundaryPosture = postureAt(curve, boundary, hRef);
  const boundarySeatChordMm = chordBetween(boundaryPosture.seat, anchor.seat);

  let s: number;
  let beyondComfort: boolean;
  let pitchRad: number;
  let seat: [number, number];

  if (targetChordMm > boundarySeatChordMm) {
    // The curve itself is exhausted on this side before the step is met.
    //
    // Far: the clamp-and-ramp -- tilt CLAMPS at the
    // boundary normal, position RAMPS along the boundary tangent. Its trigger
    // is geometric (the anatomy runs out), because the quantity being placed
    // is a seat chord from the previous row, not a fingertip chord from
    // home. The ramp distance is solved, not assumed:
    // with the normal frozen the seat translates rigidly with the tip, so
    // `|boundarySeat + e * tangent - anchorSeat| = target` is a quadratic in
    // the ramp length `e`, whose positive root puts the seat exactly on its
    // step (a plain `target - boundarySeatChord` would only be right if the
    // tangent pointed straight away from the anchor seat).
    //
    // Near: flexion has no anatomical hard stop worth ramping past (running
    // out there is a board-data problem, never a kinematics case), so the
    // row clamps at s = +1.
    s = isFar ? -targetChordMm / Math.max(5, curve.reachExtensionMm) : boundary;
    beyondComfort = true;
    pitchRad = boundaryPosture.pitchRad;
    if (isFar) {
      const v: [number, number] = [
        boundaryPosture.seat[0] - anchor.seat[0],
        boundaryPosture.seat[1] - anchor.seat[1],
      ];
      const t = curve.boundaryTangentExt;
      const vt = v[0] * t[0] + v[1] * t[1];
      const e = -vt + Math.sqrt(Math.max(0, vt * vt - (v[0] * v[0] + v[1] * v[1]) + targetChordMm * targetChordMm));
      seat = [boundaryPosture.seat[0] + e * t[0], boundaryPosture.seat[1] + e * t[1]];
    } else {
      seat = boundaryPosture.seat;
    }
  } else {
    s = solveSeatChordParameter(curve, targetChordMm, isFar, anchor, hRef);
    const posture = postureAt(curve, s, hRef);
    beyondComfort = isFar ? s <= curve.boundarySExt : s >= 1;
    pitchRad = posture.pitchRad;
    seat = posture.seat;
  }

  // Seat displacement from the HOME key's seat, rotated into the home key's
  // frame (by -restPitch): `dz` normal to the home key, `dy` along the column
  // (the loaded-board well applies `dy` as the row's Y, with the board's
  // native row Y only ever the distance INPUT).
  const seatHome = homeSeatOf(curve, hRef);
  const diffY = seat[0] - seatHome[0];
  const diffZ = seat[1] - seatHome[1];
  const dz = diffY * Math.sin(curve.restPitchRad) + diffZ * Math.cos(curve.restPitchRad);
  const dy = diffY * Math.cos(curve.restPitchRad) - diffZ * Math.sin(curve.restPitchRad);

  const dPitchDeg = -(pitchRad - curve.restPitchRad) * (180 / Math.PI);

  return {
    dz,
    dy,
    dPitchDeg,
    s,
    beyondComfort,
    seat,
    pitchRad,
  };
}
