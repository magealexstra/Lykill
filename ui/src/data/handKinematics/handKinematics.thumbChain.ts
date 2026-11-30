/**
 * Hand Kinematics Model -- the thumb chain and its tip path.
 *
 * `thumbChainForward` is the CMC / MCP / IP forward kinematics at any pose;
 * `solveThumbReach` runs it at the typing rest and packs the cluster
 * primitive (origin and tip path). `sampleThumbTipPath` runs it along the
 * sweep: one parameter, the fraction of comfortable range used, drives every
 * joint by its share (`thumbSweepShares`), and the tip's board-plane trace is
 * the path the loaded-board thumb row walks (`boardWellPose.thumbArc.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  ThumbChainInput,
  ThumbComfortArcsDeg,
  ThumbClusterPlacement,
  ThumbJointSharesDeg,
  ThumbRestPoseDeg,
  ThumbSweepSharesDeg,
  ThumbTipHalfPath,
  ThumbTipPath,
} from './handKinematics.types';
import {
  PLACEHOLDER_THUMB_IP_FLEXION_RANGE_DEG,
  PLACEHOLDER_THUMB_MCP_FLEXION_RANGE_DEG,
} from './handKinematics.typingRom';

const D = Math.PI / 180;

type V3 = [number, number, number];

/** `v` rotated by `angleDeg` about `axis` (right-hand, any length). */
function rodrigues(v: V3, axis: V3, angleDeg: number): V3 {
  const angle = angleDeg * D;
  const len = Math.sqrt(axis[0]*axis[0] + axis[1]*axis[1] + axis[2]*axis[2]);
  if (len === 0) return [...v] as V3;
  const k = [axis[0]/len, axis[1]/len, axis[2]/len];

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const dot = v[0]*k[0] + v[1]*k[1] + v[2]*k[2];

  const cross = [
    k[1]*v[2] - k[2]*v[1],
    k[2]*v[0] - k[0]*v[2],
    k[0]*v[1] - k[1]*v[0]
  ];
  
  return [
    v[0]*cosA + cross[0]*sinA + k[0]*dot*(1 - cosA),
    v[1]*cosA + cross[1]*sinA + k[1]*dot*(1 - cosA),
    v[2]*cosA + cross[2]*sinA + k[2]*dot*(1 - cosA)
  ];
}

const crossV = (a: V3, b: V3): V3 => [
  a[1]*b[2] - a[2]*b[1],
  a[2]*b[0] - a[0]*b[2],
  a[0]*b[1] - a[1]*b[0],
];

const along = (p: V3, d: V3, length: number): V3 => [
  p[0] + length * d[0], p[1] + length * d[1], p[2] + length * d[2],
];

/** The pointer's own rest tip and pitch: the datum the thumb origin and normal are expressed against. */
export interface PointerDatum {
  tipFromPointerMcp: [number, number, number];
  pitchDeg: number;
}

/**
 * Forward kinematics of the thumb chain at `pose`: the tip, hand frame (origin the
 * pointer MCP centre, +X toward the thumb side, +Y distal, +Z dorsal). Each
 * angle of `ThumbRestPoseDeg` is a positive (right-hand) rotation about its
 * axis:
 *
 * - CMC flexion: about the palm normal, (0, 0, -1), fixed. The chain's
 *   `cmcFlexion` is the in-palm-plane angle of the first metacarpal FROM the
 *   third (Cooney), so a LARGER value swings the thumb out of the palm
 *   (anatomical extension) and a smaller one across it (flexion).
 * - CMC abduction: about the in-palm-plane perpendicular to the metacarpal:
 *   abduction is applied first about a fixed -X and flexion after about a
 *   fixed -Z, which as a serial chain is flexion at the base and abduction
 *   riding on it.
 * - MCP and IP flexion: about metacarpal x pad and proximal x pad.
 */
function thumbChainForward(input: ThumbChainInput, pose: ThumbRestPoseDeg): V3 {
  // Step 1 & 2: Metacarpal axis and pad direction
  let d_m: V3 = [0, 1, 0];
  let u_pad: V3 = [0, 0, -1];

  // Sequence: abduction -> flexion -> pronation
  // Abduction is about the in-palm-plane perpendicular to the metacarpal (-X)
  d_m = rodrigues(d_m, [-1, 0, 0], pose.cmcAbduction);
  u_pad = rodrigues(u_pad, [-1, 0, 0], pose.cmcAbduction);

  // Flexion is about the palm-plane normal (-Z). Axis sign: the rest tip lands
  // +55.9 X inboard; [0,0,1] puts the thumb outboard and upside down.
  d_m = rodrigues(d_m, [0, 0, -1], pose.cmcFlexion);
  u_pad = rodrigues(u_pad, [0, 0, -1], pose.cmcFlexion);

  // Pronation is about the metacarpal axis itself. Angle sign: negating it
  // puts the thumb outboard and upside down.
  u_pad = rodrigues(u_pad, d_m, pose.cmcPronation);

  // Step 3: MCP and IP positions
  const p_cmc = input.cmcOffsetFromPointerMcp;
  const p_mcp = along(p_cmc, d_m, input.segments.metacarpal);

  // Flexion local axis is d_m x u_pad
  const axis_flex = crossV(d_m, u_pad);
  const d_p = rodrigues(d_m, axis_flex, pose.mcpFlexion);
  const u_pad_p = rodrigues(u_pad, axis_flex, pose.mcpFlexion);
  const p_ip = along(p_mcp, d_p, input.segments.proximal);

  const axis_flex_ip = crossV(d_p, u_pad_p);
  const d_d = rodrigues(d_p, axis_flex_ip, pose.ipFlexion);
  return along(p_ip, d_d, input.segments.distal);
}

/** The thumb's reach model: the cluster's origin (the chain's rest tip from the pointer's rest tip) and its tip path,
 * in the board frame of the pointer datum. The chain has no profile, so no primary home (`solveHandKinematics` adds it). */
export function solveThumbReach(
  input: ThumbChainInput,
  datum: PointerDatum
): { placement: Omit<ThumbClusterPlacement, 'home'> } {
  const tip = thumbChainForward(input, input.rest);

  // Translate to pointer datum origin -- vector from pointer tip to thumb
  // tip, still expressed in the CMC chain's own hand frame.
  const originHand = [
    tip[0] - datum.tipFromPointerMcp[0],
    tip[1] - datum.tipFromPointerMcp[1],
    tip[2] - datum.tipFromPointerMcp[2]
  ] as [number, number, number];

  // Hand -> board frame conversion, done once here, never per key. The
  // pointer's home key sits flat on the board, but this chain's hand frame
  // carries the pointer's own rest tilt: datum.pitchDeg is
  // FingerReachCurve.restPitchRad for the pointer. Rotating a hand-frame
  // vector about X by that angle lands it in board frame (the pointer's rest
  // normal, [-0.225, 0.974] in hand frame at the medium preset, becomes [0, 1]),
  // the same formula as the column arc's dz_anchor (`boardWellPose.evaluate.ts`,
  // z' = y*sin(theta) + z*cos(theta)).
  const ptrPitchRad = datum.pitchDeg * D;
  const cosPtr = Math.cos(ptrPitchRad);
  const sinPtr = Math.sin(ptrPitchRad);
  // The board frame's height of the origin is no input of the pose (the primary's height is the hand's home against the
  // matrix), so only the plan's two are kept.
  const origin: [number, number] = [
    originHand[0],
    originHand[1] * cosPtr - originHand[2] * sinPtr,
  ];

  return {
    placement: {
      originX: origin[0],
      originY: origin[1],
      // The tip path the row walks, in the same board frame as the origin
      // (Rx(pointer datum pitch)).
      tipPath: sampleThumbTipPath(input, datum.pitchDeg),
    }
  };
}

// =============================================================================
// The sweep share law and the tip path
// =============================================================================

/**
 * The share law: each joint moves by its share of comfortable range in that
 * direction from the ROM table. One sweep
 * parameter u, the fraction of comfortable range used: at u every joint that
 * moves in that direction has turned u times its own comfortable range that
 * way, so all of them reach the edge of comfort together at u = 1. The joint
 * with the larger comfortable range turns further; the tip goes wherever the
 * chain puts it.
 *
 * - palmward (toward the fingers, under the palm): CMC flexion by the
 *   flexion-extension half-arc (the chain's `cmcFlexion` angle CLOSES,
 *   see `ThumbChainFrames`), MCP and IP flexion by their flexion ranges.
 * - away from the palm: CMC extension by the same half-arc (`cmcFlexion`
 *   opens) and palmar abduction by the abduction-adduction half-arc.
 *
 * ROM inputs: `comfort.flexExtHalfArc` / `abdAddHalfArc` (Luker 2013 /
 * Kalshoven 2024, placeholders); the MCP/IP flexion ranges are
 * `PLACEHOLDER_THUMB_MCP_FLEXION_RANGE_DEG` / `..._IP_...`
 * (`handKinematics.typingRom.ts`): the table has no thumb MCP/IP range, so
 * the rest placeholders stand in for it (a cited figure, Luker 2014, is
 * recorded there and held for a placement decision).
 */
function thumbSweepShares(comfort: ThumbComfortArcsDeg): ThumbSweepSharesDeg {
  return {
    palmward: {
      cmcFlexion: -comfort.flexExtHalfArc,
      mcpFlexion: PLACEHOLDER_THUMB_MCP_FLEXION_RANGE_DEG,
      ipFlexion: PLACEHOLDER_THUMB_IP_FLEXION_RANGE_DEG,
    },
    awayFromPalm: {
      cmcFlexion: comfort.flexExtHalfArc,
      cmcAbduction: comfort.abdAddHalfArc,
    },
  };
}

/** The chain's pose at sweep `u` in one direction: rest + u * share, per
 * joint. `u` may be negative (the same line continued back through rest),
 * which the path sampler uses for its derivatives at rest. */
function thumbPoseAtSweep(rest: ThumbRestPoseDeg, shares: ThumbJointSharesDeg, u: number): ThumbRestPoseDeg {
  return {
    cmcFlexion: rest.cmcFlexion + u * (shares.cmcFlexion ?? 0),
    cmcAbduction: rest.cmcAbduction + u * (shares.cmcAbduction ?? 0),
    cmcPronation: rest.cmcPronation + u * (shares.cmcPronation ?? 0),
    mcpFlexion: rest.mcpFlexion + u * (shares.mcpFlexion ?? 0),
    ipFlexion: rest.ipFlexion + u * (shares.ipFlexion ?? 0),
  };
}

/** Sampling step of the sweep parameter. At the shipped presets the tip moves
 * 15-65mm per unit sweep in plan, so samples sit 0.15-0.65mm apart and a
 * straight chord between two of them is off the path by under 0.002mm. A
 * numerical resolution, not a shape input. */
const THUMB_TIP_PATH_SWEEP_STEP = 0.01;
/** How far each half is sampled: until this much board-plane arc length, or
 * this many comfortable ranges (six times every joint's comfort range is far
 * past anything a thumb does), whichever comes first. Past the end the path
 * is continued straight along its last tangent (`boardWellPose.thumbArc.ts`).
 * Numerical bounds only: they decide where sampling stops, never the shape. */
const THUMB_TIP_PATH_MAX_LENGTH_MM = 160;
const THUMB_TIP_PATH_MAX_SWEEP = 6;
/** Finite-difference step (in sweep units) for the tangent and curvature. */
const DERIVATIVE_STEP = 1e-3;

function sampleHalf(
  input: ThumbChainInput, pitchRad: number, shares: ThumbJointSharesDeg,
): ThumbTipHalfPath {
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);
  // Hand -> board, the Rx(pointer datum pitch) the origin and normal use.
  const tipAt = (u: number): V3 => {
    const t = thumbChainForward(input, thumbPoseAtSweep(input.rest, shares, u));
    return [t[0], t[1] * cosP - t[2] * sinP, t[1] * sinP + t[2] * cosP];
  };
  const half: ThumbTipHalfPath = {
    sweep: [], sMm: [], xMm: [], yMm: [], zMm: [], tangentX: [], tangentY: [], curvaturePerMm: [],
  };
  const rest = tipAt(0);
  let previous = rest;
  let s = 0;
  for (let i = 0; ; i++) {
    const u = i * THUMB_TIP_PATH_SWEEP_STEP;
    const p = i === 0 ? rest : tipAt(u);
    s += Math.hypot(p[0] - previous[0], p[1] - previous[1]);
    const a = tipAt(u - DERIVATIVE_STEP);
    const b = tipAt(u + DERIVATIVE_STEP);
    const h = DERIVATIVE_STEP;
    const vx = (b[0] - a[0]) / (2 * h);
    const vy = (b[1] - a[1]) / (2 * h);
    const ax = (b[0] - 2 * p[0] + a[0]) / (h * h);
    const ay = (b[1] - 2 * p[1] + a[1]) / (h * h);
    const speed = Math.hypot(vx, vy);
    // A direction that moves no joint (or moves the tip only vertically)
    // has no path: keep the rest sample alone.
    if (speed < 1e-9) break;
    half.sweep.push(u);
    half.sMm.push(s);
    half.xMm.push(p[0] - rest[0]);
    half.yMm.push(p[1] - rest[1]);
    half.zMm.push(p[2] - rest[2]);
    half.tangentX.push(vx / speed);
    half.tangentY.push(vy / speed);
    half.curvaturePerMm.push((vx * ay - vy * ax) / (speed * speed * speed));
    previous = p;
    if (s >= THUMB_TIP_PATH_MAX_LENGTH_MM || u >= THUMB_TIP_PATH_MAX_SWEEP) break;
  }
  return half;
}

/**
 * The thumb tip's path under the share law, both directions from rest,
 * BOARD frame (Rx(`datumPitchDeg`), the pointer datum pitch), LEFT hand,
 * offsets from the resting tip. `shares` defaults to the ROM table's
 * (`thumbSweepShares`); a caller may pass others to probe the chain.
 */
function sampleThumbTipPath(
  input: ThumbChainInput,
  datumPitchDeg: number,
  shares: ThumbSweepSharesDeg = thumbSweepShares(input.comfort),
): ThumbTipPath {
  const pitchRad = datumPitchDeg * D;
  return {
    palmward: sampleHalf(input, pitchRad, shares.palmward),
    awayFromPalm: sampleHalf(input, pitchRad, shares.awayFromPalm),
  };
}
