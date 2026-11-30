/**
 * The four-finger chain: each joint's synergy curve through its three measured postures, the chain's forward
 * kinematics at a posture (`forwardKinematicsAt`), and a finger's solved reach curve (`solveFingerReachCurve`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  FingerChainInput,
  FingerJointRomDeg,
  FingerReachCurve,
  JointPostureDeg,
} from './handKinematics.types';

/**
 * The three measured postures every joint curve passes through, as the
 * parameter `s`: the open-hand limit, the typing rest posture and the curled
 * limit. `s` never leaves this closed interval -- see `clampS`.
 */
const S_EXTENSION = -1;
const S_FLEXION = 1;

/** The far (extension) boundary of the comfort path: the measured open-hand posture itself. */
const BOUNDARY_S_EXT = S_EXTENSION;

/** One joint's monotone cubic Hermite through (-1, min), (0, rest), (+1, max). */
interface JointSpline {
  /** Knot values, in the order (min, rest, max). */
  y: [number, number, number];
  /** Tangents at the three knots (degrees per unit `s`). */
  m: [number, number, number];
}

/**
 * Fritsch-Carlson tangents for the three-knot, unit-spaced data
 * `(-1, min), (0, rest), (+1, max)`:
 *
 * - the two secants are `d1 = rest - min` and `d2 = max - rest` (the knot
 *   spacing is 1, so a secant IS a difference);
 * - the END tangents are ONE-SIDED, i.e. the adjacent secant itself
 *   (`m(-1) = d1`, `m(+1) = d2`) -- never the three-point/parabolic estimate,
 *   which is what overshoots when the two sides are as unequal as this ROM
 *   table makes them (pointer MCP: 3.9deg of extension against 29.5deg of
 *   flexion);
 * - the INTERIOR tangent at rest is the HARMONIC MEAN of the two secants,
 *   `2 / (1/d1 + 1/d2)`, and exactly 0 if either secant is 0 (or if the two
 *   have opposite signs, which the table's `min <= rest <= max` invariant
 *   already forbids).
 *
 * Every tangent is then bounded by `3 * min(d1, d2)` -- the harmonic mean is
 * at most `2 * min(d1, d2)`, each end tangent is its own secant -- which is
 * the Fritsch-Carlson monotonicity condition. The interpolant is therefore
 * monotone on each interval and CANNOT leave `[min, max]`.
 */
function splineOf(joint: JointPostureDeg): JointSpline {
  const d1 = joint.rest - joint.min;
  const d2 = joint.max - joint.rest;
  const mRest = d1 > 0 && d2 > 0 ? (2 * d1 * d2) / (d1 + d2) : 0;
  return { y: [joint.min, joint.rest, joint.max], m: [d1, mRest, d2] };
}

/** Each joint's spline, made once per joint record: the reach curve's ROM is fixed once solved, and the chain is read
 * at every probe of every row walk. */
const splines = new WeakMap<JointPostureDeg, JointSpline>();
function jointSplineOf(joint: JointPostureDeg): JointSpline {
  let spline = splines.get(joint);
  if (spline === undefined) { spline = splineOf(joint); splines.set(joint, spline); }
  return spline;
}

/**
 * `s` is clamped into `[-1, +1]` before interpolation: the three postures are
 * the whole measured domain, and outside it there is no anatomy to
 * interpolate. Nothing places a key there -- the far clamp-and-ramp owns
 * everything past the extension boundary and reports an `s` past -1 purely as
 * a diagnostic -- so clamping here only guarantees that a stray evaluation
 * returns a posture inside the ROM instead of an extrapolated one.
 */
const clampS = (s: number): number => Math.min(S_FLEXION, Math.max(S_EXTENSION, s));

/** Cubic Hermite value on the unit interval, `t` in [0, 1]. */
function hermite(y0: number, y1: number, m0: number, m1: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * y0
    + (t3 - 2 * t2 + t) * m0
    + (-2 * t3 + 3 * t2) * y1
    + (t3 - t2) * m1
  );
}

/** Derivative of `hermite` with respect to `t` (the knot spacing is 1, so this
 * is also the derivative with respect to `s`). */
function hermiteRate(y0: number, y1: number, m0: number, m1: number, t: number): number {
  const t2 = t * t;
  return (
    (6 * t2 - 6 * t) * y0
    + (3 * t2 - 4 * t + 1) * m0
    + (-6 * t2 + 6 * t) * y1
    + (3 * t2 - 2 * t) * m1
  );
}

/** Which of the two intervals `s` falls in, and the local parameter there. */
function segmentOf(s: number): { i: 0 | 1; t: number } {
  const u = clampS(s);
  return u < 0 ? { i: 0, t: u + 1 } : { i: 1, t: u };
}

/**
 * Interpolates joint angles for the given parameter `s`.
 * s = 0: rest
 * s = 1: max flexion (curled)
 * s = -1: max extension (open hand)
 *
 * ONE MONOTONE CUBIC HERMITE (Fritsch-Carlson / PCHIP) per joint through the
 * three measured postures: exact at all three measurements, C1 at rest (so
 * the rate-weighted pivot, the key normal and the fingertip path are all
 * continuous across a column's home row), and MONOTONE: the joint never
 * leaves `[min, max]` anywhere in `[-1, +1]`, so the extension boundary is
 * the measured open-hand posture, `s = -1`.
 */
function anglesAt(s: number, rom: FingerJointRomDeg): { mcpDeg: number; pipDeg: number; dipDeg: number } {
  const { i, t } = segmentOf(s);
  const interp = (joint: JointPostureDeg) => {
    const sp = jointSplineOf(joint);
    return hermite(sp.y[i], sp.y[i + 1], sp.m[i], sp.m[i + 1], t);
  };
  return {
    mcpDeg: interp(rom.mcp),
    pipDeg: interp(rom.pip),
    dipDeg: interp(rom.dip)
  };
}

/**
 * Per-joint synergy RATE (degrees per unit `s`) at posture `s`: the exact
 * derivative of `anglesAt`'s monotone cubic. These are the weights of the
 * joint-rate-weighted pivot, evaluated AT the posture; the interpolant is
 * monotone non-decreasing, so every rate is >= 0 everywhere.
 */
function jointRatesAt(s: number, rom: FingerJointRomDeg): { mcp: number; pip: number; dip: number } {
  const { i, t } = segmentOf(s);
  const rate = (joint: JointPostureDeg) => {
    const sp = jointSplineOf(joint);
    return hermiteRate(sp.y[i], sp.y[i + 1], sp.m[i], sp.m[i + 1], t);
  };
  return {
    mcp: rate(rom.mcp),
    pip: rate(rom.pip),
    dip: rate(rom.dip)
  };
}

/**
 * Computes forward kinematics for the finger at parameter `s`.
 * Frame: origin at MCP joint, +Y distal along metacarpal, +Z dorsal.
 * Returns the fingertip position, key normal vector, and pitch angle in radians.
 */
export function forwardKinematicsAt(s: number, chain: FingerChainInput): { tip: [number, number]; normal: [number, number]; pitchRad: number } {
  const angles = anglesAt(s, chain.rom);
  const D2R = Math.PI / 180;
  const phi1 = angles.mcpDeg * D2R;
  const phi2 = phi1 + angles.pipDeg * D2R;
  const phi3 = phi2 + angles.dipDeg * D2R;

  const pMcp: [number, number] = [0, 0];
  const pPip: [number, number] = [
    pMcp[0] + chain.segments.proximal * Math.cos(phi1),
    pMcp[1] - chain.segments.proximal * Math.sin(phi1)
  ];
  const pDip: [number, number] = [
    pPip[0] + chain.segments.middle * Math.cos(phi2),
    pPip[1] - chain.segments.middle * Math.sin(phi2)
  ];
  const pTip: [number, number] = [
    pDip[0] + chain.segments.distal * Math.cos(phi3),
    pDip[1] - chain.segments.distal * Math.sin(phi3)
  ];

  // Joint rates AT this posture: the derivative of the monotone cubic synergy.
  const rates = jointRatesAt(s, chain.rom);
  const wMcp = rates.mcp;
  const wPip = rates.pip;
  const wDip = rates.dip;

  // The key normal points from the fingertip toward the joint-rate-weighted
  // centroid of the joints (the chain's instantaneous centre of rotation),
  // taken from `d = sum_j w_j * (tip - p_j)` rather than by dividing by the
  // summed weight: the form stays finite and continuous if every joint is
  // momentarily stationary, and `-d / |d|` keeps the keycap facing the same
  // side of the fingertip tangent.
  const dVec: [number, number] = [
    wMcp * (pTip[0] - pMcp[0]) + wPip * (pTip[0] - pPip[0]) + wDip * (pTip[0] - pDip[0]),
    wMcp * (pTip[1] - pMcp[1]) + wPip * (pTip[1] - pPip[1]) + wDip * (pTip[1] - pDip[1])
  ];
  const dLen = Math.hypot(dVec[0], dVec[1]) || 1;
  const normal: [number, number] = [-dVec[0] / dLen, -dVec[1] / dLen];

  // atan2(n.y, n.z) in the report coordinates, which maps to our planar [Y, Z]
  const pitchRad = Math.atan2(normal[0], normal[1]);

  return { tip: pTip, normal, pitchRad };
}

/**
 * Solves the continuous fingertip-reach curve for the given finger: its rest
 * posture, its extension boundary (the measured open-hand posture, where the
 * far clamp-and-ramp takes over) and the fingertip's reach to it.
 */
export function solveFingerReachCurve(input: FingerChainInput): FingerReachCurve {
  const rest = forwardKinematicsAt(0, input);
  const ext = forwardKinematicsAt(BOUNDARY_S_EXT, input);

  const reachExtensionMm = Math.hypot(ext.tip[0] - rest.tip[0], ext.tip[1] - rest.tip[1]);

  // Path tangent t = perp(n), oriented distally (+Y)
  const nExt = ext.normal;
  const boundaryTangentExt: [number, number] = nExt[1] >= 0
    ? [nExt[1], -nExt[0]]
    : [-nExt[1], nExt[0]];

  return {
    finger: input.finger,
    segments: input.segments,
    rom: input.rom,
    restTip: rest.tip,
    restNormal: rest.normal,
    restPitchRad: rest.pitchRad,
    reachExtensionMm,
    boundarySExt: BOUNDARY_S_EXT,
    boundaryTangentExt,
  };
}
