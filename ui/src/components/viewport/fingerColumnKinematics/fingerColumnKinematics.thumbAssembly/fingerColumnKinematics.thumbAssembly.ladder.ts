/**
 * The thumb ladder of a flat board: how far this hand moves the file's own thumb cluster, read from the hand
 * presets' thumb tips against the smallest hand's. The file's cluster is the datum (a flat board has a starting
 * position: the one its file draws); the fit test clears it from the finger block first, then this ladder is laid on
 * from the cleared spot (`clearThumbClusterInPlan`). Public API through `index.ts`.
 *
 * THE RULE, both axes alike: a step is `SHARE x (BASE_STEP + SCALE x the hand's thumb tip beyond
 * Small's)`.
 *   - PULL-AWAY, board -Y: beyond Small in setback (`restingTip.thumb.setbackMm`, Small's less the hand's: a hand
 *     whose thumb rests further behind its middle tip pulls further away).
 *   - SLIDE toward the hand's centre, board +X on a left hand and -X on a right: beyond Small in spread
 *     (`restingTip.thumb.spreadMm`, the hand's less Small's).
 * The presets' tips grow Small to Large on both axes, so Small adds the least and Large the most.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HandKinematicsSolution } from '@/data/handKinematics';
import { HAND_SIZE_PRESETS } from '@/data/handBiometrics';
import type { ThumbSide } from './fingerColumnKinematics.thumbAssembly.types';

/** What the smallest hand adds on each axis before the ladder's share, mm. 0: Small's cluster stands where the file
 * draws it (cleared from the fingers), the datum the larger hands step from. The look on a flat board at the three
 * sizes sets it. */
const FLAT_THUMB_LADDER_BASE_STEP_MM = 0;

/** The share of a hand's thumb tip beyond Small's that its step takes, before the ladder's share. 1: the presets'
 * own differences, in full. The look on a flat board at the three sizes sets it. */
const FLAT_THUMB_LADDER_SCALE = 1;

/** The share of the whole ladder that moves a flat board's cluster: half of the presets' differences. */
const FLAT_THUMB_LADDER_SHARE = 0.5;

/** A thumb tip's resting place against the middle tip, as the presets record it: setback (board Y, negative toward
 * the typist) and spread (board X, positive toward the hand's centre on a left hand). */
interface ThumbTipMm {
  setbackMm: number;
  spreadMm: number;
}

/** Small's thumb tip, the ladder's foot. */
const SMALL_THUMB_TIP: ThumbTipMm = (() => {
  const thumb = HAND_SIZE_PRESETS.small.restingTip?.thumb;
  if (!thumb || thumb.spreadMm === null) {
    throw new Error('small-lykill-skra.json: the small preset has no thumb resting tip with a spread.');
  }
  return { setbackMm: thumb.setbackMm, spreadMm: thumb.spreadMm };
})();

/**
 * This hand's thumb tip against its middle tip, from its solution: the placement's origin is the thumb tip against
 * the pointer tip, and the middle's own resting-tip entries are the middle against the pointer, so their difference
 * is the thumb against the middle, as the presets record it (a custom hand's own, borrowed and scaled). Undefined
 * for an origin from the thumb chain's forward kinematics (no thumb record anywhere): the ladder's base step alone.
 */
function thumbTipOf(hand: HandKinematicsSolution): ThumbTipMm | undefined {
  const { originX, originY, originSource } = hand.thumb.placement;
  const middleXMm = hand.restingTipXMm.middle;
  if ((originSource !== 'measured' && originSource !== 'scaled') || middleXMm === null) return undefined;
  return { setbackMm: originY - hand.restingTipYMm.middle, spreadMm: originX - middleXMm };
}

/** Whether the hand has a thumb rest against its middle tip to step its ladder by (`thumbTipOf`): without one the ladder
 * is its base step alone, and the collisions bar says so (`ThumbAssemblyParams.thumbRestUnknown`). */
export const hasThumbTip = (hand: HandKinematicsSolution): boolean => thumbTipOf(hand) !== undefined;

/** This hand's move of a flat board's thumb cluster off the file's place, board frame, mm: X the slide (toward the
 * hand's centre), Y the pull-away (negative). */
export function flatThumbLadderOf(hand: HandKinematicsSolution, side: ThumbSide): { xMm: number; yMm: number } {
  const tip = thumbTipOf(hand);
  const step = (beyondSmallMm: number): number =>
    FLAT_THUMB_LADDER_SHARE * (FLAT_THUMB_LADDER_BASE_STEP_MM + FLAT_THUMB_LADDER_SCALE * beyondSmallMm);
  const pullAwayMm = step(tip ? SMALL_THUMB_TIP.setbackMm - tip.setbackMm : 0);
  const slideMm = step(tip ? tip.spreadMm - SMALL_THUMB_TIP.spreadMm : 0);
  return { xMm: side === 'left' ? slideMm : -slideMm, yMm: -pullAwayMm };
}
