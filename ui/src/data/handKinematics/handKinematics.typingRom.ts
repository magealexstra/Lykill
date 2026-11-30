/**
 * Hand Kinematics Model -- Typing ROM Table.
 *
 * Holds:
 * 1. Full per-finger, per-joint comfortable typing Range of Motion (ROM) table.
 *    Sources:
 *    - Baker et al. 2007 Table 2 [READ] full text: rest postures during word processing.
 *    - Shimawaki et al. 2019 Table 2 [READ] full text: in vivo CT bone model cylinder
 *      grips (120mm cylinder = min open-hand comfort limit, 10mm cylinder = max curled
 *      comfort limit).
 *    - Roda-Sales, Sancho-Bru & Vergara 2022 Table 2 [READ] full text: DIP/PIP coupling
 *      slopes (k_F) in free motion.
 * 2. Default resting thumb typing pose (ThumbRestPoseDeg), made of unresolved placeholders.
 * 3. Default comfortable thumb CMC sweep half-arcs (ThumbComfortArcsDeg).
 *    Derived from Luker et al. 2013 key-pinch functional excursions referenced against
 *    Kalshoven et al. 2024 passive total arcs.
 *
 * Strictly zero emojis. Pure ASCII. 100% strict TypeScript.
 * No store imports, no React, no viewport imports.
 */

import type {
  FingerKey,
  FingerJointRomDeg,
  ThumbRestPoseDeg,
  ThumbComfortArcsDeg,
} from '@/data/handKinematics/handKinematics.types';

// =============================================================================
// Inferred / Interpolated Four-Finger ROM Placeholders
// =============================================================================

/**
 * PLACEHOLDER: Middle finger MCP rest flexion (degrees) during typing.
 * Sourced via interpolation between index (36.1 deg) and little (16.6 deg).
 * Baker et al. 2007 [READ] reported digits 2-5 progressively smaller from 2nd
 * to 5th digit; 3rd digit value is in Fig. 4a and not printed in text [INFER].
 */
const PLACEHOLDER_MIDDLE_MCP_REST_DEG = 30.0; // PLACEHOLDER

/**
 * PLACEHOLDER: Ring finger MCP rest flexion (degrees) during typing.
 * Sourced via interpolation between index (36.1 deg) and little (16.6 deg).
 * Baker et al. 2007 [READ] reported digits 2-5 progressively smaller; 4th digit
 * value is in Fig. 4a and not printed in text [INFER].
 */
const PLACEHOLDER_RING_MCP_REST_DEG = 23.0; // PLACEHOLDER

/**
 * PLACEHOLDER: Uniform PIP rest flexion (degrees) for digits 2-5 during typing.
 * Baker et al. 2007 Table 2 [READ] gives mean PIP flexion of digits 2-5, right
 * hand, as 39.8 deg (SD 10.5). Per-digit PIP values are in Fig. 4a (range 14.4-47.5
 * across all digits) and not printed in text, so 39.8 deg is applied uniformly
 * to all four fingers [INFER].
 */
const PLACEHOLDER_PIP_REST_DEG = 39.8; // PLACEHOLDER

/*
 * The DIP rest values below are the PIP rest (39.8 deg) multiplied by the DIP/PIP
 * joint coupling slope k_F in free motion.
 * Source: Roda-Sales, Sancho-Bru & Vergara 2022 Table 2 [READ] full text (PeerJ 10:e14051):
 * index 0.52 (SD 0.11, R^2 0.98), middle 0.75 (0.15, 0.96), ring 0.52 (0.11, 0.95), little 0.80 (0.13, 0.97).
 */

/**
 * PLACEHOLDER: Pointer finger DIP rest flexion (degrees) during typing.
 * Derived from Roda-Sales coupling k_F = 0.52 multiplied by PIP rest 39.8 deg [INFER]:
 * 0.52 * 39.8 = 20.696 -> 20.7 deg [RUN].
 */
const PLACEHOLDER_POINTER_DIP_REST_DEG = 20.7; // PLACEHOLDER

/**
 * PLACEHOLDER: Middle finger DIP rest flexion (degrees) during typing.
 * Derived from Roda-Sales coupling k_F = 0.75 multiplied by PIP rest 39.8 deg [INFER]:
 * 0.75 * 39.8 = 29.85 -> 29.8 deg [RUN].
 */
const PLACEHOLDER_MIDDLE_DIP_REST_DEG = 29.8; // PLACEHOLDER

/**
 * PLACEHOLDER: Ring finger DIP rest flexion (degrees) during typing.
 * Derived from Roda-Sales coupling k_F = 0.52 multiplied by PIP rest 39.8 deg [INFER]:
 * 0.52 * 39.8 = 20.696 -> 20.7 deg [RUN].
 */
const PLACEHOLDER_RING_DIP_REST_DEG = 20.7; // PLACEHOLDER

/**
 * PLACEHOLDER: Pinky finger DIP rest flexion (degrees) during typing.
 * Derived from Roda-Sales coupling k_F = 0.80 multiplied by PIP rest 39.8 deg [INFER]:
 * 0.80 * 39.8 = 31.84 -> 31.8 deg [RUN].
 */
const PLACEHOLDER_PINKY_DIP_REST_DEG = 31.8; // PLACEHOLDER

// =============================================================================
// Unresolved Thumb Rest Pose Placeholders
// =============================================================================

/**
 * PLACEHOLDER: Unresolved thumb CMC rest flexion (degrees).
 * Angle of 1st metacarpal from 3rd metacarpal in palm plane.
 * Source: Cooney et al. 1981 (JBJS, closed; only abstract seen).
 * Unresolved placeholder pending full text retrieval or direct measurement.
 */
const PLACEHOLDER_THUMB_REST_CMC_FLEXION_DEG = 48; // PLACEHOLDER

/**
 * PLACEHOLDER: Unresolved thumb CMC rest palmar abduction (degrees).
 * Angle of 1st metacarpal out of the palm plane.
 * Source: Cooney et al. 1981 (JBJS, closed; only abstract seen).
 * Unresolved placeholder pending full text retrieval or direct measurement.
 */
const PLACEHOLDER_THUMB_REST_CMC_ABDUCTION_DEG = 38; // PLACEHOLDER

/**
 * PLACEHOLDER: Unresolved thumb CMC rest pronation (degrees).
 * Rotation about the metacarpal axis (pad facing fingers).
 * Source: Cooney et al. 1981 (JBJS, closed; only abstract seen).
 * Unresolved placeholder pending full text retrieval or direct measurement.
 */
const PLACEHOLDER_THUMB_REST_CMC_PRONATION_DEG = 80; // PLACEHOLDER

/**
 * PLACEHOLDER: Unresolved thumb MCP rest flexion (degrees).
 * Source: Hume 1990 (closed) / Baker 2007 [READ] full text reports thumb MCP
 * abduction 27.7 deg and MCP flexion ~21 deg. Flagged unresolved placeholder.
 */
const PLACEHOLDER_THUMB_REST_MCP_FLEXION_DEG = 21; // PLACEHOLDER

/**
 * PLACEHOLDER: Unresolved thumb IP rest flexion (degrees).
 * Source: Hume 1990 (closed) placeholder 18 deg. Baker 2007 [READ] full text notes
 * thumb PIP/IP flexion about 20 deg less than the other digits (~20 deg).
 * Kept at 18 deg as flagged placeholder.
 */
const PLACEHOLDER_THUMB_REST_IP_FLEXION_DEG = 18; // PLACEHOLDER

// =============================================================================
// Thumb Comfort Sweep Half-Arcs Placeholders
// =============================================================================

/**
 * PLACEHOLDER: Thumb CMC flexion-extension comfortable sweep half-arc (degrees).
 * Source: Luker et al. 2013 [READ] (PMC3940744) key-pinch functional flexion excursion
 * 11.04 deg (SD 1.20) mapped as comfortable functional half-arc [INFER], referenced
 * against Kalshoven et al. 2024 [READ] (PMC11154835) passive cadaveric total flexion-extension
 * ROM 63.9 deg (0.17 of total passive arc).
 */
const PLACEHOLDER_THUMB_COMFORT_FLEX_EXT_HALF_ARC_DEG = 11.0; // PLACEHOLDER

/**
 * PLACEHOLDER: Thumb CMC palmar abduction-adduction comfortable sweep half-arc (degrees).
 * Source: Luker et al. 2013 [READ] (PMC3940744) key-pinch functional adduction excursion
 * 10.38 deg (SD 2.59) mapped as comfortable functional half-arc [INFER], referenced
 * against Kalshoven et al. 2024 [READ] (PMC11154835) passive cadaveric total abduction-adduction
 * ROM 67.3 deg (0.15 of total passive arc).
 */
const PLACEHOLDER_THUMB_COMFORT_ABD_ADD_HALF_ARC_DEG = 10.4; // PLACEHOLDER

/**
 * PLACEHOLDER: thumb MCP and IP comfortable
 * FLEXION range from the typing rest, degrees -- the palmward shares of the
 * thumb sweep (`thumbSweepShares`, `handKinematics.thumbChain.ts`). The table
 * carries no thumb MCP/IP range (no min/max, unlike the four fingers); the
 * only thumb MCP/IP values this file holds are the two rest placeholders
 * above, so those are the range: comfortable band taken as straight (0) to
 * twice the rest, symmetric about it.
 *
 * Luker et al. 2014 [READ] (Clin Orthop Relat Res 472(4):1123-1129,
 * `Reference/kinematics/Luker2014-thumb-CMC-functional-task-kinematics.pdf`),
 * Results, p. 1125, gives the controls' average ROM during lateral key pinch at
 * the thumb MCP and IP joints as 10.39 deg (SD 2.12) and 35.88 deg (SD 6.65);
 * these ranges use the rest values instead. Baker 2007 (Results 3.1: thumb MCP
 * abduction 27.7 and thumb IP "about 20 deg less" than the other digits, a
 * rest, not a range; Table 2 excludes the 1st digit), Shimawaki 2019
 * (Section 2.3: the thumb was excluded) and Kalshoven 2024 (CMC only) give
 * no thumb MCP/IP range.
 */
export const PLACEHOLDER_THUMB_MCP_FLEXION_RANGE_DEG = PLACEHOLDER_THUMB_REST_MCP_FLEXION_DEG; // PLACEHOLDER
export const PLACEHOLDER_THUMB_IP_FLEXION_RANGE_DEG = PLACEHOLDER_THUMB_REST_IP_FLEXION_DEG; // PLACEHOLDER

// =============================================================================
// Aggregated Constants
// =============================================================================

/**
 * Full resting thumb pose while typing (degrees).
 * All three CMC angles (flexion 48 deg, abduction 38 deg, pronation 80 deg) and both
 * MCP (21 deg) and IP (18 deg) angles are explicitly unresolved placeholders.
 */
export const PLACEHOLDER_THUMB_REST_POSE_DEG: ThumbRestPoseDeg = {
  cmcFlexion: PLACEHOLDER_THUMB_REST_CMC_FLEXION_DEG, // PLACEHOLDER
  cmcAbduction: PLACEHOLDER_THUMB_REST_CMC_ABDUCTION_DEG, // PLACEHOLDER
  cmcPronation: PLACEHOLDER_THUMB_REST_CMC_PRONATION_DEG, // PLACEHOLDER
  mcpFlexion: PLACEHOLDER_THUMB_REST_MCP_FLEXION_DEG, // PLACEHOLDER
  ipFlexion: PLACEHOLDER_THUMB_REST_IP_FLEXION_DEG, // PLACEHOLDER
};

/**
 * Comfortable thumb CMC sweep half-arcs (degrees) about rest pose.
 * Half-arcs of comfortable functional excursion for key-pinch tasks.
 */
export const DEFAULT_THUMB_COMFORT_ARCS_DEG: ThumbComfortArcsDeg = {
  flexExtHalfArc: PLACEHOLDER_THUMB_COMFORT_FLEX_EXT_HALF_ARC_DEG, // PLACEHOLDER
  abdAddHalfArc: PLACEHOLDER_THUMB_COMFORT_ABD_ADD_HALF_ARC_DEG, // PLACEHOLDER
};

/**
 * Full per-finger, per-joint comfortable typing Range of Motion (ROM) table (degrees).
 * Each entry specifies:
 * - min: open-hand comfort limit (from Shimawaki et al. 2019 Table 2 [READ] 120mm cylinder grip)
 * - rest: typing posture over home key (from Baker et al. 2007 [READ], interpolated [INFER],
 *   or Roda-Sales et al. 2022 [READ] coupling)
 * - max: curled comfort limit (from Shimawaki et al. 2019 Table 2 [READ] 10mm cylinder grip)
 *
 * Guaranteed invariant for all four fingers: min <= rest <= max.
 */
export const DEFAULT_TYPING_ROM_DEG: Record<FingerKey, FingerJointRomDeg> = {
  pointer: {
    mcp: { min: 32.2, rest: 36.1, max: 65.6 },
    pip: { min: 24.2, rest: PLACEHOLDER_PIP_REST_DEG, max: 105.5 }, // PLACEHOLDER
    dip: { min: 18.9, rest: PLACEHOLDER_POINTER_DIP_REST_DEG, max: 48.2 }, // PLACEHOLDER
  },
  middle: {
    mcp: { min: 22.9, rest: PLACEHOLDER_MIDDLE_MCP_REST_DEG, max: 75.9 }, // PLACEHOLDER
    pip: { min: 25.9, rest: PLACEHOLDER_PIP_REST_DEG, max: 104.8 }, // PLACEHOLDER
    dip: { min: 20.0, rest: PLACEHOLDER_MIDDLE_DIP_REST_DEG, max: 64.8 }, // PLACEHOLDER
  },
  ring: {
    mcp: { min: 15.1, rest: PLACEHOLDER_RING_MCP_REST_DEG, max: 76.6 }, // PLACEHOLDER
    pip: { min: 24.7, rest: PLACEHOLDER_PIP_REST_DEG, max: 110.5 }, // PLACEHOLDER
    dip: { min: 16.1, rest: PLACEHOLDER_RING_DIP_REST_DEG, max: 57.2 }, // PLACEHOLDER
  },
  pinky: {
    mcp: { min: 12.6, rest: 16.6, max: 64.1 },
    pip: { min: 15.2, rest: PLACEHOLDER_PIP_REST_DEG, max: 93.0 }, // PLACEHOLDER
    dip: { min: 11.9, rest: PLACEHOLDER_PINKY_DIP_REST_DEG, max: 65.8 }, // PLACEHOLDER
  },
};
