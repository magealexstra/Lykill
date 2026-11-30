/**
 * The hand-size presets.
 *
 * `HAND_SIZE_PRESETS`: the three presets (Small, Medium [Default], Large), read from their skra files
 * (`assets/skra/<id>-lykill-skra.json`, `skraLoader.ts`) into the record the hand's layering and the thumb read. They
 * are NOT an anthropometric benchmark table: each is the measured record of a real, individually measured hand.
 *
 * A preset's file must hold every fact its record needs (the seven hand and finger lengths, the pointer, ring and pinky
 * resting setback and height); a preset missing one stops the app at load, naming the file and the fact.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbJointToTipRowMm } from '@/data/handKinematics/handKinematics.segmentRatios';
import { HandBiometrics, FromWristMm, RestingTipSet, FingerRestingTipOffset } from '@/types/keyboardTypes.handBiometrics';
import { SKRA_FILE_SUFFIX, skraRestKeyOf, type LykillSkra, type SkraFactKey, type SkraRestDigit } from '@/types/lykillSkra';
import { loadSkra } from './skraLoader';
import { SKRA_PRESET_IDS, type SkraPresetId } from './skraLoader.presets';

export interface HandPresetDefinition {
  id: SkraPresetId;
  /** The line about the hand its file holds, or null. */
  description: string | null;
  measurements: HandBiometrics;
  // Per-finger wrist-to-fingertip lengths (mm), or null when the record does not hold all five.
  fromWristMm: FromWristMm | null;
  // Palm width at the knuckle crest (mm), or null when not measured.
  palmAtKnuckleCrestMm: number | null;
  // The thumb's measured joint-to-tip row (CMC / MCP / IP to tip, mm), or null when the
  // record has no CMC and IP lengths. When the thumb record a profile
  // resolves to carries one, the thumb chain's segments are its splits scaled to the
  // profile's thumbLength (`handBiometrics.layering.ts`), not Buryanov ratios of it.
  thumbJointToTipMm: ThumbJointToTipRowMm | null;
  // Resting fingertip offsets relative to the middle fingertip, BOARD frame (compass):
  // setbackMm negative = tip behind the middle tip (toward the typist, -Y); heightMm
  // positive = above the middle tip (+Z). Middle is always { setbackMm: 0, heightMm: 0, spreadMm: 0 }. The thumb is
  // present when the record holds its resting setback and height.
  restingTip: RestingTipSet | null;
}

/** The fact each biometric field is read from. */
export const MEASUREMENT_FACTS: Readonly<Record<keyof HandBiometrics, SkraFactKey>> = {
  handLength: 'handLengthMm',
  palmWidth: 'palmWidthMm',
  middleFingerLength: 'middleMcpToTipMm',
  indexFingerLength: 'pointerMcpToTipMm',
  ringFingerLength: 'ringMcpToTipMm',
  pinkyFingerLength: 'pinkyMcpToTipMm',
  thumbLength: 'thumbMcpToTipMm',
};

/** The wrist-to-tip fact of each digit. */
const FROM_WRIST_FACTS: Readonly<Record<keyof FromWristMm, SkraFactKey>> = {
  pointer: 'pointerWristToTipMm',
  middle: 'middleWristToTipMm',
  ring: 'ringWristToTipMm',
  pinky: 'pinkyWristToTipMm',
  thumb: 'thumbWristToTipMm',
};

/** A fact's value, or null when the profile does not hold it. */
export const factValue = (skra: Pick<LykillSkra, 'facts'>, key: SkraFactKey): number | null => skra.facts[key]?.value ?? null;

/** A digit's resting tip from a profile's facts: setback and height both entered, spread entered or null; else null. */
function restingTipOfFacts(skra: Pick<LykillSkra, 'facts'>, digit: SkraRestDigit): FingerRestingTipOffset | null {
  const setbackMm = factValue(skra, skraRestKeyOf(digit, 'setbackMm'));
  const heightMm = factValue(skra, skraRestKeyOf(digit, 'heightMm'));
  if (setbackMm === null || heightMm === null) return null;
  return { setbackMm, heightMm, spreadMm: factValue(skra, skraRestKeyOf(digit, 'spreadMm')) };
}

/** The preset `id`'s record, read from its skra file; throws naming the file and the missing fact. */
function presetRecordOfSkra(id: SkraPresetId, skra: LykillSkra): HandPresetDefinition {
  const file = `${id}${SKRA_FILE_SUFFIX}`;
  const required = (key: SkraFactKey): number => {
    const value = factValue(skra, key);
    if (value === null) throw new Error(`${file}: facts.${key}: a preset must hold this fact.`);
    return value;
  };
  const measurements = Object.fromEntries(
    (Object.keys(MEASUREMENT_FACTS) as (keyof HandBiometrics)[]).map((field) => [field, required(MEASUREMENT_FACTS[field])]),
  ) as unknown as HandBiometrics;
  const wrist = (Object.keys(FROM_WRIST_FACTS) as (keyof FromWristMm)[]).map((digit) => [digit, factValue(skra, FROM_WRIST_FACTS[digit])] as const);
  const fromWristMm = wrist.every(([, value]) => value !== null) ? (Object.fromEntries(wrist) as unknown as FromWristMm) : null;
  const cmcToTipMm = factValue(skra, 'thumbCmcToTipMm');
  const ipToTipMm = factValue(skra, 'thumbIpToTipMm');
  const fingerRest = (digit: Exclude<SkraRestDigit, 'thumb'>): FingerRestingTipOffset => {
    const rest = restingTipOfFacts(skra, digit);
    if (!rest) throw new Error(`${file}: facts.${digit}Rest: a preset must hold the resting setback and height.`);
    return rest;
  };
  const thumbRest = restingTipOfFacts(skra, 'thumb');
  return {
    id,
    description: skra.description,
    measurements,
    fromWristMm,
    palmAtKnuckleCrestMm: factValue(skra, 'palmAtKnuckleCrestMm'),
    thumbJointToTipMm: cmcToTipMm !== null && ipToTipMm !== null
      ? { cmcToTipMm, mcpToTipMm: measurements.thumbLength, ipToTipMm }
      : null,
    restingTip: {
      pointer: fingerRest('pointer'),
      middle: { setbackMm: 0, heightMm: 0, spreadMm: 0 },
      ring: fingerRest('ring'),
      pinky: fingerRest('pinky'),
      ...(thumbRest ? { thumb: thumbRest } : {}),
    },
  };
}

// All three are measured records. A Medium resting-tip field that falls outside the span of Small and Large is eased
// to the value interpolated by hand length (190 is 37.5% of the way from 172 to 220); the measured values: pointer
// height 8 (eased 11.25), ring spread -19 (eased -16.1), pinky height 28 (eased 20), thumb spread 62 (eased 66.9).
// Every record's resting heights reach the well through the Height Disparity slider (`heightDisparityScale`), and its
// setbacks through Stagger Disparity (`staggerDisparityScale`).
export const HAND_SIZE_PRESETS: Record<SkraPresetId, HandPresetDefinition> = Object.fromEntries(
  SKRA_PRESET_IDS.map((id) => [id, presetRecordOfSkra(id, loadSkra(id))]),
) as Record<SkraPresetId, HandPresetDefinition>;
