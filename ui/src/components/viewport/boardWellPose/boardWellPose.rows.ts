/**
 * The row walk of the well pose: a column's rows placed outward from its home row, one seat-chord step at a time.
 * A step is the larger of the board's own native row distance and the cap-body clearance chord, plus Row Gap. The
 * finger's arc offset turns every step by the same degrees about the row before it, the home row fixed. Each pair is
 * tested as the column's tip offset turns it about its knuckle.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { FingerReachCurve, FingerRowAnchor, FingerRowPose } from '@/data/handKinematics/handKinematics.types';
import { evaluateFingerRow, homeSeatOf } from '@/data/handKinematics/handKinematics.fingerRow';
import { CLEARANCE_SAFETY_BUFFER_MM } from '@/components/viewport/validation/types';
import { clearanceReadsShort } from '@/components/viewport/validation/clearanceReading';
import { buildKeepOutBox, keepOutSeparationMm } from './boardWellPose.bodies';
import type { KeepOutSpec, KeyBody } from './boardWellPose.bodies';
import type { ArcOffsetDeg } from '@/types/lykillSkra';
import {
  footprintGapMm, footprintOf, rowStepPlanRequiredMm, type PlanKeepOut, type PlanPoint,
} from './boardWellPose.footprint';

/**
 * Absolute floor on any row step's seat chord: the board's keycap skirt along
 * the column (its widest plane, `KeepOutSpec.capLengthMm`, from the board's
 * own keycap profile) plus the safety buffer. Two neighbouring caps cannot sit
 * closer than their widest planes allow even at a zero-degree step. The
 * board's native row pitch is usually above it, and
 * `solveClearanceSeatChordMm` returns more than either; this is the guard for
 * a board whose rows are closer together than its keycap is long.
 */
const minRowChordStepMm = (spec: Readonly<KeepOutSpec>): number => spec.capLengthMm + CLEARANCE_SAFETY_BUFFER_MM;

/**
 * How fine a placement search of the pose closes, mm: the house tolerance, the slider's smallest step and the check's
 * reading (`clearanceReading.ts`), so nothing visibly jumps while a slider drags and the chain of solves stays well
 * inside the 3D print's 0.4 mm. Every search that places a key or the thumb cluster against another body closes to
 * it (the row chord here, the column pitch and slide, Edge Meet's turn, slide and row walk, the thumb push), always
 * on the clear side, so the two axes cannot converge to different precisions and disagree about what "clears" means.
 */
export const PLACEMENT_TOLERANCE_MM = 0.1;

/**
 * A search whose move is rigid (the column pitch and slide, Edge Meet's slide in plan, the thumb push) jumps by the
 * shortfall instead of stepping: a rigid move cannot open a gap faster than it moves (the separation and the plan gap
 * change by at most the distance moved), so a jump of the worst pair's shortfall never passes the least clearing
 * value. The step is the shortfall plus this margin, and never under `PLACEMENT_TOLERANCE_MM`; the margin lands a jump
 * clear where a binding axis a little oblique to the move, or a float's width, would leave it a hair short and cost
 * one more reading. Far under the tolerance, mm.
 */
export const PLACEMENT_JUMP_MARGIN_MM = 0.01;

/** The step of a rigid search from a value short by `shortfallMm` (`PLACEMENT_JUMP_MARGIN_MM`). */
export const placementJumpMm = (shortfallMm: number): number =>
  Math.max(shortfallMm + PLACEMENT_JUMP_MARGIN_MM, PLACEMENT_TOLERANCE_MM);

/**
 * Chord growth the pairwise solve below is allowed to search and the probe ladder it brackets the answer with; the
 * bracket is then halved to `PLACEMENT_TOLERANCE_MM`.
 *
 * 16mm of growth is far past anything a real column asks for; it is a
 * guard so a pathological input cannot spin, not a budget. The probe ladder
 * doubles so the common cases -- already clear, or clear within half a
 * millimetre -- cost one or two evaluations.
 */
const CLEARANCE_CHORD_MAX_GROWTH_MM = 16;
const CLEARANCE_CHORD_PROBE_LADDER_MM: ReadonlyArray<number> = [0.5, 1, 2, 4, 8, 16];

/** How far short of a step's chord the finger's curve may stop and still be read as on the curve, mm: the curve's own
 * solve closes far under it (`evaluateFingerRow`), so a step short by more has run past the curve's end. */
const CURVE_END_SHORT_MM = 1e-3;

interface RowReachOpts {
  /** Seat-placement datum, passed to `evaluateFingerRow` as `opts.hRef`. */
  hRef: number;
  /**
   * The stack-datum lift, `@see WellParams.capDatumLiftMm` for the full
   * derivation. Every keep-out box of the chord solve is built with it.
   */
  capDatumLiftMm: number;
  /**
   * The "Row Gap (mm)" slider, `@see WellParams.rowGapMm`. Added to every
   * resolved step chord AFTER the clearance floor, in
   * `resolveRowPoseWithRunningCap`.
   */
  rowGapMm: number;
  /**
   * This column's own total roll about board Y (radians) -- the SAME value
   * `evaluateWellPose`'s column-arc block adds to `rotY` (the finger's home
   * roll; Edge Meet moves an extended key afterwards and changes no row
   * pair). Shared by both rows of a pair, so it never changes the
   * along-column (Y) clearance, but it tilts each row's cap-plane centre
   * sideways in X by an amount that depends on that row's OWN pitch
   * (`z * cos(pitch) * sin(roll)`); both keep-out boxes carry it, so the
   * pair is tested as rolled.
   */
  columnRollRad: number;
  /**
   * The keep-out spec resolved from the board's selected switch / keycap
   * profile / socket -- the same selection the column clearance model
   * receives (`keepOutSelection`).
   */
  keepOutSpec: Readonly<KeepOutSpec>;
  /**
   * The plan keep-out, the two rows' placeholder footprints held apart in plan beside the 3D test
   * (`boardWellPose.footprint.ts`): at the web minimum, or at the gap of the native step where the file puts the rows
   * closer (`rowStepPlanRequiredMm`).
   */
  planKeepOut: PlanKeepOut;
  /**
   * The column's arc offset, degrees per row (its finger's, `WellParams.fingerArcOffsetDeg`; an extended column
   * takes its finger's): every step's turn toward the hand grows by it, never below a flat step (`withArcOffset`), the steps toward
   * the typist by `near`, the steps away by `far`. 0 lays the finger's curve as it is.
   */
  arcOffsetDeg: Readonly<ArcOffsetDeg>;
  /**
   * The column's tip offset turn about its knuckle, radians (`ColumnTipMove.turnRad`, `boardWellPose.tipOffset.ts`): the
   * pose turns every row of the column by it after the walk, so each pair is tested turned (the keep-out bodies are not
   * the same at every pitch). 0: no turn.
   */
  tipTurnRad: number;
}

export interface RowPoseResult {
  /** Seat Z relative to this column's home key (mm), in the home key's frame. */
  dz: number;
  /**
   * Seat displacement ALONG the column relative to the home key (mm, + far):
   * the model's own row Y, which `evaluateWellPose` applies in place of the
   * board's native row distance.
   */
  dy: number;
  /** This row's pitch delta from its column's home key: always the anatomy's own. */
  dPitchDeg: number;
}

/**
 * The row walk's stages for the stage record, filled by `resolveRowPoseWithRunningCap` when asked
 * (the walk's own result is the last stage, `planKeepOut`).
 */
export interface RowWalkTrace {
  /** The row at the board's native row distances on the curve: every step the native step, no chord solve. */
  seat?: RowPoseResult;
  /** The row with the chord solve's 3D test alone (Row Gap in it): the plan keep-out's share left out. */
  chord?: RowPoseResult;
  /** A step of the walk to the row ran out of growth with its pair still short (`solveClearanceSeatChordMm`). */
  atLimit?: true;
}

/** A row's seat and absolute pitch in the finger's plane. */
interface RowSeatPitch {
  seat: [number, number];
  pitchRad: number;
}

/**
 * The previous row of a column walk: its seat and pitch on the finger's curve, whether it already stands past the end
 * of the curve on the side being walked, the row before it on the curve (absent at home), whose step to this row a row
 * past the end lays once more, and the row as laid with the arc offset (`placed`; absent: the curve's own).
 */
interface RowStepAnchor extends FingerRowAnchor {
  pastEnd?: boolean;
  before?: RowSeatPitch;
  placed?: RowSeatPitch;
}

/** One step of the walk: the row on the curve, and as laid with the arc offset (`placed`; absent: the curve's own). */
type RowStep = FingerRowPose & { pastEnd: boolean; placed?: RowSeatPitch };

/** A step's turn below which it is laid as a straight step along the row's own axis, rad. */
const STRAIGHT_STEP_RAD = 1e-6;

/** The walk's next anchor: the row `pose` places, with `anchor` as the row before it. */
const anchorAfter = (anchor: RowStepAnchor, pose: RowStep): RowStepAnchor => ({
  seat: pose.seat, pitchRad: pose.pitchRad, s: pose.s, pastEnd: pose.pastEnd,
  before: { seat: anchor.seat, pitchRad: anchor.pitchRad }, placed: pose.placed,
});

/** A row's seat and pitch as its pose: the seat from the home seat in the home key's frame, the pitch from home. */
function homeFrameOf(curve: FingerReachCurve, hRef: number, seat: [number, number], pitchRad: number): RowPoseResult {
  const home = homeSeatOf(curve, hRef);
  const along = seat[0] - home[0];
  const up = seat[1] - home[1];
  return {
    dz: along * Math.sin(curve.restPitchRad) + up * Math.cos(curve.restPitchRad),
    dy: along * Math.cos(curve.restPitchRad) - up * Math.sin(curve.restPitchRad),
    dPitchDeg: -(pitchRad - curve.restPitchRad) * (180 / Math.PI),
  };
}

/**
 * The arc offset laid on one step: the step as the curve places it (`onCurve`, from the anchor on the curve) moved onto
 * the row before as laid (`anchor.placed`). The seat chord is kept. The step's turn toward the hand (the pitch change
 * between the two rows, a far row tilting back and a near row forward) grows by `arcOffsetRad`, never below a flat
 * step; a step that turns away from the hand keeps its turn. The chord turns with every earlier step's added turn and
 * half its own, so the seats stay on an arc tangent to the keys and a flat column lays them in a line along the home
 * key's axis.
 */
function withArcOffset(
  curve: FingerReachCurve, anchor: RowStepAnchor, onCurve: RowStep, side: 1 | -1, arcOffsetRad: number, hRef: number,
): RowStep {
  const before = anchor.placed ?? anchor;
  const curlRad = -side * (onCurve.pitchRad - anchor.pitchRad);
  const laidCurlRad = arcOffsetRad > 0 ? curlRad + arcOffsetRad : Math.max(Math.min(curlRad, 0), curlRad + arcOffsetRad);
  const addedRad = -side * (laidCurlRad - curlRad);
  const carriedRad = before.pitchRad - anchor.pitchRad;
  // A pitch grown by an angle turns a step's direction by its negative (a step runs along the rotation by -pitch).
  const turnRad = -(carriedRad + addedRad / 2);
  const cos = Math.cos(turnRad);
  const sin = Math.sin(turnRad);
  const along = onCurve.seat[0] - anchor.seat[0];
  const up = onCurve.seat[1] - anchor.seat[1];
  const seat: [number, number] = [before.seat[0] + cos * along - sin * up, before.seat[1] + sin * along + cos * up];
  const pitchRad = onCurve.pitchRad + carriedRad + addedRad;
  return { ...onCurve, ...homeFrameOf(curve, hRef, seat, pitchRad), placed: { seat, pitchRad } };
}

/**
 * The anchor's own last step laid once more, for a seat chord of `stepChordMm`: the plane move taking the row before
 * the anchor onto the anchor turns by the pitch difference about one centre, so the next seat is the anchor's seat
 * turned about that centre by the angle whose chord is the step's, and the pitch grows by the same angle. A step that
 * did not turn is laid straight along the anchor's axis at its pitch.
 */
function lastStepLaidOnce(anchor: RowStepAnchor, stepChordMm: number): { seat: [number, number]; pitchRad: number } {
  const [ax, ay] = anchor.seat;
  const straight = (): { seat: [number, number]; pitchRad: number } => ({
    seat: [ax + stepChordMm * Math.cos(anchor.pitchRad), ay - stepChordMm * Math.sin(anchor.pitchRad)],
    pitchRad: anchor.pitchRad,
  });
  const before = anchor.before;
  if (!before) return straight();
  const turnRad = anchor.pitchRad - before.pitchRad;
  if (Math.abs(turnRad) < STRAIGHT_STEP_RAD) return straight();
  // The move is x -> R(x - before) + anchor, R the plane rotation by -turnRad (a seat's step direction is the
  // rotation by -pitch of +along). Its centre c solves (I - R) c = anchor - R before.
  const cos = Math.cos(-turnRad);
  const sin = Math.sin(-turnRad);
  const [bx, by] = before.seat;
  const rx = ax - (cos * bx - sin * by);
  const ry = ay - (sin * bx + cos * by);
  const det = (1 - cos) * (1 - cos) + sin * sin;
  const cx = ((1 - cos) * rx - sin * ry) / det;
  const cy = (sin * rx + (1 - cos) * ry) / det;
  const radiusMm = Math.hypot(ax - cx, ay - cy);
  const stepRad = Math.sign(turnRad) * 2 * Math.asin(Math.min(1, Math.abs(stepChordMm) / (2 * radiusMm)));
  const c2 = Math.cos(-stepRad);
  const s2 = Math.sin(-stepRad);
  return {
    seat: [cx + c2 * (ax - cx) - s2 * (ay - cy), cy + s2 * (ax - cx) + c2 * (ay - cy)],
    pitchRad: anchor.pitchRad + stepRad,
  };
}

/**
 * One seat step of `stepChordMm` (signed, + far) from `anchor`, as `evaluateFingerRow` places it while the
 * finger's curve lasts, then turned by the arc offset (`withArcOffset`, none at 0). Past the curve's end the curve has nothing more to give: far, a row ramped past the boundary
 * and fed back to the curve would fold onto a row behind it; near, every row past the flexion stop would clamp onto
 * the one boundary seat. There each further row is the column's own last step laid once more: the rigid move from
 * the row before the anchor to the anchor, turned about the same centre by the angle that gives this step's seat chord,
 * so the column keeps turning at the rate its last step turned and grows by one chord per key. A last step that did
 * not turn (and the first step from home, which has no row before it) is laid straight along the anchor's own axis.
 */
function stepRowFrom(
  curve: FingerReachCurve, stepChordMm: number, anchor: RowStepAnchor, hRef: number, arcOffsetRad: number,
): RowStep {
  const onCurve = stepOnCurve(curve, stepChordMm, anchor, hRef);
  return arcOffsetRad === 0 ? onCurve : withArcOffset(curve, anchor, onCurve, stepChordMm > 0 ? 1 : -1, arcOffsetRad, hRef);
}

/** `stepRowFrom`'s step on the finger's curve alone, from the anchor on the curve. */
function stepOnCurve(curve: FingerReachCurve, stepChordMm: number, anchor: RowStepAnchor, hRef: number): RowStep {
  const rigid = (): RowStep => {
    const { seat, pitchRad: p } = lastStepLaidOnce(anchor, stepChordMm);
    return { ...homeFrameOf(curve, hRef, seat, p), s: anchor.s, beyondComfort: true, seat, pitchRad: p, pastEnd: true };
  };
  if (anchor.pastEnd) return rigid();
  const pose = evaluateFingerRow(curve, stepChordMm, { hRef, anchor });
  if (!pose.beyondComfort) return { ...pose, pastEnd: false };
  const reached = Math.hypot(pose.seat[0] - anchor.seat[0], pose.seat[1] - anchor.seat[1]);
  return reached < Math.abs(stepChordMm) - CURVE_END_SHORT_MM ? rigid() : { ...pose, pastEnd: true };
}

/** `RowReachOpts.arcOffsetDeg` in radians, for the side of home being walked (`sign`: +1 far, -1 near). */
const arcOffsetRadOf = (reachOpts: RowReachOpts, sign: 1 | -1): number =>
  (sign > 0 ? reachOpts.arcOffsetDeg.far : reachOpts.arcOffsetDeg.near) * (Math.PI / 180);

/**
 * The true minimum separation (mm) between the anchor row and a trial row
 * placed one seat chord of `chordMm` further out along the curve, with both
 * keys built as they are actually placed, and the plan gap of the two rows'
 * placeholder footprints.
 *
 * Frame. `evaluateFingerRow` works in the finger's own sagittal plane and
 * returns each row's SEAT there plus its absolute `pitchRad`; the two rows are compared as laid with the arc
 * offset (`RowStep.placed`). The board-frame
 * placement `evaluateWellPose` performs is that same plane rotated by the
 * curve's rest pitch (`py = homeY + dy`, `pz = z + dz`, `rotX = -(pitch -
 * restPitch)`), so the two rows' RELATIVE geometry -- which is all a pairwise
 * clearance test needs -- is exactly the seat difference rotated by
 * `restPitch`, with each row carrying its own absolute `rotX` and the
 * column's shared roll in `rotY`. No approximation of the arc, no assumption
 * that the two caps tilt equally about a shared midpoint, and no same-plane
 * comparison: a skirt hanging beside a neighbour's upper body is simply two
 * boxes overlapping, and the SAT sees it.
 */
function pairSeparationAtChordMm(
  curve: FingerReachCurve,
  anchor: RowStepAnchor,
  chordMm: number,
  sign: 1 | -1,
  reachOpts: RowReachOpts,
  /** The anchor row's box and footprint (`anchorBodyOf`), the same for every chord tried from it. */
  anchorBody: AnchorBody,
): { separationMm: number; planGapMm: number } {
  const pose = stepRowFrom(curve, sign * chordMm, anchor, reachOpts.hRef, arcOffsetRadOf(reachOpts, sign));
  const from = anchor.placed ?? anchor;
  const to = pose.placed ?? pose;
  const restPitchRad = curve.restPitchRad;
  const diffAlong = to.seat[0] - from.seat[0];
  const diffUp = to.seat[1] - from.seat[1];
  const dz = diffAlong * Math.sin(restPitchRad) + diffUp * Math.cos(restPitchRad);
  const dy = diffAlong * Math.cos(restPitchRad) - diffUp * Math.sin(restPitchRad);
  const rollRad = reachOpts.columnRollRad;
  let trialSeat: [number, number, number] = [0, dy, dz];
  let trialPitchRad = -(to.pitchRad - restPitchRad);
  // The tip offset's turn about the knuckle: both rows turned by it about one point (any point: the pair's relative
  // geometry is the same), as the pose turns them.
  const turnRad = reachOpts.tipTurnRad;
  if (turnRad !== 0) {
    trialSeat = tipTurned(trialSeat, turnRad);
    trialPitchRad += turnRad;
  }
  return {
    separationMm: keepOutSeparationMm(anchorBody.box, buildKeepOutBox(trialSeat, trialPitchRad, rollRad, rowBoxOpts(reachOpts))),
    // The two placeholders' footprints in plan, the hand's frame the rows are solved in.
    planGapMm: footprintGapMm(anchorBody.footprint, footprintOf(trialSeat, trialPitchRad, rollRad, 0, reachOpts.planKeepOut.plan)),
  };
}

/** A row's keep-out box and plan footprint, as the chord solve boxes it. */
interface AnchorBody {
  box: KeyBody;
  footprint: PlanPoint[];
}

/** The box a row step is tested with: the board's key, 1u, at the stack lift, whatever size or part a key of the row
 * has, so a key resized or re-parted moves no other key (the bar boxes it as it is and names any shortfall). */
const rowBoxOpts = (reachOpts: RowReachOpts) => ({
  liftMm: reachOpts.capDatumLiftMm, spec: reachOpts.keepOutSpec, rotZRad: 0, unitWidth: 1, unitHeight: 1,
});

/** A point turned about board X by the tip offset's turn (`RowReachOpts.tipTurnRad`). */
function tipTurned(p: [number, number, number], turnRad: number): [number, number, number] {
  const c = Math.cos(turnRad);
  const s = Math.sin(turnRad);
  return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]];
}

/** The anchor row of a step, boxed at the origin of the pair's frame (`pairSeparationAtChordMm`). */
function anchorBodyOf(curve: FingerReachCurve, anchor: RowStepAnchor, reachOpts: RowReachOpts): AnchorBody {
  const from = anchor.placed ?? anchor;
  let anchorSeat: [number, number, number] = [0, 0, 0];
  let anchorPitchRad = -(from.pitchRad - curve.restPitchRad);
  const turnRad = reachOpts.tipTurnRad;
  if (turnRad !== 0) {
    anchorSeat = tipTurned(anchorSeat, turnRad);
    anchorPitchRad += turnRad;
  }
  const rollRad = reachOpts.columnRollRad;
  return {
    box: buildKeepOutBox(anchorSeat, anchorPitchRad, rollRad, rowBoxOpts(reachOpts)),
    footprint: footprintOf(anchorSeat, anchorPitchRad, rollRad, 0, reachOpts.planKeepOut.plan),
  };
}

/**
 * The smallest seat chord at which the two neighbouring keys, AS PLACED,
 * clear each other by `CLEARANCE_SAFETY_BUFFER_MM`, and their placeholder
 * footprints clear the plan keep-out.
 *
 * `pairSeparationAtChordMm` above builds both keys as keep-out boxes at their
 * own seats, pitches and the column's roll,
 * and measures the real minimum separation: on a pinky column the far row
 * sits higher than its neighbour and turns further, so its SKIRT ends up
 * beside the neighbour's UPPER body, which only a body-against-body test
 * sees. This solve brackets and bisects the chord against it:
 *   - start at the floor (`max(nativeStepMm, minRowChordStepMm)`) and
 *     return immediately when the floor already clears -- the common case;
 *   - otherwise walk the doubling probe ladder to the first chord that does
 *     clear, giving a bracket, and bisect it to
 *     `PLACEMENT_TOLERANCE_MM`, its clear end returned. The row turns as it
 *     steps, so the chord is no rigid move and the bracket is halved, not
 *     jumped by the shortfall.
 * Separation is monotone in the chord over this range (a longer step moves the
 * trial row further along the curve and away from the anchor), so the bracket
 * is valid and the bisection converges on the SMALLEST clearing chord -- the
 * row is never opened further than the geometry requires.
 *
 * Nothing is clamped at any point: the returned chord is where the row is
 * placed, and its pitch is whatever `evaluateFingerRow` gives there. If even
 * the full `CLEARANCE_CHORD_MAX_GROWTH_MM` of growth cannot clear the pair,
 * the largest searched chord is returned rather than spinning -- a guard for
 * pathological input -- and `atLimit` says so where the pair reads short
 * there (`RowWalkTrace.atLimit`, the collisions bar's line).
 *
 * Every probe also reads whether the boxes alone clear, so the boxes' own
 * least clearing chord stands bracketed by the same probes (`boxChordMm`, the
 * stage record's split of a step the plan keep-out bound); `planBound` says
 * whether any probe failed on the plan alone.
 */
function solveClearanceSeatChordMm(
  curve: FingerReachCurve,
  anchor: RowStepAnchor,
  nativeStepMm: number,
  sign: 1 | -1,
  reachOpts: RowReachOpts,
): { chordMm: number; planBound: boolean; boxChordMm: () => number; atLimit: boolean } {
  const floorMm = Math.max(nativeStepMm, minRowChordStepMm(reachOpts.keepOutSpec));
  const planRequiredMm = rowStepPlanRequiredMm(reachOpts.planKeepOut, nativeStepMm);
  let planBound = false;
  // The boxes' bracket: the largest chord probed where they do not clear, the least where they do.
  let boxLo = floorMm, boxHi = Infinity;
  const anchorBody = anchorBodyOf(curve, anchor, reachOpts);
  const boxesClearAt = (chordMm: number): boolean =>
    pairSeparationAtChordMm(curve, anchor, chordMm, sign, reachOpts, anchorBody).separationMm >= CLEARANCE_SAFETY_BUFFER_MM;
  const clearsAt = (chordMm: number): boolean => {
    const { separationMm, planGapMm } = pairSeparationAtChordMm(curve, anchor, chordMm, sign, reachOpts, anchorBody);
    const boxClear = separationMm >= CLEARANCE_SAFETY_BUFFER_MM;
    if (boxClear) boxHi = Math.min(boxHi, chordMm);
    else boxLo = Math.max(boxLo, chordMm);
    if (boxClear && planGapMm < planRequiredMm) planBound = true;
    return boxClear && planGapMm >= planRequiredMm;
  };
  const boxChordMm = (resolvedMm: number) => (): number => {
    if (boxHi === floorMm) return floorMm;
    let lo = boxLo, hi = Math.min(boxHi, resolvedMm);
    while (hi - lo > PLACEMENT_TOLERANCE_MM) {
      const midMm = (lo + hi) / 2;
      if (boxesClearAt(midMm)) hi = midMm;
      else lo = midMm;
    }
    return hi;
  };
  if (clearsAt(floorMm)) return { chordMm: floorMm, planBound, boxChordMm: () => floorMm, atLimit: false };

  let lo = floorMm;
  let hi = floorMm + CLEARANCE_CHORD_MAX_GROWTH_MM;
  let bracketed = false;
  for (const growthMm of CLEARANCE_CHORD_PROBE_LADDER_MM) {
    const probeMm = floorMm + growthMm;
    if (clearsAt(probeMm)) {
      hi = probeMm;
      bracketed = true;
      break;
    }
    lo = probeMm;
  }
  while (hi - lo > PLACEMENT_TOLERANCE_MM) {
    const midMm = (lo + hi) / 2;
    if (clearsAt(midMm)) hi = midMm;
    else lo = midMm;
  }
  // The growth ran out with the pair still short: the row stands at the last chord searched, and the stage record
  // names it where the shortfall reads at the check's 0.1 mm.
  const atLimit = !bracketed && (() => {
    const { separationMm, planGapMm } = pairSeparationAtChordMm(curve, anchor, hi, sign, reachOpts, anchorBody);
    return clearanceReadsShort(separationMm, CLEARANCE_SAFETY_BUFFER_MM) || clearanceReadsShort(planGapMm, planRequiredMm);
  })();
  return { chordMm: hi, planBound, boxChordMm: boxChordMm(hi), atLimit };
}

/** The row `chords` place, walked from the home seat: each a seat chord from the row before, the last one `fraction`
 * of its step (and of its arc offset) when given (a key between two rows). The stage record's re-walk of a step list. */
function walkRowChords(
  curve: FingerReachCurve, sign: 1 | -1, chords: ReadonlyArray<number>, fraction: number | undefined, hRef: number,
  arcOffsetRad: number,
): RowPoseResult {
  let anchor: RowStepAnchor = { seat: homeSeatOf(curve, hRef), pitchRad: curve.restPitchRad, s: 0 };
  let pose: RowPoseResult = { dz: 0, dy: 0, dPitchDeg: 0 };
  chords.forEach((chordMm, i) => {
    const share = i === chords.length - 1 && fraction !== undefined ? fraction : 1;
    const p = stepRowFrom(curve, sign * chordMm * share, anchor, hRef, arcOffsetRad * share);
    anchor = anchorAfter(anchor, p);
    pose = { dz: p.dz, dy: p.dy, dPitchDeg: p.dPitchDeg };
  });
  return pose;
}

/** One step of a column side's walk, as solved: the row's native step and its solve, the walk's step chord (Row Gap
 * in it) and the row the full step places. */
interface SolvedStep {
  nativeStepMm: number;
  solved: ReturnType<typeof solveClearanceSeatChordMm>;
  stepChordMm: number;
  /** The row the full step places, laid the first time a key reads it (a key between two rows reads the step alone). */
  pose?: RowStep;
  /** The step's chord with the 3D test alone (`RowWalkTrace.chord`), read once. */
  boxStepMm?: number;
}

/** A column side's walk: its rows in the order the walk reaches them, each step solved once, and the steps past the
 * last row by their target. */
interface SideWalk {
  steps: SolvedStep[];
  pastEnd: Map<number, SolvedStep>;
}

/**
 * THE ROW WALKS OF ONE HAND, each step solved once: every key of a column, and the column model the walk reads
 * (`buildColumnClearanceModel`), walk the same rows from the same home with the same figures, so a step solved for one
 * is the step for all. A walk is kept under everything it is made of: the finger's curve and the plan keep-out (by
 * identity, one hand's), the keep-out spec (by its figures), the column's distances, the side, and the figures of
 * `RowReachOpts`. One is made with each placement of a hand's finger matrix and kept with it (the generator's
 * `KeptMatrix`).
 */
export class RowWalks {
  private readonly walks = new Map<string, SideWalk>();
  private readonly ids = new WeakMap<object, number>();
  private readonly specKeys = new WeakMap<object, string>();
  private nextId = 0;

  private idOf(o: object): number {
    let id = this.ids.get(o);
    if (id === undefined) { id = this.nextId++; this.ids.set(o, id); }
    return id;
  }

  private specKeyOf(spec: Readonly<KeepOutSpec>): string {
    let key = this.specKeys.get(spec);
    if (key === undefined) { key = JSON.stringify(spec); this.specKeys.set(spec, key); }
    return key;
  }

  /** The walk of one side of a column (`sign`, its rows `chain` nearest home first). */
  sideOf(curve: FingerReachCurve, sign: 1 | -1, chain: readonly number[], opts: RowReachOpts): SideWalk {
    const key = [
      this.idOf(curve), this.idOf(opts.planKeepOut), this.specKeyOf(opts.keepOutSpec), sign, chain.join(','),
      opts.hRef, opts.capDatumLiftMm, opts.rowGapMm, opts.columnRollRad, opts.arcOffsetDeg.near, opts.arcOffsetDeg.far,
      opts.tipTurnRad,
    ].join('|');
    let walk = this.walks.get(key);
    if (walk === undefined) { walk = { steps: [], pastEnd: new Map() }; this.walks.set(key, walk); }
    return walk;
  }
}

/**
 * Resolve one row's (dz, dy, dPitchDeg) by walking the column outward from
 * its home row, one SEAT-CHORD STEP at a time.
 *
 * Step placement: each step is applied to the SEAT chord measured from the
 * PREVIOUS row's seat, never to the fingertip chord measured from home, so
 * the seats (the plate's own points) keep the step.
 *
 * Step SIZE: the step is the LARGER of
 *   - this pair's own native row-to-row distance; and
 *   - the cap-body clearance chord for this step (`solveClearanceSeatChordMm`),
 *     itself floored at the native distance.
 * plus the user's "Row Gap (mm)" slider (`reachOpts.rowGapMm`) ADDED AFTER
 * that floor -- it can only open a row further, never bring it below what
 * the board or the clearance solve requires. So a column is never smaller
 * than the board says and never tighter than the keycaps allow. The pitch
 * that comes back is always the anatomy's own; nothing clamps the angle.
 *
 * O(rows between home and the target, same side) per call. `evaluateWellPose`
 * calls this once per key -- the module's per-key, no-lattice design -- which
 * is negligible for the small row counts a keyboard column has (typically
 * <= 6).
 */
export function resolveRowPoseWithRunningCap(
  curve: FingerReachCurve,
  targetDistanceMm: number,
  columnDistancesMm: number[],
  reachOpts: RowReachOpts,
  /** Filled with the walk's seat and chord stages when given (`RowWalkTrace`). */
  trace?: RowWalkTrace,
  /** The hand's walks, each step solved once for every key that reads it (`RowWalks`); absent: this call's own. */
  walks?: RowWalks,
): RowPoseResult {
  const isFar = targetDistanceMm > 1e-6;
  const isNear = targetDistanceMm < -1e-6;
  if (!isFar && !isNear) {
    // Home row itself (or a distance this column does not otherwise carry
    // within 1e-6mm of 0): home IS the reference.
    return { dz: 0, dy: 0, dPitchDeg: 0 };
  }
  const sign: 1 | -1 = isFar ? 1 : -1;
  const homeAnchor: RowStepAnchor = {
    seat: homeSeatOf(curve, reachOpts.hRef),
    pitchRad: curve.restPitchRad,
    s: 0,
  };
  const rowGapMm = reachOpts.rowGapMm;
  const arcOffsetRad = arcOffsetRadOf(reachOpts, sign);

  // Every row this column has on the SAME side as the target, nearest to
  // home first -- the cascade must resolve them in that order, since each
  // step is measured from its immediate (home-ward) neighbour's OWN resolved
  // seat and pitch.
  const chain = Array.from(new Set(columnDistancesMm))
    .filter((d) => (isFar ? d > 1e-6 : d < -1e-6))
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  const side = walks ? walks.sideOf(curve, sign, chain, reachOpts) : { steps: [], pastEnd: new Map<number, SolvedStep>() };

  // Each step's native step and its chord with the 3D test alone, when the record is asked for, read off the step's
  // own solve. A step the plan keep-out did not bind (no probe failed on the plan alone) has the walk's own chord.
  const nativeSteps: number[] = [];
  const chordSteps: number[] = [];
  let planBound = false;
  const solvedStep = (anchorAt: RowStepAnchor, nativeStepMm: number): SolvedStep => {
    const solved = solveClearanceSeatChordMm(curve, anchorAt, nativeStepMm, sign, reachOpts);
    return { nativeStepMm, solved, stepChordMm: Math.max(nativeStepMm, solved.chordMm) + rowGapMm };
  };
  const readStep = (step: SolvedStep): number => {
    if (trace) {
      if (step.solved.atLimit) trace.atLimit = true;
      nativeSteps.push(step.nativeStepMm);
      if (step.solved.planBound) {
        planBound = true;
        step.boxStepMm ??= Math.max(step.nativeStepMm, step.solved.boxChordMm()) + rowGapMm;
        chordSteps.push(step.boxStepMm);
      } else {
        chordSteps.push(step.stepChordMm);
      }
    }
    return step.stepChordMm;
  };
  const done = (result: RowPoseResult, fraction?: number): RowPoseResult => {
    if (trace) {
      trace.seat = walkRowChords(curve, sign, nativeSteps, fraction, reachOpts.hRef, arcOffsetRad);
      trace.chord = planBound ? walkRowChords(curve, sign, chordSteps, fraction, reachOpts.hRef, arcOffsetRad) : result;
    }
    return result;
  };

  let anchor = homeAnchor;
  let previousNativeMm = 0;
  const targetNativeMm = Math.abs(targetDistanceMm);
  for (let i = 0; i < chain.length; i++) {
    const d = chain[i];
    const nativeStepMm = Math.abs(d) - previousNativeMm;
    previousNativeMm = Math.abs(d);
    // "Row Gap (mm)" opens every step AFTER the floor -- it can only widen a
    // row's seat chord, never bring it below what the board asks for or what
    // the cap frustum needs.
    const step = side.steps[i] ?? (side.steps[i] = solvedStep(anchor, nativeStepMm));
    const stepChordMm = readStep(step);
    if (Math.abs(d) > targetNativeMm + 1e-6) {
      // The target lies BETWEEN this row and the one before it (a key the column's own rows do not carry,
      // such as a lone key sitting between two rows of its neighbour): it keeps its place between them, the same
      // fraction of the way along the step's seat chord, on the curve, turned the same fraction of the arc offset.
      const fraction = (targetNativeMm - (previousNativeMm - nativeStepMm)) / nativeStepMm;
      const between = stepRowFrom(curve, sign * stepChordMm * fraction, anchor, reachOpts.hRef, arcOffsetRad * fraction);
      return done({ dz: between.dz, dy: between.dy, dPitchDeg: between.dPitchDeg }, fraction);
    }
    const pose = step.pose ?? (step.pose = stepRowFrom(curve, sign * stepChordMm, anchor, reachOpts.hRef, arcOffsetRad));
    anchor = anchorAfter(anchor, pose);
    if (Math.abs(d - targetDistanceMm) < 1e-6) {
      return done({ dz: pose.dz, dy: pose.dy, dPitchDeg: pose.dPitchDeg });
    }
  }
  // The target lies past the column's last row on its side (or the column carries none): one step from that row,
  // with the same shift and the same clearance floor as any row past it.
  let past = side.pastEnd.get(targetDistanceMm);
  if (past === undefined) {
    past = solvedStep(anchor, targetNativeMm - previousNativeMm);
    side.pastEnd.set(targetDistanceMm, past);
  }
  const chordMm = readStep(past);
  const pose = past.pose ?? (past.pose = stepRowFrom(curve, sign * chordMm, anchor, reachOpts.hRef, arcOffsetRad));
  return done({ dz: pose.dz, dy: pose.dy, dPitchDeg: pose.dPitchDeg });
}
