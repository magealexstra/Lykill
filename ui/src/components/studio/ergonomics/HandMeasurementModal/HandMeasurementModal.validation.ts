/**
 * Hand Measurement Intake Validation, to this rule:
 *
 * "NOTHING blocks submission. A user may enter some fields, all, or none; a
 * malformed hand must never be excluded. The only hard error is a
 * non-numeric or negative entry, which is corrected inline before it is
 * stored. Everything else is a WARNING shown inline and in a count on the
 * step chip: per digit, wrist > big knuckle > middle knuckle > end knuckle
 * to tip among the values present; hand length equals the middle finger's
 * wrist-to-tip within 5 mm. Submit is always enabled; fields left empty
 * write nothing and the preset's value stands for them."
 *
 * The "negative" half of the hard-error rule scopes to the Step 1-3 caliper
 * length fields only (`hand` / `fingers` / `thumb` groups) -- Step 4's
 * resting-position spread/setback/height are signed offsets relative to the
 * middle fingertip (the store's frame: setback negative = behind middle,
 * spread negative = toward the pinky), and a real, valid hand measures
 * several of them negative. Zero is not a hard error for a length field
 * either (only "negative", not "not
 * positive") -- the chain/cross-checks below still flag a physically
 * implausible zero as a WARNING.
 *
 * Pure functions, no React. Nothing here ever blocks `isSubmittable`, which
 * returns `false` only for a genuine hard error (non-finite or negative on a
 * non-resting field).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import {
  HAND_MEASUREMENT_FIELDS_BY_ID,
  type FourFingerDigit,
  type HandMeasurementFieldId,
  type HandMeasurementValues,
} from './HandMeasurementModal.fields';

interface HandMeasurementValidationResult {
  errors: Partial<Record<HandMeasurementFieldId, string>>;
  warnings: Partial<Record<HandMeasurementFieldId, string>>;
}

const FOUR_FINGER_DIGITS: readonly FourFingerDigit[] = ['pointer', 'middle', 'ring', 'pinky'];

/** The per-finger chain, proximal to distal, one link per consecutive pair. */
const FOUR_FINGER_CHAIN: ReadonlyArray<{ suffix: 'WristToTipMm' | 'McpToTipMm' | 'PipToTipMm' | 'DipToTipMm'; label: string }> = [
  { suffix: 'WristToTipMm', label: 'wrist to tip' },
  { suffix: 'McpToTipMm', label: 'big knuckle to tip' },
  { suffix: 'PipToTipMm', label: 'middle knuckle to tip' },
  { suffix: 'DipToTipMm', label: 'end knuckle to tip' },
];

/** The thumb chain: wrist crease, base joint (CMC), big knuckle (MCP), end knuckle (IP). */
const THUMB_CHAIN: ReadonlyArray<{ id: HandMeasurementFieldId; label: string }> = [
  { id: 'thumbWristToTipMm', label: 'wrist to tip' },
  { id: 'thumbCmcToTipMm', label: 'base joint to tip' },
  { id: 'thumbMcpToTipMm', label: 'big knuckle to tip' },
  { id: 'thumbIpToTipMm', label: 'end knuckle to tip' },
];

/** hand length vs. the middle finger's own wrist-to-tip field, the rule's cross-check. */
const HAND_LENGTH_TOLERANCE_MM = 5;

/**
 * The only hard error: a non-finite or negative entry on a Step 1-3
 * caliper length field. Step 4's resting-position offsets are signed and
 * exempt (see file header).
 */
function checkHardErrors(
  values: HandMeasurementValues,
  errors: Partial<Record<HandMeasurementFieldId, string>>
): void {
  for (const id of Object.keys(values) as HandMeasurementFieldId[]) {
    const value = values[id];
    if (value === undefined) continue;
    if (HAND_MEASUREMENT_FIELDS_BY_ID[id].group === 'resting') continue;
    if (!Number.isFinite(value)) {
      errors[id] = 'Must be a number.';
    } else if (value < 0) {
      errors[id] = 'Must not be negative.';
    }
  }
}

/** Walks one digit's proximal-to-distal chain, warning on any present pair that is not strictly decreasing. */
function checkChain(
  chain: ReadonlyArray<{ id: HandMeasurementFieldId; label: string }>,
  values: HandMeasurementValues,
  warnings: Partial<Record<HandMeasurementFieldId, string>>
): void {
  let lastPresent: { id: HandMeasurementFieldId; label: string; value: number } | null = null;
  for (const link of chain) {
    const value = values[link.id];
    if (value === undefined) continue;
    if (lastPresent && !(value < lastPresent.value)) {
      warnings[link.id] = `Usually less than "${lastPresent.label}" (${lastPresent.value} mm).`;
    }
    lastPresent = { id: link.id, label: link.label, value };
  }
}

function checkFourFingerChains(
  values: HandMeasurementValues,
  warnings: Partial<Record<HandMeasurementFieldId, string>>
): void {
  for (const digit of FOUR_FINGER_DIGITS) {
    const chain = FOUR_FINGER_CHAIN.map(({ suffix, label }) => ({
      id: `${digit}${suffix}` as HandMeasurementFieldId,
      label,
    }));
    checkChain(chain, values, warnings);
  }
}

function checkHandLengthCrossCheck(
  values: HandMeasurementValues,
  warnings: Partial<Record<HandMeasurementFieldId, string>>
): void {
  const handLength = values.handLengthMm;
  const middleWristToTip = values.middleWristToTipMm;
  if (handLength === undefined || middleWristToTip === undefined) return;
  if (Math.abs(handLength - middleWristToTip) > HAND_LENGTH_TOLERANCE_MM) {
    warnings.handLengthMm =
      `Hand length (${handLength} mm) differs from the middle finger's wrist-to-tip ` +
      `(${middleWristToTip} mm) by more than ${HAND_LENGTH_TOLERANCE_MM} mm. Both are measured ` +
      'the same way -- double-check the wrist crease landmark.';
  }
}

/**
 * Validates a hand measurement intake form's current values against the
 * rule in the file header. Never mutates `values`. Only
 * `errors` can ever gate `isSubmittable` -- everything else is a warning.
 */
export function validateHandMeasurements(values: HandMeasurementValues): HandMeasurementValidationResult {
  const errors: Partial<Record<HandMeasurementFieldId, string>> = {};
  const warnings: Partial<Record<HandMeasurementFieldId, string>> = {};

  checkHardErrors(values, errors);
  checkFourFingerChains(values, warnings);
  checkChain(THUMB_CHAIN, values, warnings);
  checkHandLengthCrossCheck(values, warnings);

  return { errors, warnings };
}

/**
 * Submission is never blocked by missing or unusual data: `false` only when a genuine hard error exists (a non-numeric
 * or negative entry on a Step 1-3 field). An empty form is submittable.
 */
export function isSubmittable(values: HandMeasurementValues): boolean {
  const { errors } = validateHandMeasurements(values);
  return Object.keys(errors).length === 0;
}
