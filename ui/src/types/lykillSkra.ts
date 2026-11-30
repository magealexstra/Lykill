/**
 * The `<name>-lykill-skra.json` schema, "a register of personal details": one person's hand as a file. The schema is
 * this type, as the board's is `lykillBoard.ts`. The file's name is the profile's name: `jessica-lykill-skra.json` is
 * listed as Jessica. `small`, `medium` and `large` are the three shipped presets; every other name is a personal
 * profile.
 *
 * Two parts:
 * - FACTS: whatever measurements the person entered, in mm, nothing required. Each carries how it was entered: typed
 *   from calipers or a ruler (`measured`) or set with a quick-build slider (`quick`). A fact not entered is null.
 * - PREFERENCES: the person's settings that act on the facts. A preference not set is null, and picking the profile
 *   leaves that setting as it stands.
 *
 * A field missing from a file reads as null and is written at the next save, never refused.
 *
 * Frames: the resting fingertip positions are against the middle fingertip, the board frame: spread side to side
 * (negative toward the pinky on a left hand), setback negative behind the middle tip (toward the typist), height
 * positive above it. The middle fingertip is the datum and has no resting entry.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ExtendedColumnCode } from './keyboardTypes.anatomicalColumn';

/** The file name every skra ends in; the part before it is the profile's id. */
export const SKRA_FILE_SUFFIX = '-lykill-skra.json';

/** How a fact was entered: typed from a measurement, or set with a quick-build slider. */
export type SkraEntry = 'measured' | 'quick';

/** One entered measurement, mm. */
export interface SkraFact {
  value: number;
  entry: SkraEntry;
}

/**
 * Every fact a skra can hold, in the measurement window's order:
 * - the hand: length (wrist crease to middle tip), palm width (across the metacarpal heads), palm at the knuckle crest;
 * - per finger (pointer, middle, ring, pinky): wrist crease, big knuckle (MCP), middle knuckle (PIP) and end knuckle
 *   (DIP) to the tip;
 * - the thumb: wrist crease, base joint (CMC), big knuckle (MCP) and end knuckle (IP) to the tip;
 * - the resting tip of the pointer, ring, pinky and thumb against the middle tip: spread, setback and height;
 */
export const SKRA_FACT_KEYS = [
  'handLengthMm',
  'palmWidthMm',
  'palmAtKnuckleCrestMm',
  'pointerWristToTipMm',
  'pointerMcpToTipMm',
  'pointerPipToTipMm',
  'pointerDipToTipMm',
  'middleWristToTipMm',
  'middleMcpToTipMm',
  'middlePipToTipMm',
  'middleDipToTipMm',
  'ringWristToTipMm',
  'ringMcpToTipMm',
  'ringPipToTipMm',
  'ringDipToTipMm',
  'pinkyWristToTipMm',
  'pinkyMcpToTipMm',
  'pinkyPipToTipMm',
  'pinkyDipToTipMm',
  'thumbWristToTipMm',
  'thumbCmcToTipMm',
  'thumbMcpToTipMm',
  'thumbIpToTipMm',
  'pointerRestSpreadMm',
  'pointerRestSetbackMm',
  'pointerRestHeightMm',
  'ringRestSpreadMm',
  'ringRestSetbackMm',
  'ringRestHeightMm',
  'pinkyRestSpreadMm',
  'pinkyRestSetbackMm',
  'pinkyRestHeightMm',
  'thumbRestSpreadMm',
  'thumbRestSetbackMm',
  'thumbRestHeightMm',
] as const;

export type SkraFactKey = (typeof SKRA_FACT_KEYS)[number];

/** The facts: every key present once read, null where nothing was entered. */
export type SkraFacts = Record<SkraFactKey, SkraFact | null>;

/** The digits with a resting tip entry (the middle tip is the datum). */
export type SkraRestDigit = 'pointer' | 'ring' | 'pinky' | 'thumb';

/** A resting tip's three axes. */
export type SkraRestAxis = 'spreadMm' | 'setbackMm' | 'heightMm';

/** The fact key of one digit's resting axis. */
export const skraRestKeyOf = (digit: SkraRestDigit, axis: SkraRestAxis): SkraFactKey =>
  `${digit}Rest${axis.charAt(0).toUpperCase()}${axis.slice(1)}` as SkraFactKey;

/** The four fingers a column's arc belongs to. */
export type SkraArcFinger = 'pointer' | 'middle' | 'ring' | 'pinky';

/** The arc offset's range, degrees per row: 0 lays the finger's own curve. */
export const SKRA_ARC_OFFSET_RANGE_DEG = { min: -10, max: 10 } as const;

/** A column's arc offset, whole degrees per row step on each side of its home key: `near` for the steps toward the
 * typist, `far` for the steps away. */
export interface ArcOffsetDeg {
  near: number;
  far: number;
}

/** The two sides of a column's arc offset, in the order the card and the file list them. */
export const ARC_OFFSET_SIDES: readonly (keyof ArcOffsetDeg)[] = ['near', 'far'];

/** The splay's range, degrees: 0 leaves the column straight. */
export const SKRA_SPLAY_RANGE_DEG = { min: -10, max: 10 } as const;

/** The splay's step, degrees: a splay is a whole number of steps. */
export const SKRA_SPLAY_STEP_DEG = 0.5;

/** The digits a tip offset belongs to: the four fingers and the thumb. */
export type TipDigit = 'pointer' | 'middle' | 'ring' | 'pinky' | 'thumb';

/** The tip digits, in the file's order. */
export const TIP_DIGITS: readonly TipDigit[] = ['pointer', 'middle', 'ring', 'pinky', 'thumb'];

/** What a fingertip dot stands for: a digit, or an extended column by its code (its own dot, linked to its finger's
 * or not). */
export type TipTarget = TipDigit | ExtendedColumnCode;

/**
 * One tip offset, mm, in the left hand's frame before the tent (a right hand is its mirror): spread sideways, positive
 * toward the board's centre; setback along the column, positive away from the typist; height, positive up.
 */
export interface TipOffsetMm {
  spreadMm: number;
  setbackMm: number;
  heightMm: number;
}

/** An extended column's tip offset: its own, and whether it follows its finger's instead (linked, the default). */
interface ExtendedTipOffset {
  linked: boolean;
  offset: TipOffsetMm;
}

/**
 * Where a person rests each fingertip against where the hand model puts it: one offset per digit, and each extended
 * column's own with its link to its finger. An extended column with no entry is linked.
 */
export interface TipOffsets {
  digits: Record<TipDigit, TipOffsetMm>;
  extended: Partial<Record<ExtendedColumnCode, ExtendedTipOffset>>;
}

/**
 * The person's settings that act on the facts, each null when the profile does not set it.
 * - `rowGapMm`, `columnGapMm`: the space between the rows of a column and between the columns.
 * - `heightDisparityScale`, `staggerDisparityScale`: how much of each finger's resting height and setback the well
 *   keeps, 0 to 1.
 * - `fingerArcOffsetDeg`: each finger's column arc offset (`ArcOffsetDeg`), a near and a far figure, degrees per row,
 *   -10 to +10 in whole degrees: every row step beyond the home key turns that much more toward the hand (less below
 *   0), never below a flat column, the home key fixed; the steps toward the typist take the near figure, the steps
 *   away the far one. An extended column takes its finger's.
 * - `fingerSplayDeg`: each finger's column splay, half degrees, -10 to +10: the whole column yawed about its home
 *   key's up axis in the hand's frame before the tent, positive turning its far end away from the pointer side (toward
 *   the pinky side of the hand), the home key standing. An extended column takes its finger's.
 * - `extendedSplayDeg`: an unlinked extended column's own splay in place of its finger's, by column code; a column with
 *   no entry, or linked, takes its finger's.
 * - `tipOffsets`: where the person rests each fingertip and the thumb tip against the hand model's rest (`TipOffsets`):
 *   a finger's setback turns its column about its knuckle, its height lifts the column, its spread moves it sideways
 *   and pushes the columns beyond it; the thumb's moves the cluster's anchor.
 */
export interface SkraPreferences {
  rowGapMm: number | null;
  columnGapMm: number | null;
  heightDisparityScale: number | null;
  staggerDisparityScale: number | null;
  fingerArcOffsetDeg: Record<SkraArcFinger, ArcOffsetDeg> | null;
  fingerSplayDeg: Record<SkraArcFinger, number> | null;
  extendedSplayDeg: Partial<Record<ExtendedColumnCode, number>> | null;
  tipOffsets: TipOffsets | null;
}

/** The preference keys, in the file's order. */
export const SKRA_PREFERENCE_KEYS: readonly (keyof SkraPreferences)[] = [
  'rowGapMm',
  'columnGapMm',
  'heightDisparityScale',
  'staggerDisparityScale',
  'fingerArcOffsetDeg',
  'fingerSplayDeg',
  'extendedSplayDeg',
  'tipOffsets',
];

/** One skra file. */
export interface LykillSkra {
  /** The profile's name, as the list shows it; its id (and its file's name) is the name's slug (`fileIdOf`). */
  name: string;
  /** A line about the hand, shown under the profile's name; null for none. */
  description: string | null;
  facts: SkraFacts;
  preferences: SkraPreferences;
}
