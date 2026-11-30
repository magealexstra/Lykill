/**
 * The board file's stamps: what a saved move was measured from, and the hand it was measured at.
 *
 * A saved move (a finger key's welled move, a thumb switch's or a thumb cluster's move, a key's flat Hand Pose move) is
 * an offset over a place the app computes, its default. Each one carries that default as it stood when it was saved
 * (`stamp`, an absolute place), and the hand set it sits in carries the hand the stamps were read at (`LykillHandStamp`,
 * `LykillHandSet.stamp`). At load the default is computed again at that hand; where it is not the stamp, the
 * computation changed, and the offset is solved again so the absolute place holds. A move read with no stamp is named
 * in the log and stamped at its next Save.
 *
 * Board height is cached the same way (`LykillBoardHeight`): the least height the board needs, as computed, and the
 * raise the slider adds over it.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { HandBiometrics, HandSizePreset, RestingTipOverrides } from './keyboardTypes.handBiometrics';
import type { KeyOverride } from './keyboardTypes.keyOverride';
import type { ThumbSwitchDelta } from './keyboardTypes.thumbDeltas';
import type { ArcOffsetDeg, SkraFactKey, TipOffsets } from './lykillSkra';
import type { ExtendedColumnCode } from './keyboardTypes.anatomicalColumn';
import type { FingerKey } from '../data/handKinematics/handKinematics.types';

/**
 * An absolute place a move was measured from: the key's (or the cluster's) default before any saved move, in the
 * half's untented frame, mm, and its turn as an XYZ Euler in degrees (the terms of `KeyNode.position` and
 * `KeyNode.rotation`, the turn in degrees).
 */
export interface LykillStampPose {
  position: [number, number, number];
  rotationDeg: [number, number, number];
}

/** One finger key's saved move: the six transform fields of the app's `KeyOverride` (mm, radians). */
export type LykillKeyAdjustment = Pick<KeyOverride, 'offsetX' | 'offsetY' | 'offsetZ' | 'rotX' | 'rotY' | 'rotZ'>;

/** A finger key's or a Hand Pose key's move as the file carries it: the six fields and the default it was measured from. */
export type LykillStampedKeyMove = LykillKeyAdjustment & { stamp?: LykillStampPose };

/** A thumb switch's or a thumb cluster's move as the file carries it: the six fields and the default it was measured from. */
export type LykillStampedThumbMove = ThumbSwitchDelta & { stamp?: LykillStampPose };

/**
 * A hand set's thumb moves as the file carries it (`LykillHandSet.thumb`): the store's `ThumbBoardAdjustments` with
 * each move stamped.
 */
export interface LykillThumbMoves {
  switches: Record<string, LykillStampedThumbMove>;
  clusterBySide: Partial<Record<'left' | 'right', LykillStampedThumbMove>>;
  clusterTiltDeg?: number;
}

/**
 * THE HAND A SET WAS RECORDED UNDER (`LykillHandSet.stamp`): everything the pose reads from the hand, as the pose read
 * it at the Save. For comparison only (`sameHandStamp`, whole): a set whose stamp is the hand in use was recorded under
 * it; one whose stamp is not was recorded under another hand's content (a profile edited since), and its stamps are
 * read as a changed computation. It is never laid on the board, and it names no profile: the set's key does. The
 * hand's kinematics are solved again from it, never stored.
 * - `handSizePreset`: the size preset (`custom` for a personal profile).
 * - `size`: the size the hand reads as: a size preset's own; a personal profile's, the preset nearest its hand length
 *   (the one its missing measurements are taken from). A board whose default set's profile is not on this machine
 *   opens on it.
 * - `facts`: the profile's measured facts by `SKRA_FACT_KEYS`, the value alone (how
 *   a fact was entered does not move the pose); a fact not entered is absent.
 * - `biometrics`, `restingTipOverrides`: the hand's measurements as the store layers them.
 * - `rowGapMm`, `columnGapMm`: the gaps the pose read.
 * - the three disparity scales, the arc offsets, the splays and the tip offsets AS THE POSE READS THEM: the store's
 *   Disparity and Offsets switches are not in the stamp; they are laid on the values (`effectiveDisparity`,
 *   `effectiveOffsets`), so a switch turned off reads as the neutral scales, or as no offset, and a stamp with the
 *   switch off is the same hand as one with the values set to what the switch leaves.
 */
export interface LykillHandStamp {
  handSizePreset: HandSizePreset;
  size: Exclude<HandSizePreset, 'custom'>;
  facts: Partial<Record<SkraFactKey, number>>;
  biometrics: HandBiometrics;
  restingTipOverrides?: RestingTipOverrides;
  rowGapMm: number;
  columnGapMm: number;
  heightDisparityScale: number;
  staggerDisparityScale: number;
  fingerArcOffsetDeg: Record<FingerKey, ArcOffsetDeg>;
  fingerSplayDeg: Record<FingerKey, number>;
  extendedSplayDeg: Partial<Record<ExtendedColumnCode, number>>;
  tipOffsets: TipOffsets;
}

/** The fields of a hand stamp in the file's order (`LykillHandStamp`): what a writer lays them out by. */
export const HAND_STAMP_FIELDS: readonly (keyof LykillHandStamp)[] = [
  'handSizePreset', 'size', 'facts', 'biometrics', 'restingTipOverrides', 'rowGapMm', 'columnGapMm', 'heightDisparityScale',
  'staggerDisparityScale', 'fingerArcOffsetDeg', 'fingerSplayDeg', 'extendedSplayDeg', 'tipOffsets',
];

/** A value as JSON text with every object's keys sorted, so the same value is the same text however it was built. */
const stableJson = (value: unknown): string => JSON.stringify(value, (_key, v: unknown) => (
  v === null || typeof v !== 'object' || Array.isArray(v) ? v : Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))));

/** True when two hand stamps are the same hand: compared whole, every field and every number. */
export const sameHandStamp = (a: LykillHandStamp, b: LykillHandStamp): boolean => stableJson(a) === stableJson(b);

/**
 * A board's height in one engine (a hand set's `boardHeight` for the well, `flat.boardHeight`): `leastMm`, the least
 * height the board needs as computed, cached so it need not be computed again, and the raise's stamp; `raiseMm`, the
 * slider's raise over it.
 */
export interface LykillBoardHeight {
  leastMm: number;
  raiseMm: number;
}

/** The board file's flat engine section: what the flat engine keeps of its own. */
export interface LykillFlatLayout {
  boardHeight?: LykillBoardHeight;
}
