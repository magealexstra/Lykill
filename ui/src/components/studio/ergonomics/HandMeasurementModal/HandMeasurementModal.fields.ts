/**
 * The measurement window's field registry: one entry per typed fact of the profile (`types/lykillSkra.ts`), keyed by
 * the fact, in the window's step order, with its label, its landmarks and the left-hand diagram's points.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { skraRestKeyOf, type SkraFactKey, type SkraRestAxis, type SkraRestDigit } from '@/types/lykillSkra';

export type FourFingerDigit = 'pointer' | 'middle' | 'ring' | 'pinky';
export type Digit = FourFingerDigit | 'thumb';

/**
 * The method banner restated on every step of the form: bend the finger at the knuckle being measured to
 * isolate that joint, then measure outside-of-knuckle to the fleshy tip. Wrist-to-tip and the hand overall
 * (Step 1) stay flat, palm down.
 */
export const HAND_MEASUREMENT_METHOD_BANNER =
  'Left hand, calipers or a ruler. Bend the finger at the knuckle you are measuring from, ' +
  'so that joint stands out on its own, then measure along the back of the finger from the ' +
  'outside of that knuckle to the fleshy tip. Wrist-to-tip and the hand overall are measured ' +
  'with the hand flat, palm down.';

/** Step 4's prescriptive note, every resting field's landmark text. */
export const HAND_MEASUREMENT_RESTING_NOTE = 'align the knuckle tops, not where the tips fall today';

/** The landmark descriptions, keyed by landmark kind. */
const HAND_LANDMARK_TEXT = {
  wristCrease: 'the line where the palm meets the forearm, at the middle of the wrist.',
  mcp: 'where the finger joins the hand; the one that stands up in a fist.',
  pip: 'the next joint out along the finger, the middle of the three.',
  dip: 'the last joint, nearest the tip.',
  thumbCmc: 'the bony bump where the thumb column meets the wrist.',
  thumbMcp: "where the thumb's free part joins the hand.",
  thumbIp: "the thumb's other joint, near the tip.",
  palmWidth: 'widest, just below the knuckles, outside edge to outside edge',
  palmAtKnuckleCrest: 'the same width across the ridge of the four big knuckles',
} as const;

/** A landmark id for the left-hand diagram: a fixed single point, or a per-digit point. */
export type HandLandmarkId =
  | 'wristCrease'
  | `mcp:${Digit}`
  | `pip:${FourFingerDigit}`
  | `dip:${FourFingerDigit}`
  | 'cmc:thumb'
  | 'ip:thumb'
  | `tip:${Digit}`;

/**
 * The typed values a window holds (or reads from a profile's facts), keyed by fact; undefined means "not entered".
 */
export type HandMeasurementValues = Partial<Record<SkraFactKey, number>>;

export type HandMeasurementFieldId = SkraFactKey;

export interface HandMeasurementField {
  id: HandMeasurementFieldId;
  group: 'hand' | 'fingers' | 'thumb' | 'resting';
  /** The digit this field belongs to; undefined for the three whole-hand Step 1 fields. */
  digit?: Digit;
  label: string;
  required: boolean;
  /** The landmark description shown beside the field. */
  landmarkText: string;
  /** [proximal-or-own-tip, distal] landmark ids for the left-hand diagram. */
  landmarkIds: readonly [HandLandmarkId, HandLandmarkId];
}

const DIGIT_LABEL: Record<Digit, string> = {
  pointer: 'Pointer',
  middle: 'Middle',
  ring: 'Ring',
  pinky: 'Pinky',
  thumb: 'Thumb',
};

/** Step 2's four required/optional rows for one four-finger digit. */
function fingerStep2Fields(digit: FourFingerDigit): HandMeasurementField[] {
  return [
    {
      id: `${digit}WristToTipMm` as HandMeasurementFieldId,
      group: 'fingers',
      digit,
      label: `${DIGIT_LABEL[digit]}: wrist to tip`,
      required: true,
      landmarkText: HAND_LANDMARK_TEXT.wristCrease,
      landmarkIds: ['wristCrease', `tip:${digit}`],
    },
    {
      id: `${digit}McpToTipMm` as HandMeasurementFieldId,
      group: 'fingers',
      digit,
      label: `${DIGIT_LABEL[digit]}: big knuckle to tip`,
      required: true,
      landmarkText: HAND_LANDMARK_TEXT.mcp,
      landmarkIds: [`mcp:${digit}`, `tip:${digit}`],
    },
    {
      id: `${digit}PipToTipMm` as HandMeasurementFieldId,
      group: 'fingers',
      digit,
      label: `${DIGIT_LABEL[digit]}: middle knuckle to tip`,
      required: false,
      landmarkText: HAND_LANDMARK_TEXT.pip,
      landmarkIds: [`pip:${digit}`, `tip:${digit}`],
    },
    {
      id: `${digit}DipToTipMm` as HandMeasurementFieldId,
      group: 'fingers',
      digit,
      label: `${DIGIT_LABEL[digit]}: end knuckle to tip`,
      required: false,
      landmarkText: HAND_LANDMARK_TEXT.dip,
      landmarkIds: [`dip:${digit}`, `tip:${digit}`],
    },
  ];
}

const RESTING_AXES: ReadonlyArray<{ axis: SkraRestAxis; label: string }> = [
  { axis: 'spreadMm', label: 'spread' },
  { axis: 'setbackMm', label: 'setback' },
  { axis: 'heightMm', label: 'height' },
];

/** Step 4's three optional axes (spread/setback/height) for one resting digit. */
function restingStep4Fields(digit: SkraRestDigit): HandMeasurementField[] {
  return RESTING_AXES.map(({ axis, label }) => ({
    id: skraRestKeyOf(digit, axis),
    group: 'resting',
    digit,
    label: `${DIGIT_LABEL[digit]}: ${label} (relative to the middle fingertip)`,
    required: false,
    landmarkText: HAND_MEASUREMENT_RESTING_NOTE,
    landmarkIds: [`tip:${digit}`, 'tip:middle'],
  }));
}

export const HAND_MEASUREMENT_FIELDS: readonly HandMeasurementField[] = [
  // Step 1: hand overall (required)
  {
    id: 'handLengthMm',
    group: 'hand',
    label: 'Hand length (wrist to middle fingertip)',
    required: true,
    landmarkText: HAND_LANDMARK_TEXT.wristCrease,
    landmarkIds: ['wristCrease', 'tip:middle'],
  },
  {
    id: 'palmWidthMm',
    group: 'hand',
    label: 'Palm width',
    required: true,
    landmarkText: HAND_LANDMARK_TEXT.palmWidth,
    landmarkIds: ['mcp:pointer', 'mcp:pinky'],
  },
  {
    id: 'palmAtKnuckleCrestMm',
    group: 'hand',
    label: 'Palm at knuckle crest',
    required: true,
    landmarkText: HAND_LANDMARK_TEXT.palmAtKnuckleCrest,
    landmarkIds: ['mcp:pointer', 'mcp:pinky'],
  },
  // Step 2: four fingers, one row each
  ...fingerStep2Fields('pointer'),
  ...fingerStep2Fields('middle'),
  ...fingerStep2Fields('ring'),
  ...fingerStep2Fields('pinky'),
  // Step 3: thumb
  {
    id: 'thumbWristToTipMm',
    group: 'thumb',
    digit: 'thumb',
    label: 'Thumb: wrist to tip',
    required: true,
    landmarkText: HAND_LANDMARK_TEXT.wristCrease,
    landmarkIds: ['wristCrease', 'tip:thumb'],
  },
  {
    id: 'thumbCmcToTipMm',
    group: 'thumb',
    digit: 'thumb',
    label: 'Thumb: base joint to tip',
    required: false,
    landmarkText: HAND_LANDMARK_TEXT.thumbCmc,
    landmarkIds: ['cmc:thumb', 'tip:thumb'],
  },
  {
    id: 'thumbMcpToTipMm',
    group: 'thumb',
    digit: 'thumb',
    label: 'Thumb: big knuckle to tip',
    required: true,
    landmarkText: HAND_LANDMARK_TEXT.thumbMcp,
    landmarkIds: ['mcp:thumb', 'tip:thumb'],
  },
  {
    id: 'thumbIpToTipMm',
    group: 'thumb',
    digit: 'thumb',
    label: 'Thumb: end knuckle to tip',
    required: false,
    landmarkText: HAND_LANDMARK_TEXT.thumbIp,
    landmarkIds: ['ip:thumb', 'tip:thumb'],
  },
  // Step 4: resting position (whole step optional)
  ...restingStep4Fields('pointer'),
  ...restingStep4Fields('ring'),
  ...restingStep4Fields('pinky'),
  ...restingStep4Fields('thumb'),
];

export const HAND_MEASUREMENT_FIELDS_BY_ID: Readonly<Record<HandMeasurementFieldId, HandMeasurementField>> =
  HAND_MEASUREMENT_FIELDS.reduce(
    (acc, field) => {
      acc[field.id] = field;
      return acc;
    },
    {} as Record<HandMeasurementFieldId, HandMeasurementField>
  );
