/**
 * Hand kinematics -- the input a solve starts from: segment lengths from a
 * hand's measurements (Buryanov ratios, `handKinematics.buryanov.ts`) and the
 * resting-tip offsets the well poses from.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  FingerKey,
  FingerSegmentLengthsMm,
  ThumbSegmentLengthsMm,
  HandKinematicsInput,
  FingerJointRomDeg,
  RestingTipOffsetsMm,
} from '@/data/handKinematics/handKinematics.types';
import { DEFAULT_THUMB_COMFORT_ARCS_DEG, PLACEHOLDER_THUMB_REST_POSE_DEG, DEFAULT_TYPING_ROM_DEG } from '@/data/handKinematics/handKinematics.typingRom';
import type { HandBiometrics } from '@/types/keyboardTypes.handBiometrics';
import { FINGER_SEGMENT_RATIOS, THUMB_SEGMENT_RATIOS, BURYANOV_METACARPAL_MM, BURYANOV_MIDDLE_RAY_SPAN_MM } from '@/data/handKinematics/handKinematics.buryanov';

/**
 * A measured thumb row: the three joint-to-tip lengths of one person's thumb,
 * mm, as a measured hand record gives them (`Reference/kinematics/`, thumb
 * table; for example CMC-to-tip 126, MCP-to-tip 85, IP-to-tip 42).
 */
export interface ThumbJointToTipRowMm {
  cmcToTipMm: number;
  mcpToTipMm: number;
  ipToTipMm: number;
}

/**
 * The thumb chain's segments from a measured row, scaled by `ratio` (the
 * layering passes the profile's thumbLength over the row's MCP-to-tip,
 * `handBiometrics.layering.ts`): metacarpal = CMC-to-tip - MCP-to-tip,
 * proximal = MCP-to-tip - IP-to-tip, distal = IP-to-tip. The example row
 * gives 41 / 43 / 42 at ratio 1. The record's method note says each length runs
 * from the proximal edge of the knuckle, so the differences slightly
 * overstate the proximal segments; taken as measured.
 */
export function deriveThumbSegmentsFromMeasuredRow(row: ThumbJointToTipRowMm, ratio: number): ThumbSegmentLengthsMm {
  return {
    metacarpal: (row.cmcToTipMm - row.mcpToTipMm) * ratio,
    proximal: (row.mcpToTipMm - row.ipToTipMm) * ratio,
    distal: row.ipToTipMm * ratio,
  };
}

/**
 * Converts a middle-relative `RestingTipOffsetsMm` set to pointer-relative Y/Z/X
 * offsets (mm): `pointerRelative = value - pointerValue`. Pointer's own entry
 * is always exactly 0 for every axis, X included, whether or not spread was
 * measured. `xMm` is null for a non-pointer finger when either its own or the
 * pointer's middle-relative spread is null (an unmeasured preset); spread has
 * no FK-chain fallback.
 */
export function toPointerRelativeRestingTip(
  restingTipMiddleRelative: RestingTipOffsetsMm
): Record<FingerKey, { yMm: number; zMm: number; xMm: number | null }> {
  const pointerMidRel = restingTipMiddleRelative.pointer;
  const keys: readonly FingerKey[] = ['pointer', 'middle', 'ring', 'pinky'] as const;
  const result = {} as Record<FingerKey, { yMm: number; zMm: number; xMm: number | null }>;
  for (const f of keys) {
    const fSpread = restingTipMiddleRelative[f].spreadMm;
    const xMm =
      f === 'pointer'
        ? 0
        : (fSpread == null || pointerMidRel.spreadMm == null ? null : fSpread - pointerMidRel.spreadMm);
    result[f] = {
      yMm: restingTipMiddleRelative[f].setbackMm - pointerMidRel.setbackMm,
      zMm: restingTipMiddleRelative[f].heightMm - pointerMidRel.heightMm,
      xMm,
    };
  }
  return result;
}

/**
 * Derives individual phalange segment lengths (mm) for a given finger from total length.
 * Applies the Buryanov Table I anthropometric ratio table.
 *
 * @param finger The finger identifier ('pointer' | 'middle' | 'ring' | 'pinky').
 * @param totalLengthMm Total MCP-to-fingertip length in mm.
 * @returns Kinematic link lengths: proximal, middle, distal (bone + pad).
 */
function deriveFingerSegments(
  finger: FingerKey,
  totalLengthMm: number
): FingerSegmentLengthsMm {
  const ratios = FINGER_SEGMENT_RATIOS[finger];
  return {
    proximal: ratios.proximal * totalLengthMm,
    middle: ratios.middle * totalLengthMm,
    distal: ratios.distal * totalLengthMm,
  };
}

/**
 * Derives individual thumb segment lengths (mm) from total thumb length.
 * Applies the Buryanov Table I thumb ratio table, for a resolved thumb record
 * with no joint-to-tip row; one with a row gives the measured splits
 * (`deriveThumbSegmentsFromMeasuredRow`).
 *
 * @param totalLengthMm Total thumb MCP-to-fingertip length in mm.
 * @returns Segment lengths: metacarpal, proximal phalanx, distal phalanx (bone + pad).
 */
function deriveThumbSegments(totalLengthMm: number): ThumbSegmentLengthsMm {
  return {
    metacarpal: THUMB_SEGMENT_RATIOS.metacarpal * totalLengthMm,
    proximal: THUMB_SEGMENT_RATIOS.proximal * totalLengthMm,
    distal: THUMB_SEGMENT_RATIOS.distal * totalLengthMm,
  };
}

/**
 * Populates hand kinematics input from HandBiometrics measurements: segment
 * lengths for all four fingers and the thumb from the ratio tables, the default
 * typing ROM and the thumb rest placeholders.
 *
 * @param biometrics Anthropometric measurements from keyboard state / user presets.
 * @param restingTipMiddleRelative The layered effective resting-tip set
 *   (`resolveEffectiveBiometrics`, `handBiometrics.layering.ts`), middle-relative.
 * @param thumbSource `EffectiveBiometrics.thumbSource` from the same layering
 *   call, carried onto `HandKinematicsInput.thumbSource` for `solveHandKinematics`
 *   to read.
 * @returns The HandKinematicsInput.
 */
export function populateHandKinematicsInputFromBiometrics(
  biometrics: HandBiometrics,
  restingTipMiddleRelative: RestingTipOffsetsMm,
  thumbSource: 'measured' | 'scaled'
): HandKinematicsInput {
  const fingerLengths: Record<FingerKey, number> = {
    pointer: biometrics.indexFingerLength,
    middle: biometrics.middleFingerLength,
    ring: biometrics.ringFingerLength,
    pinky: biometrics.pinkyFingerLength,
  };

  const keys: readonly FingerKey[] = ['pointer', 'middle', 'ring', 'pinky'] as const;
  const fingers = {} as Record<FingerKey, {
    finger: FingerKey;
    segments: FingerSegmentLengthsMm;
    rom: FingerJointRomDeg;
  }>;

  for (const f of keys) {
    fingers[f] = {
      finger: f,
      segments: deriveFingerSegments(f, fingerLengths[f]),
      rom: DEFAULT_TYPING_ROM_DEG[f],
    };
  }

  // Thumb CMC centre relative to pointer MCP [x, y, z] mm
  const thumbCmcX = 0.5 * (biometrics.palmWidth / 3);
  const thumbCmcY = -(BURYANOV_METACARPAL_MM.pointer / BURYANOV_MIDDLE_RAY_SPAN_MM) * biometrics.middleFingerLength;
  // The thumb CMC's own Z offset has no source; it is 0.
  const thumbCmcZ = 0;

  return {
    fingers: {
      fingers,
    },
    thumb: {
      // The resolved thumb record's measured splits (`resolveEffectiveBiometrics`),
      // else Buryanov ratios of thumbLength.
      segments: restingTipMiddleRelative.thumbSegmentsMm ?? deriveThumbSegments(biometrics.thumbLength),
      rest: PLACEHOLDER_THUMB_REST_POSE_DEG, // a placeholder: the CMC rest angles are unsourced
      comfort: DEFAULT_THUMB_COMFORT_ARCS_DEG,
      cmcOffsetFromPointerMcp: [thumbCmcX, thumbCmcY, thumbCmcZ],
    },
    restingTipMiddleRelative,
    thumbSource,
  };
}
