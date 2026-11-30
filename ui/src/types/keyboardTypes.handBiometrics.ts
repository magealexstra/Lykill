/**
 * keyboardTypes.handBiometrics -- hand-size preset, biometric measurement and resting
 * fingertip offset types.
 */

export type HandSizePreset = 'small' | 'medium' | 'large' | 'custom';

export interface HandBiometrics {
  handLength: number; // mm (wrist crease to middle fingertip)
  palmWidth: number; // mm (across metacarpal heads 2-5)
  middleFingerLength: number; // mm (knuckle to fingertip)
  indexFingerLength: number; // mm (knuckle to fingertip)
  ringFingerLength: number; // mm (knuckle to fingertip)
  pinkyFingerLength: number; // mm (knuckle to fingertip)
  thumbLength: number; // mm (MCP to fingertip / thumb reach)
}

// Per-finger wrist-to-fingertip lengths (mm), for hand-size presets sourced from a
// directly measured subject. Optional -- only populated when the measurement record
// captured wrist-referenced (not just MCP-referenced) segment lengths.
export interface FromWristMm {
  pointer: number;
  middle: number;
  ring: number;
  pinky: number;
  thumb: number;
}

// One finger's resting fingertip offset relative to the middle fingertip, in the app's
// BOARD frame (compass): +Y away from the typist, +Z up.
// setbackMm: negative = tip behind the middle tip (toward the typist, -Y).
// heightMm: positive = above the middle tip (+Z).
// spreadMm: pad-centre-to-pad-centre lateral offset, left hand negative = toward the pinky.
// null when unmeasured: spread has no FK-chain derivation (no cited source), so the well takes
// the board's own native column pitch instead of a derived number (unlike setback/height,
// which always derive).
// The middle finger is always the datum: { setbackMm: 0, heightMm: 0, spreadMm: 0 }.
export interface FingerRestingTipOffset {
  setbackMm: number;
  heightMm: number;
  spreadMm: number | null;
}

export interface RestingTipSet {
  pointer: FingerRestingTipOffset;
  middle: FingerRestingTipOffset;
  ring: FingerRestingTipOffset;
  pinky: FingerRestingTipOffset;
  /** The measured thumb tip, same frame; absent = FK thumb origin. */
  thumb?: FingerRestingTipOffset;
}

/**
 * The user's DETAILED per-finger resting-tip
 * input, per finger, partial (either field may be set independently -- e.g. only
 * `setbackMm`, leaving `heightMm` derived). Undefined for a finger (or the whole
 * map) means "derived": `resolveEffectiveBiometrics` (`handBiometrics.layering.ts`)
 * falls through to the basic-input layer (preset resting tip rescaled by the
 * current biometrics, or the FK-chain derivation for an unmeasured preset).
 * Never validated against a lower bound -- a real shortened or missing digit must
 * pass through unchanged.
 */
export type RestingTipOverrides = Partial<Record<keyof RestingTipSet, Partial<FingerRestingTipOffset>>>;
