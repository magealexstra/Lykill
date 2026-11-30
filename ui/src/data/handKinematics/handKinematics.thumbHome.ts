/**
 * The primary thumb key's home on a well, from the hand (`ThumbHomeMm`): how far it sits behind the pointer home key
 * and across from it toward the thumb, against the pointer home key as the pose places it (its tip offset included),
 * the tent out, in the left hand's frame.
 *
 * One rule for every hand: the home is the hand's thumb rest (the thumb tip less the pointer tip,
 * `ThumbClusterPlacement.originX/Y`) times two ratios.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { loadSkra } from '@/data/skraLoader';
import type { ThumbHomeMm } from './handKinematics.types';

/**
 * The home setback over the thumb rest's setback behind the pointer rest. Fitted to the placements made by hand on
 * Large: a home 67.6 mm back from a rest 76 mm back.
 */
export const THUMB_HOME_SETBACK_PER_REST = 67.6 / 76;

/**
 * The home spread over the thumb rest's spread from the pointer rest. Fitted to the placements made by hand on
 * Large: a home 51.25 mm across from a rest 49 mm across.
 */
export const THUMB_HOME_SPREAD_PER_REST = 51.25 / 49;

/** The Large preset's home setback, mm: the scale the home height's line (`thumbHomeRiseMm`) is drawn at. */
export const LARGE_THUMB_HOME_SETBACK_MM: number = (() => {
  const facts = loadSkra('large').facts;
  const thumb = facts.thumbRestSetbackMm?.value;
  const pointer = facts.pointerRestSetbackMm?.value;
  if (thumb === undefined || pointer === undefined) {
    throw new Error('large-lykill-skra.json: facts.thumbRestSetbackMm and pointerRestSetbackMm: the thumb home\'s scale needs both.');
  }
  return THUMB_HOME_SETBACK_PER_REST * Math.abs(thumb - pointer);
})();

/**
 * One hand's primary thumb home from its thumb rest against its pointer rest (`originX` spread, `originY` setback,
 * negative behind).
 */
export function resolveThumbHome(rest: { spreadMm: number; setbackMm: number }): ThumbHomeMm {
  return {
    setbackMm: THUMB_HOME_SETBACK_PER_REST * Math.abs(rest.setbackMm),
    spreadMm: THUMB_HOME_SPREAD_PER_REST * rest.spreadMm,
  };
}
