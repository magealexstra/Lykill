/**
 * The sweep-path suggestion, `suggestThumbArrangement`: what the thumb tip's path would lay out for one half's
 * cluster, returned as a shape in the primary's frame. The Thumb view's Suggest arrangement calls it; the pose never
 * does. It starts from the cluster's anchor (`boardWellPose.thumb.ts`) and lays out, in LEFT-hand space (a right half
 * is mirrored in, solved, and reflected back out):
 *
 *   The tip path: every other
 *        key rides the thumb tip's forward-kinematic path, the trace the
 *        chain makes as each joint moves by its share of comfortable range
 *        (`ThumbClusterPlacement.tipPath`; palmward CMC, MCP and IP flexion,
 *        away from the palm CMC extension and abduction), sign-checked
 *        against the row with the 45 deg fallback
 *        (`boardWellPose.thumbArc.ts`). A key's signed in-row distance from
 *        the primary along the row direction (outboard positive) becomes its
 *        arc length along the path, so the board's key pitch survives along
 *        it; phi is the path's own tangent turn there. No radius is assumed:
 *        the path tightens under the palm where MCP and IP take the motion.
 *        Height stays at the tip's plane -- the path is walked in plan, so
 *        the row does not lift.
 *   Widening (the single box is the metric and the layout satisfies it):
 *        outward from the primary,
 *        which stays on the tip, each gap of a row grows along the arc by
 *        the smallest amount that clears the key's keep-out box from every
 *        key already placed in the row by the 0.50mm buffer, at whatever
 *        cluster tilt is set. A gap already clear is never narrowed.
 *        Orientation: the key's authored
 *        `rotZ` plus phi is its in-plane heading, and its normal is the
 *        STRIKE direction, not the thumb pad's: the board's cluster tilt (default
 *        6) off vertical, rolled about the row's tangent ACROSS the row
 *        toward the palm (back along the radial, toward the CMC), nothing
 *        along the row (pitch 0), and turned about Z by phi with the key --
 *        composed local heading first, tilt after:
 *        `Rz(phi) * S(tilt) * Rz(rotZ)`. The model's thumb-plane
 *        cant (`pitchDeg`/`rollDeg`) is not applied: the thumb cannot twist
 *        and presses down with its side, so the strike is close to straight
 *        down.
 *   Rows other than the primary's:
 *        each key stands over the primary row's path -- its foot is the path
 *        point at its own in-row distance s, exactly where a primary-row key
 *        at that s would sit -- and is carried its authored row distance
 *        ACROSS the rows along the board's own row normal turned by phi. So
 *        an upper key keeps its authored place over the row below instead of
 *        sliding inboard along the model's radial. Its foot follows the
 *        primary row's widening at that s. The row sits level with the
 *        primary's (the pose steps the rows itself, `stepThumbRows`, so a
 *        stepped suggestion would be stepped twice) and does NOT tilt toward
 *        the row below; its keys take the
 *        same strike orientation as every other key. The row widens along the
 *        arc like the primary's, then moves further ACROSS (away from the
 *        primary's row) by the smallest amount that clears its boxes from
 *        every key already placed.
 *   Flat origin: each member's own authored `z` is not read; only its
 *        `x`, `y` and `rotZ`.
 *
 * Every member of the suggestion is seated on one horizontal plane, at the
 * tip's Z. No user adjustment enters it: the members are
 * the board's authored switches.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { CLEARANCE_SAFETY_BUFFER_MM } from '@/components/viewport/validation/types';
import type { ThumbClusterSolveInput } from './boardWellPose.params';
import type { ThumbClusterMember } from './boardWellPose.types';
import { thumbClusterShapeOfPoses } from './boardWellPose.thumbShape';
import type { WellPose } from '../../../types/keyboardTypes.poseStages';
import { buildKeepOutBox, keepOutSeparationMm, type KeyBody, type KeyCapUnits } from './boardWellPose.bodies';
import { rotate2, thumbPathPoint } from './boardWellPose.thumbArc';
import { inLeftSpace, thumbFrameOf, type ThumbFrame } from './boardWellPose.thumb';
import type { ThumbClusterShape } from '@/types/thumbCluster.shape';
import { reflectPose } from './boardWellPose.reflect';

/** A thumb pair counts as clear at the 0.50mm buffer plus a
 * hair, so the rigid drop and -Y translations that follow (floating-point
 * adds) cannot tip a widened pair back under the live check's buffer. */
const THUMB_PAIR_REQUIRED_MM = CLEARANCE_SAFETY_BUFFER_MM + 1e-6;

/** How far one gap or row offset may be widened before the search
 * gives up, mm. */
const THUMB_WIDENING_SEARCH_LIMIT_MM = 60;

/**
 * The sweep-path suggestion (see the header):
 * what the thumb tip's path would lay out for one half's cluster -- each key
 * along the path, turned with it, gaps widened to clear, rows stepped --
 * returned as a shape in the primary's frame (the frame the anchor carries),
 * so placing it on `resolveThumbClusterAnchor`'s pose gives the layout back.
 * Pure; the pose never calls it. Undefined for an empty cluster.
 */
export function suggestThumbArrangement(input: ThumbClusterSolveInput): ThumbClusterShape | undefined {
  const left = inLeftSpace(input);
  const frame = thumbFrameOf(left);
  if (!frame) return undefined;
  const laid = layOnSweepPath(left, frame);
  if (input.side !== 'right') return thumbClusterShapeOfPoses(frame.primary.keyId, frame.primaryPose, laid);
  const mirrored = new Map([...laid].map(([keyId, pose]) => [keyId, reflectPose(pose)]));
  return thumbClusterShapeOfPoses(frame.primary.keyId, reflectPose(frame.primaryPose), mirrored);
}

/** The sweep layout itself, LEFT-hand space: a pose per member, in member
 * order, the primary on `frame.primaryPose`. */
function layOnSweepPath(input: ThumbClusterSolveInput, frame: ThumbFrame): Map<string, WellPose> {
  const { members } = input;
  const { tip, arc, tilt, primary } = frame;
  const { rows, rowNormal, byKeyId } = frame.rows;
  const positionOf = new Map(members.map((m) => [m.keyId, m]));
  const primaryRow = byKeyId.get(primary.keyId)!.rowIndex;

  // Each row's authored distance
  // from the PRIMARY's row, ACROSS the rows (along `rowNormal`, which points
  // from the lowest row toward the ones above). Every row sits level with the
  // primary's and does NOT tilt toward the row below.
  const rowCentre = rows.map((row) => {
    const points = row.map((id) => positionOf.get(id)!);
    return [
      points.reduce((sum, p) => sum + p.x, 0) / points.length,
      points.reduce((sum, p) => sum + p.y, 0) / points.length,
    ] as const;
  });
  const rowDistance = rowCentre.map((c) =>
    (c[0] - rowCentre[primaryRow][0]) * rowNormal[0] + (c[1] - rowCentre[primaryRow][1]) * rowNormal[1]);

  // The cluster's tilt is about the PRIMARY's tangent; `Rz(phi)`
  // below carries it onto each key's own tangent.
  const { capDatumLiftMm: liftMm, keepOutSpec: spec } = input;
  // Signed in-row distance from the primary, outboard positive.
  const authoredS = new Map(members.map((m) => [
    m.keyId, (m.x - primary.x) * arc.outboard[0] + (m.y - primary.y) * arc.outboard[1],
  ]));

  interface Placed { pose: WellPose; box: KeyBody; sMm: number }
  // One key at arc distance `sMm` and across-row distance `acrossMm`: its
  // foot on the primary row's path at `sMm`, carried across along the row
  // normal turned by phi, at the tip's height.
  const place = (m: ThumbClusterMember & KeyCapUnits, sMm: number, acrossMm: number): Placed => {
    const point = thumbPathPoint(arc, sMm);
    const { phi } = point;
    const foot = point.offset;
    const across = rotate2(rowNormal, phi);
    const position: [number, number, number] = [
      tip.x + foot[0] + acrossMm * across[0],
      tip.y + foot[1] + acrossMm * across[1],
      tip.z,
    ];
    // Local heading first (authored rotZ), then the cluster's tilt, then the
    // whole key turned about Z by phi: heading rotZ + phi,
    // normal Rz(phi) * n_strike.
    const rotation = new THREE.Matrix4().makeRotationZ(phi)
      .multiply(tilt)
      .multiply(new THREE.Matrix4().makeRotationZ(m.rotZRad));
    const euler = new THREE.Euler().setFromRotationMatrix(rotation, 'XYZ');
    const box = buildKeepOutBox(position, euler.x, euler.y, {
      liftMm, rotZRad: euler.z, unitWidth: m.unitWidth, unitHeight: m.unitHeight, spec,
    });
    return { pose: { position, rotation: [euler.x, euler.y, euler.z] }, box, sMm };
  };
  const clears = (box: KeyBody, others: ReadonlyArray<Placed>): boolean =>
    others.every((o) => keepOutSeparationMm(box, o.box) >= THUMB_PAIR_REQUIRED_MM);

  // One row: the anchor stays at `anchorS`; every further member,
  // outward on each side, keeps its authored gap to its inner neighbour plus
  // the smallest widening that clears its box from every member already
  // placed in the row (and, via `clearOf`, from the rows placed before).
  const placeRow = (
    rowIndex: number, anchorId: string, anchorS: number, acrossMm: number,
  ): Map<string, Placed> => {
    const ordered = [...rows[rowIndex]].sort((a, b) => authoredS.get(a)! - authoredS.get(b)!);
    const anchorAt = ordered.indexOf(anchorId);
    const out = new Map<string, Placed>();
    out.set(anchorId, place(positionOf.get(anchorId)!, anchorS, acrossMm));
    for (const dir of [1, -1] as const) {
      let innerS = anchorS;
      let innerAuthored = authoredS.get(anchorId)!;
      for (let i = anchorAt + dir; i >= 0 && i < ordered.length; i += dir) {
        const m = positionOf.get(ordered[i])!;
        const baseS = innerS + (authoredS.get(m.keyId)! - innerAuthored);
        const placedSoFar = [...out.values()];
        const deltaMm = smallestClearingMm((d) => clears(place(m, baseS + dir * d, acrossMm).box, placedSoFar));
        const placed = place(m, baseS + dir * deltaMm, acrossMm);
        out.set(m.keyId, placed);
        innerS = placed.sMm;
        innerAuthored = authoredS.get(m.keyId)!;
      }
    }
    return out;
  };

  // The primary's row first, the primary fixed on the tip.
  const placedAll = new Map<string, Placed>(placeRow(primaryRow, primary.keyId, 0, 0));
  // The primary row's widening, as a map from authored s to placed s, which
  // carries a further row's keys over the path point a primary-row key at
  // their s now sits on (piecewise linear, constant shift past the ends).
  const primaryShift = rows[primaryRow]
    .map((id) => [authoredS.get(id)!, placedAll.get(id)!.sMm - authoredS.get(id)!] as const)
    .sort((a, b) => a[0] - b[0]);
  const shiftAt = (s: number): number => {
    if (s <= primaryShift[0][0]) return primaryShift[0][1];
    for (let i = 1; i < primaryShift.length; i++) {
      const [s0, d0] = primaryShift[i - 1];
      const [s1, d1] = primaryShift[i];
      if (s <= s1) return s1 - s0 > 1e-9 ? d0 + ((s - s0) / (s1 - s0)) * (d1 - d0) : d1;
    }
    return primaryShift[primaryShift.length - 1][1];
  };
  // Further rows, nearest the primary's first. Each row's anchor is its member
  // nearest the primary's s; the row then moves further ACROSS (away from the
  // primary's row) by the smallest amount that clears every key already
  // placed (its box must clear the row below).
  const further = rows.map((_, i) => i).filter((i) => i !== primaryRow)
    .sort((a, b) => Math.abs(a - primaryRow) - Math.abs(b - primaryRow));
  for (const rowIndex of further) {
    const anchorId = [...rows[rowIndex]].sort(
      (a, b) => Math.abs(authoredS.get(a)!) - Math.abs(authoredS.get(b)!),
    )[0];
    const anchorS = authoredS.get(anchorId)! + shiftAt(authoredS.get(anchorId)!);
    const awaySign = rowDistance[rowIndex] < 0 ? -1 : 1;
    const others = [...placedAll.values()];
    const rowAt = (extraMm: number) => placeRow(rowIndex, anchorId, anchorS, rowDistance[rowIndex] + awaySign * extraMm);
    const extraMm = smallestClearingMm((d) => [...rowAt(d).values()].every((p) => clears(p.box, others)));
    for (const [id, p] of rowAt(extraMm)) placedAll.set(id, p);
  }

  // Poses are keyed by keyId alone: the T numbering is the caller's business.
  return new Map(members.map((m) => [m.keyId, placedAll.get(m.keyId)!.pose]));
}

/**
 * The smallest `d >= 0` for which `clearsAt(d)` holds -- 0 when it
 * already does (the pitch is never narrowed). Doubles an upper bound from
 * 0.5mm to `THUMB_WIDENING_SEARCH_LIMIT_MM`, then bisects to 1e-4mm and
 * returns the CLEARING end of the bracket, so the result always clears. Past
 * the limit it returns the limit (no clearing value exists that close; the
 * live check then shows the pair).
 */
function smallestClearingMm(clearsAt: (d: number) => boolean): number {
  if (clearsAt(0)) return 0;
  let lo = 0;
  let hi = 0.5;
  while (!clearsAt(hi)) {
    lo = hi;
    if (hi >= THUMB_WIDENING_SEARCH_LIMIT_MM) return THUMB_WIDENING_SEARCH_LIMIT_MM;
    hi = Math.min(2 * hi, THUMB_WIDENING_SEARCH_LIMIT_MM);
  }
  while (hi - lo > 1e-4) {
    const mid = (lo + hi) / 2;
    if (clearsAt(mid)) hi = mid; else lo = mid;
  }
  return hi;
}
