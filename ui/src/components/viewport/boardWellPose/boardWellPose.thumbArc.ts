/**
 * The thumb row's path for `boardWellPose`: the thumb row follows the joint
 * chain's tip path, not a circle. The path lays no key on a loaded board by
 * itself: its frame gives the rigid cluster's strike-tilt axis
 * (`resolveThumbClusterAnchor`), and the row walks it only in the suggestion
 * (`suggestThumbArrangement`).
 *
 * Pure geometry. Everything here is LEFT-hand board space: `boardWellPose.thumb.ts`
 * mirrors a right half in before calling and back out after.
 *
 * The path: the hand model samples the thumb tip's forward kinematics as the
 * chain sweeps from rest under the share law (`sampleThumbTipPath`,
 * `handKinematics.thumbChain.ts`): palmward, CMC flexion with MCP and IP
 * flexion; away from the palm, CMC extension with palmar abduction; each
 * joint by its share of comfortable range. It arrives as two halves leaving
 * the resting tip (`ThumbTipPath`), offsets from the tip, board frame. No
 * radius is read or assumed anywhere: a key at arc length s from the primary
 * sits where the path reaches s, its heading turned by the path's own
 * tangent there.
 *
 * Which half the row walks is checked against the board's own row:
 *
 *   - sign: s is the signed in-row distance from the primary, OUTBOARD
 *     positive (lower x, away from the board's centre line). s > 0 walks the
 *     half whose leaving direction points outboard along the row: the
 *     palmward half on both shipped boards, else the away half. s < 0 walks
 *     the other half.
 *   - 45 deg fallback: if the chosen half still leaves the tip more than 45
 *     deg off the row's outboard direction, the model and the board disagree
 *     about which way the row runs; the whole path is turned about the tip so
 *     that half leaves along the row. Its curvature is kept.
 *
 * Past the sampled end of a half (`THUMB_TIP_PATH_MAX_LENGTH_MM` /
 * `THUMB_TIP_PATH_MAX_SWEEP`) the path continues straight along its last
 * tangent.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbTipHalfPath, ThumbTipPath } from '@/data/handKinematics/handKinematics.types';
import type { ThumbArcFrame } from './boardWellPose.types';

/** Past this angle between the path's leaving direction and the
 * row's own outboard direction, the path is turned onto the row. */
const THUMB_ARC_FALLBACK_DEG = 45;

const RAD2DEG = 180 / Math.PI;

type Vec2 = [number, number];

const rotCw = (v: Vec2): Vec2 => [v[1], -v[0]];
const dot = (a: Vec2, b: Vec2): number => a[0] * b[0] + a[1] * b[1];
const crossZ = (a: Vec2, b: Vec2): number => a[0] * b[1] - a[1] * b[0];

function unit(v: Vec2, fallback: Vec2): Vec2 {
  const len = Math.hypot(v[0], v[1]);
  return len > 1e-12 ? [v[0] / len, v[1] / len] : fallback;
}

/** `v` turned counter-clockwise by `angleRad` about board Z. */
export function rotate2(v: Vec2, angleRad: number): Vec2 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
}

/** The row's outboard direction in left-hand space: `rowDirection` with its
 * sign chosen to point to LOWER x (away from the board's centre line). */
function outboardDirection(rowDirection: Vec2): Vec2 {
  const dir = unit(rowDirection, [-1, 0]);
  return dir[0] <= 0 ? dir : [-dir[0], -dir[1]];
}

/** A half's leaving direction at the tip, or undefined when the half has no
 * path (a direction that moves no joint). */
function leavingOf(half: ThumbTipHalfPath): Vec2 | undefined {
  return half.sMm.length > 0 ? [half.tangentX[0], half.tangentY[0]] : undefined;
}

/** One point of a half at arc length `d` >= 0 from the tip, in the half's own
 * travel sense (away from the tip). Linear between samples; straight along
 * the last tangent past the end. A half with no path runs straight along
 * `straight`. */
interface HalfPoint {
  offset: Vec2;
  tangent: Vec2;
}

function halfPointAt(half: ThumbTipHalfPath, d: number, straight: Vec2): HalfPoint {
  const n = half.sMm.length;
  if (n === 0) return { offset: [d * straight[0], d * straight[1]], tangent: straight };
  const last = n - 1;
  if (n === 1 || d >= half.sMm[last]) {
    const t: Vec2 = [half.tangentX[last], half.tangentY[last]];
    const extra = d - half.sMm[last];
    return {
      offset: [half.xMm[last] + extra * t[0], half.yMm[last] + extra * t[1]],
      tangent: t,
    };
  }
  // Largest i with sMm[i] <= d.
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (half.sMm[mid] <= d) lo = mid; else hi = mid;
  }
  const span = half.sMm[hi] - half.sMm[lo];
  const f = span > 1e-12 ? (d - half.sMm[lo]) / span : 0;
  const mix = (a: number[]): number => a[lo] + f * (a[hi] - a[lo]);
  return {
    offset: [mix(half.xMm), mix(half.yMm)],
    tangent: unit([mix(half.tangentX), mix(half.tangentY)], [half.tangentX[lo], half.tangentY[lo]]),
  };
}

/**
 * The path frame for one half: which half s > 0 walks (the sign check), the
 * 45 deg fallback turn, and the primary's heading reference (whose `radial`
 * is the axis the cluster's tilt leans across).
 */
export function resolveThumbSweepFrame(args: {
  path: ThumbTipPath;
  rowDirection: Vec2;
}): ThumbArcFrame {
  const outboard = outboardDirection(args.rowDirection);
  const palmward = leavingOf(args.path.palmward);
  const away = leavingOf(args.path.awayFromPalm);
  const score = (v: Vec2 | undefined): number => (v ? dot(v, outboard) : -Infinity);
  const forward: ThumbArcFrame['forward'] = score(palmward) >= score(away) ? 'palmward' : 'awayFromPalm';
  const modelTangent: Vec2 = (forward === 'palmward' ? palmward : away) ?? outboard;
  const cosDeviation = Math.max(-1, Math.min(1, dot(modelTangent, outboard)));
  const deviationDeg = Math.acos(cosDeviation) * RAD2DEG;
  const rotationRad = deviationDeg > THUMB_ARC_FALLBACK_DEG
    ? Math.atan2(crossZ(modelTangent, outboard), dot(modelTangent, outboard))
    : 0;
  const tangent = rotate2(modelTangent, rotationRad);
  return {
    path: args.path,
    forward,
    rotationRad,
    tangent,
    radial: rotCw(tangent),
    outboard,
  };
}

/** Where the path is at signed in-row distance `sMm` from the primary. */
interface ThumbPathPoint {
  /** In-plane offset from the resting tip, mm. */
  offset: Vec2;
  /** Tangent turn from the primary's heading reference (`frame.tangent`),
   * radians, counter-clockwise positive. */
  phi: number;
}

/**
 * The path point at signed arc length `sMm` from the primary (outboard
 * positive). s >= 0 walks `frame.forward`; s < 0 walks the other half
 * in reverse. The primary (s = 0) is the tip exactly, with phi = 0.
 */
export function thumbPathPoint(
  frame: Pick<ThumbArcFrame, 'path' | 'forward' | 'rotationRad' | 'tangent'>, sMm: number,
): ThumbPathPoint {
  const forwardHalf = frame.path[frame.forward];
  const otherKey = frame.forward === 'palmward' ? 'awayFromPalm' : 'palmward';
  const otherHalf = frame.path[otherKey];
  const onForward = sMm >= 0;
  // A half with no path continues its partner straight through the tip.
  const forwardLeaving = leavingOf(forwardHalf);
  const otherLeaving = leavingOf(otherHalf);
  const straightForward: Vec2 = forwardLeaving
    ?? (otherLeaving ? [-otherLeaving[0], -otherLeaving[1]] : rotate2(frame.tangent, -frame.rotationRad));
  const straightOther: Vec2 = otherLeaving ?? [-straightForward[0], -straightForward[1]];
  const p = onForward
    ? halfPointAt(forwardHalf, sMm, straightForward)
    : halfPointAt(otherHalf, -sMm, straightOther);
  const sign = onForward ? 1 : -1;
  const offset = rotate2(p.offset, frame.rotationRad);
  const travel = rotate2(p.tangent, frame.rotationRad);
  const tangent: Vec2 = [sign * travel[0], sign * travel[1]];
  return { offset, phi: Math.atan2(crossZ(frame.tangent, tangent), dot(frame.tangent, tangent)) };
}
