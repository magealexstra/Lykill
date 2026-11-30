/**
 * Hand kinematics -- the published anthropometric tables: Buryanov & Kotiuk
 * (2010) Table I bone lengths and the per-finger / thumb segment ratios
 * derived from them. Read by `handKinematics.segmentRatios.ts`.
 */

import type { FingerKey } from '@/data/handKinematics/handKinematics.types';

/**
 * Raw phalange bone lengths and soft tissue fingertip pad thickness (mm) from
 * Buryanov & Kotiuk 2010, Table I (66 adult radiographs, right hands).
 * Values: [proximal phalanx (pp), middle phalanx (pm), distal phalanx (pd), tip pad].
 */
export const BURYANOV_TABLE_I: Record<FingerKey, readonly [number, number, number, number]> = {
  pointer: [39.78, 22.38, 15.82, 3.84],
  middle: [44.63, 26.33, 17.40, 3.95],
  ring: [41.37, 25.65, 17.30, 3.95],
  pinky: [32.74, 18.11, 15.96, 3.73],
};

/**
 * Buryanov Table I metacarpal bone lengths (m_2..m_5), mm.
 * The pointer's sets the thumb CMC origin's Y (`populateHandKinematicsInputFromBiometrics`).
 */
export const BURYANOV_METACARPAL_MM: Record<FingerKey, number> = {
  pointer: 68.12,
  middle: 64.60,
  ring: 58.00,
  pinky: 53.69,
};

/**
 * Buryanov 3rd-ray MCP-to-tip span (mm):
 * pp (44.63) + pm (26.33) + pd (17.40) + tip pad (3.95) = 92.31 mm.
 * Scaling reference for metacarpal offsets against middle finger length.
 */
export const BURYANOV_MIDDLE_RAY_SPAN_MM = 92.31;

/**
 * Per-finger segment ratios (proximal, middle, distal+pad as fractions of total MCP-to-tip length).
 * Derived directly from Buryanov Table I:
 * - pointer: pp 39.78, pm 22.38, dist+pad 19.66, total 81.82 -> 0.486189 / 0.273527 / 0.240283
 * - middle:  pp 44.63, pm 26.33, dist+pad 21.35, total 92.31 -> 0.483480 / 0.285235 / 0.231286
 * - ring:    pp 41.37, pm 25.65, dist+pad 21.25, total 88.27 -> 0.468676 / 0.290586 / 0.240739
 * - pinky:   pp 32.74, pm 18.11, dist+pad 19.69, total 70.54 -> 0.464134 / 0.256734 / 0.279132
 */
interface FingerSegmentRatios {
  readonly proximal: number;
  readonly middle: number;
  readonly distal: number;
}

export const FINGER_SEGMENT_RATIOS: Record<FingerKey, FingerSegmentRatios> = {
  pointer: {
    proximal: 39.78 / 81.82,
    middle: 22.38 / 81.82,
    distal: (15.82 + 3.84) / 81.82,
  },
  middle: {
    proximal: 44.63 / 92.31,
    middle: 26.33 / 92.31,
    distal: (17.40 + 3.95) / 92.31,
  },
  ring: {
    proximal: 41.37 / 88.27,
    middle: 25.65 / 88.27,
    distal: (17.30 + 3.95) / 88.27,
  },
  pinky: {
    proximal: 32.74 / 70.54,
    middle: 18.11 / 70.54,
    distal: (15.96 + 3.73) / 70.54,
  },
};

/**
 * Thumb segment ratios relative to total thumb MCP-to-tip length.
 * From Buryanov Table I (ray I):
 * - 1st metacarpal: 46.22 mm
 * - proximal phalanx (pp): 31.57 mm
 * - distal phalanx (pd): 21.67 mm, tip pad: 5.67 mm -> distal link = 27.34 mm
 * Total MCP-to-tip span: 31.57 + 27.34 = 58.91 mm.
 * Ratios of MCP-to-tip:
 * - metacarpal: 46.22 / 58.91 (~0.784587)
 * - proximal:   31.57 / 58.91 (~0.535902)
 * - distal:     27.34 / 58.91 (~0.464098)
 */
interface ThumbSegmentRatios {
  readonly metacarpal: number;
  readonly proximal: number;
  readonly distal: number;
}

export const THUMB_SEGMENT_RATIOS: ThumbSegmentRatios = {
  metacarpal: 46.22 / 58.91,
  proximal: 31.57 / 58.91,
  distal: 27.34 / 58.91,
};
