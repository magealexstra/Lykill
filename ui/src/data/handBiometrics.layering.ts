/**
 * Biometric layering: the effective resting-tip resolution.
 *
 * A three-layer resolution of the per-finger resting-tip offset (setback/height, middle-relative) that feeds the
 * hand kinematics solver's anchors:
 *
 *   1. Preset (`HAND_SIZE_PRESETS`, read from the preset skra files): a complete measured record per size.
 *   2. Basic inputs (the `HandBiometrics` measurements of the profile in hand -- per-finger lengths, palm width,
 *      etc.) RESCALE every derived value.
 *   3. Detailed inputs (`RestingTipOverrides`, per finger, per field: a personal profile's resting tips and the
 *      Resting Tip Position sliders) REPLACE the layer-2 value for that finger/field.
 *
 * Nothing is required at any layer; an empty or undefined input at layer 2 or 3 derives from the layer above.
 * NO lower bounds are applied anywhere in this file -- a 0mm or very short finger, or a resting tip far behind
 * the middle, passes through unchanged (a person with a shortened or missing digit). The middle finger is
 * always the { setbackMm: 0, heightMm: 0 } datum at every layer.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { HAND_SIZE_PRESETS } from '@/data/handBiometrics';
import {
  deriveThumbSegmentsFromMeasuredRow,
  type ThumbJointToTipRowMm,
} from '@/data/handKinematics/handKinematics.segmentRatios';
import type { ThumbSegmentLengthsMm } from '@/data/handKinematics/handKinematics.types';
import { HandBiometrics, HandSizePreset, RestingTipSet, RestingTipOverrides } from '@/types/keyboardTypes.handBiometrics';

/**
 * The layered resting-tip set plus, beside the thumb entry, the thumb chain's
 * measured segments (`RestingTipOffsetsMm.thumbSegmentsMm`): present when the
 * thumb record the profile resolves to carries a joint-to-tip row
 * (`HandPresetDefinition.thumbJointToTipMm`).
 */
type EffectiveRestingTipSet = RestingTipSet & { thumbSegmentsMm?: ThumbSegmentLengthsMm };

/** The four fingers; the measured thumb is layered separately. */
type RestingTipFinger = Exclude<keyof RestingTipSet, 'thumb'>;
const FINGER_KEYS: ReadonlyArray<RestingTipFinger> = ['pointer', 'middle', 'ring', 'pinky'] as const;

/** Maps a resting-tip finger key onto its `HandBiometrics` per-finger length field. Middle has no mapping -- it is never rescaled (always the zero datum). */
const FINGER_LENGTH_FIELD: Partial<Record<RestingTipFinger, keyof HandBiometrics>> = {
  pointer: 'indexFingerLength',
  ring: 'ringFingerLength',
  pinky: 'pinkyFingerLength',
};

export interface EffectiveBiometrics {
  /** Layer 2 (basic inputs), passed through unchanged -- already the effective per-finger measurements. */
  measurements: HandBiometrics;
  /** The fully layered effective resting-tip set, middle-relative, mm (plus the thumb's measured segments, when resolved). */
  restingTip: EffectiveRestingTipSet;
  /**
   * Where the thumb entry in `restingTip` came from. `'measured'` -- this
   * profile's OWN preset record carries a thumb (every preset: small, medium
   * and large), rescaled by its own thumbLength ratio; `'scaled'` -- borrowed
   * from the nearest record and scaled by `resolveThumbTipScaleRatio`.
   * `solveHandKinematics` reads this to set `ThumbClusterPlacement.originSource`.
   */
  thumbSource: 'measured' | 'scaled';
}

/** The preset record closest to `handLengthMm` by hand length among those with a measured resting tip. */
function nearestMeasuredRecordId(handLengthMm: number): Exclude<HandSizePreset, 'custom'> | null {
  return nearestRecordId(handLengthMm, (def) => def.restingTip != null);
}

/**
 * Rescales a baseline record's four fingers, per finger, by the ratio of the
 * finger's current length to the baseline's own. The thumb is not rescaled
 * here: it resolves independently (`resolveThumbRestingTip`) against its own
 * nearest-thumb-record lookup.
 */
function rescaleRestingTip(
  baseline: RestingTipSet,
  baselineMeasurements: HandBiometrics,
  currentBiometrics: HandBiometrics
): RestingTipSet {
  const result = {} as RestingTipSet;
  for (const finger of FINGER_KEYS) {
    if (finger === 'middle') {
      result.middle = { setbackMm: 0, heightMm: 0, spreadMm: 0 };
      continue;
    }
    const lengthField = FINGER_LENGTH_FIELD[finger]!;
    const baselineLengthMm = baselineMeasurements[lengthField];
    const currentLengthMm = currentBiometrics[lengthField];
    const ratio = baselineLengthMm > 0 ? currentLengthMm / baselineLengthMm : 1;
    const baselineSpread = baseline[finger].spreadMm;
    result[finger] = {
      setbackMm: baseline[finger].setbackMm * ratio,
      heightMm: baseline[finger].heightMm * ratio,
      spreadMm: baselineSpread == null ? null : baselineSpread * ratio,
    };
  }
  return result;
}

/**
 * Layer 2 (basic inputs): resolves the resting-tip set BEFORE detailed overrides.
 *
 * - A preset with a measured record (every preset: small, medium, large):
 *   rescales that record per finger by the ratio of the finger's CURRENT length
 *   (`basicBiometrics`) to the preset's OWN baseline length for that finger
 *   (`presetDef.measurements`). A finger whose length is unchanged from the
 *   preset rescales by exactly 1.0 (byte-identical to the record), which keeps
 *   `setHandSizePreset` round trips exact.
 * - The `'custom'` preset (no baseline to rescale against): rescales the NEAREST
 *   MEASURED record (picked by comparing `basicBiometrics.handLength` against each
 *   record's own `handLength`, `nearestMeasuredRecordId`) by the ratio of the
 *   CURRENT finger length to that record's OWN length for the same finger, for
 *   all three of spread, setback and height -- the same per-finger rescale as
 *   above, against a borrowed baseline.
 */
function resolveBasicLayerRestingTip(presetId: HandSizePreset, basicBiometrics: HandBiometrics): RestingTipSet {
  const presetDef = presetId === 'custom' ? null : HAND_SIZE_PRESETS[presetId];

  if (presetDef?.restingTip) {
    return rescaleRestingTip(presetDef.restingTip, presetDef.measurements, basicBiometrics);
  }

  const nearestRecord = HAND_SIZE_PRESETS[nearestMeasuredRecordId(basicBiometrics.handLength)!];
  return rescaleRestingTip(nearestRecord.restingTip!, nearestRecord.measurements, basicBiometrics);
}

// =============================================================================
// THUMB tip resolution, independent of the fingers.
// =============================================================================

/** Inputs `resolveThumbTipScaleRatio` needs from a profile (the currently
 * active hand, or a candidate record), never the whole `HandPresetDefinition`
 * -- keeps the ratio function free of a preset table. */
interface ThumbTipScaleBasis {
  /** This profile's own from-wrist thumb length (mm), or null when the
   * profile carries no wrist-referenced measurement at all (custom). */
  fromWristThumbMm: number | null;
  /** This profile's thumbLength (MCP-to-tip), mm. Always present. */
  thumbLengthMm: number;
}

/**
 * The ratio a BORROWED thumb tip record scales by, when resolving the thumb
 * for a profile whose own preset record is not used (`custom`). Wrist-to-thumb-tip
 * length when BOTH the current profile and the record carry one (small 114 /
 * large 140 = 0.814), else `thumbLength` (small 65 / large 85 = 0.765). Pure
 * function: no store/preset imports.
 */
function resolveThumbTipScaleRatio(
  current: ThumbTipScaleBasis,
  record: ThumbTipScaleBasis
): { ratio: number } {
  if (current.fromWristThumbMm != null && record.fromWristThumbMm != null && record.fromWristThumbMm > 0) {
    return { ratio: current.fromWristThumbMm / record.fromWristThumbMm };
  }
  const ratio = record.thumbLengthMm > 0 ? current.thumbLengthMm / record.thumbLengthMm : 1;
  return { ratio };
}

type PresetRecord = (typeof HAND_SIZE_PRESETS)[Exclude<HandSizePreset, 'custom'>];

/**
 * The nearest preset record, by `handLength` distance, among those `carries`
 * accepts, searched generically over every entry in `HAND_SIZE_PRESETS`.
 * Returns null only if no preset qualifies.
 */
function nearestRecordId(
  handLengthMm: number, carries: (def: PresetRecord) => boolean,
): Exclude<HandSizePreset, 'custom'> | null {
  let bestId: Exclude<HandSizePreset, 'custom'> | null = null;
  let bestDelta = Infinity;
  for (const id of Object.keys(HAND_SIZE_PRESETS) as Array<Exclude<HandSizePreset, 'custom'>>) {
    const def = HAND_SIZE_PRESETS[id];
    if (!carries(def)) continue;
    const delta = Math.abs(handLengthMm - def.measurements.handLength);
    if (delta < bestDelta) {
      bestDelta = delta;
      bestId = id;
    }
  }
  return bestId;
}

/**
 * The nearest record that carries a measured thumb tip (`restingTip.thumb`):
 * small, medium and large, every preset; a custom profile borrows the nearest
 * by hand length.
 */
function nearestThumbRecordId(handLengthMm: number): Exclude<HandSizePreset, 'custom'> | null {
  return nearestRecordId(handLengthMm, (def) => Boolean(def.restingTip?.thumb));
}

/**
 * The joint-to-tip row the thumb chain's segments come from -- the profile's
 * own record's when it has one, else the nearest record that does (medium and
 * large carry one: small borrows medium's, the nearer by hand length).
 * Decoupled from the tip record: small's own thumb tip is measured but it has
 * no joint-to-tip row, and falling back to Buryanov ratios there would move
 * the thumb tip path, which a tip remeasure must not do. The row is scaled to
 * this profile's `thumbLength` either way (`measuredThumbSegments`), so the
 * record only supplies proportions and the metacarpal.
 */
function thumbJointRowFor(presetDef: PresetRecord | null, handLengthMm: number): ThumbJointToTipRowMm | null {
  if (presetDef?.thumbJointToTipMm) return presetDef.thumbJointToTipMm;
  const rowId = nearestRecordId(handLengthMm, (def) => def.thumbJointToTipMm != null);
  return rowId ? HAND_SIZE_PRESETS[rowId].thumbJointToTipMm : null;
}

/**
 * The thumb chain's segments from a record's measured joint-to-tip row, or
 * undefined when the record has none (the chain then falls back to Buryanov
 * ratios of `thumbLength`). Scaled by the thumbLength branch of
 * `resolveThumbTipScaleRatio` -- this profile's `thumbLength` over the row's
 * own MCP-to-tip -- so the chain's MCP-to-tip always equals the profile's
 * measured `thumbLength` and the record supplies the proportions and the
 * metacarpal. Not the wrist branch the TIP uses at small (114 / 140 = 0.814):
 * that would make the small chain 69.2 mm MCP-to-tip against its measured 65,
 * and the thumb chain's rest radius would stop being one factor of
 * `thumbLength`.
 */
function measuredThumbSegments(
  row: ThumbJointToTipRowMm | null,
  thumbLengthMm: number,
): ThumbSegmentLengthsMm | undefined {
  if (!row) return undefined;
  const { ratio } = resolveThumbTipScaleRatio(
    { fromWristThumbMm: null, thumbLengthMm },
    { fromWristThumbMm: null, thumbLengthMm: row.mcpToTipMm },
  );
  return deriveThumbSegmentsFromMeasuredRow(row, ratio);
}

interface ThumbResolution {
  thumb: NonNullable<RestingTipSet['thumb']>;
  /** The chain segments from the same record, scaled by the same ratio as the tip. */
  segmentsMm?: ThumbSegmentLengthsMm;
  source: 'measured' | 'scaled';
}

/**
 * Resolves the thumb's layer-2 (basic-input) resting tip, independently of
 * `resolveBasicLayerRestingTip`'s finger resolution (which can borrow a
 * THUMBLESS baseline for a custom profile's fingers).
 *
 * - This profile's OWN preset record carries a thumb (every preset: small,
 *   medium and large): rescale it by this profile's own thumbLength ratio,
 *   exactly as a finger rescales against its own preset baseline. Source
 *   `'measured'`.
 * - Otherwise (`custom`): borrow the nearest record that HAS a thumb
 *   (`nearestThumbRecordId`) and scale spread, setback AND height by
 *   `resolveThumbTipScaleRatio`, so the thumb tip's height scales like its plan.
 *   Source `'scaled'`.
 *
 * In both cases the thumb chain's segments come from a measured joint-to-tip
 * row (`thumbJointToTipMm`, `measuredThumbSegments`) -- the profile's own,
 * else the nearest record's that has one (`thumbJointRowFor`); with no row
 * anywhere `segmentsMm` is absent and the chain falls back to Buryanov.
 */
function resolveThumbRestingTip(presetId: HandSizePreset, basicBiometrics: HandBiometrics): ThumbResolution {
  const presetDef = presetId === 'custom' ? null : HAND_SIZE_PRESETS[presetId];

  if (presetDef?.restingTip?.thumb) {
    const ownThumb = presetDef.restingTip.thumb;
    const baselineThumbMm = presetDef.measurements.thumbLength;
    const ratio = baselineThumbMm > 0 ? basicBiometrics.thumbLength / baselineThumbMm : 1;
    return {
      thumb: {
        setbackMm: ownThumb.setbackMm * ratio,
        heightMm: ownThumb.heightMm * ratio,
        spreadMm: ownThumb.spreadMm == null ? null : ownThumb.spreadMm * ratio,
      },
      segmentsMm: measuredThumbSegments(
        thumbJointRowFor(presetDef, basicBiometrics.handLength), basicBiometrics.thumbLength,
      ),
      source: 'measured',
    };
  }

  const record = HAND_SIZE_PRESETS[nearestThumbRecordId(basicBiometrics.handLength)!];
  const recordThumb = record.restingTip!.thumb!;
  const { ratio } = resolveThumbTipScaleRatio(
    { fromWristThumbMm: presetDef?.fromWristMm?.thumb ?? null, thumbLengthMm: basicBiometrics.thumbLength },
    { fromWristThumbMm: record.fromWristMm?.thumb ?? null, thumbLengthMm: record.measurements.thumbLength }
  );
  return {
    thumb: {
      setbackMm: recordThumb.setbackMm * ratio,
      heightMm: recordThumb.heightMm * ratio,
      spreadMm: recordThumb.spreadMm == null ? null : recordThumb.spreadMm * ratio,
    },
    segmentsMm: measuredThumbSegments(
      thumbJointRowFor(record, basicBiometrics.handLength), basicBiometrics.thumbLength,
    ),
    source: 'scaled',
  };
}

/**
 * The layering entry point: resolves the effective biometric set (measurements
 * pass through; resting tip is layered preset -> basic -> detailed).
 *
 * @param presetId The active hand-size preset (`state.handSizePreset`). `'custom'`
 *   has no preset baseline -- it rescales the nearest measured record.
 * @param basicBiometrics The current effective `HandBiometrics` (`state.biometrics`)
 *   -- already the basic-input layer, whether a preset's measurements or a
 *   personal profile's. Passed through unchanged as `measurements`.
 * @param detailedOverrides The user's per-finger detailed resting-tip overrides
 *   (`state.restingTipOverrides`), if any. Each finger's `setbackMm`/`heightMm` is
 *   independently optional; whichever field is present stands over the basic-layer
 *   value for that field only, never clamped.
 */
export function resolveEffectiveBiometrics(
  presetId: HandSizePreset,
  basicBiometrics: HandBiometrics,
  detailedOverrides?: RestingTipOverrides
): EffectiveBiometrics {
  const basicLayer = resolveBasicLayerRestingTip(presetId, basicBiometrics);

  const restingTip = {} as EffectiveRestingTipSet;
  for (const finger of FINGER_KEYS) {
    if (finger === 'middle') {
      restingTip.middle = { setbackMm: 0, heightMm: 0, spreadMm: 0 };
      continue;
    }
    const override = detailedOverrides?.[finger];
    const basic = basicLayer[finger];
    restingTip[finger] = {
      setbackMm: override?.setbackMm ?? basic.setbackMm,
      heightMm: override?.heightMm ?? basic.heightMm,
      spreadMm: override?.spreadMm ?? basic.spreadMm,
    };
  }

  // The thumb resolves on its OWN layer-2 baseline (`resolveThumbRestingTip`, independent of the finger
  // borrow above), then the same detailed-override rule applies on top: `restingTipOverrides.thumb` stands over
  // it per field like a finger's.
  const thumbResolution = resolveThumbRestingTip(presetId, basicBiometrics);
  const thumbOverride = detailedOverrides?.thumb;
  const basicThumb = thumbResolution.thumb;
  restingTip.thumb = {
    setbackMm: thumbOverride?.setbackMm ?? basicThumb.setbackMm,
    heightMm: thumbOverride?.heightMm ?? basicThumb.heightMm,
    spreadMm: thumbOverride?.spreadMm ?? basicThumb.spreadMm,
  };
  // A tip override moves the tip, never the chain; the splits stay the resolved record's. Set only when present, so a set without them
  // carries no `thumbSegmentsMm` key at all.
  if (thumbResolution.segmentsMm) {
    restingTip.thumbSegmentsMm = thumbResolution.segmentsMm;
  }

  return { measurements: basicBiometrics, restingTip, thumbSource: thumbResolution.source };
}
