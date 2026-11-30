/**
 * The hand kinematics solve: the four fingers' reach curves, the thumb's reach model and cluster
 * origin, and the resting-tip offsets the well poses from, from a hand's biometrics.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  FingerKey,
  HandKinematicsInput,
  HandKinematicsSolution,
  FingerReachCurve,
  RestingTipOffsetsMm,
} from './handKinematics.types';
import { resolveThumbHome } from './handKinematics.thumbHome';
import { solveFingerReachCurve } from './handKinematics.fingerChain';
import { solveThumbReach, PointerDatum } from './handKinematics.thumbChain';
import {
  populateHandKinematicsInputFromBiometrics,
  toPointerRelativeRestingTip,
} from './handKinematics.segmentRatios';
import { HandBiometrics } from '@/types/keyboardTypes.handBiometrics';

/**
 * Orchestrates the full hand kinematics solver.
 * 
 * Steps:
 * 1. Evaluates continuous fingertip-reach curves for all four fingers.
 * 2. Evaluates the thumb reach model, applying the pointer datum;
 *    the cluster's origin (X, Y and Z) comes from the measured thumb tip when
 *    the resting-tip set carries one, else from FK.
 *
 * @param input The combined inputs for four fingers and thumb.
 * @returns The complete solved hand kinematics.
 */
function solveHandKinematics(input: HandKinematicsInput): HandKinematicsSolution {
  const keys: readonly FingerKey[] = ['pointer', 'middle', 'ring', 'pinky'];
  
  const solvedFingers = {} as Record<FingerKey, FingerReachCurve>;

  // 1. The four fingers' curves
  for (const f of keys) {
    solvedFingers[f] = solveFingerReachCurve(input.fingers.fingers[f]);
  }

  // 2. The thumb chain relative to the pointer datum (the pointer's rest tip and pitch)
  const pointerRestTip = solvedFingers.pointer.restTip;
  const pointerDatum: PointerDatum = {
    tipFromPointerMcp: [0, pointerRestTip[0], pointerRestTip[1]],
    pitchDeg: solvedFingers.pointer.restPitchRad * (180 / Math.PI),
  };

  const fkThumb = solveThumbReach(input.thumb, pointerDatum);

  // The thumb's resting tip is MEASURED or SCALED like the four fingers', never the FK chain, for any profile
  // that has (or borrows) a thumb record. When the effective resting-tip set carries a thumb entry, the
  // cluster's in-plane origin is that tip pointer-relative -- thumb minus pointer, spread (X) and setback (Y),
  // the same conversion `toPointerRelativeRestingTip` makes for a finger, in the same frame (spread positive
  // toward the board centre on a left hand). An FK origin keeps the chain's own.
  // The well places the primary thumb key from `home`, which takes the origin's X and Y.
  // `input.thumbSource` (`EffectiveBiometrics.thumbSource`, `handBiometrics.layering.ts`) distinguishes
  // `'measured'` (this profile's own record) from `'scaled'` (borrowed and rescaled). No thumb entry, or an
  // unmeasured spread on either tip: the FK origin, which the collisions bar names where the pose reads it.
  const measuredThumb = input.restingTipMiddleRelative.thumb;
  const pointerMidRel = input.restingTipMiddleRelative.pointer;
  const hasThumbTip = Boolean(measuredThumb) && measuredThumb!.spreadMm != null && pointerMidRel.spreadMm != null;
  const resolvedOriginSource: 'measured' | 'scaled' | 'fk' = hasThumbTip ? input.thumbSource : 'fk';
  const origin = hasThumbTip
    ? {
      originX: measuredThumb!.spreadMm! - pointerMidRel.spreadMm!,
      originY: measuredThumb!.setbackMm - pointerMidRel.setbackMm,
      originSource: resolvedOriginSource,
    }
    : { originX: fkThumb.placement.originX, originY: fkThumb.placement.originY, originSource: 'fk' as const };
  // The primary thumb key's home: its thumb rest (the origin) by the two ratios.
  const home = resolveThumbHome({ spreadMm: origin.originX, setbackMm: origin.originY });
  const solvedThumb = { placement: { ...fkThumb.placement, ...origin, home } };

  // The effective resting-tip set, pointer-relative: the well's Y stagger, Z height and X spread terms.
  const pointerRelative = toPointerRelativeRestingTip(input.restingTipMiddleRelative);
  const restingTipYMm = {} as Record<FingerKey, number>;
  const restingTipZMm = {} as Record<FingerKey, number>;
  const restingTipXMm = {} as Record<FingerKey, number | null>;
  for (const f of keys) {
    restingTipYMm[f] = pointerRelative[f].yMm;
    restingTipZMm[f] = pointerRelative[f].zMm;
    restingTipXMm[f] = pointerRelative[f].xMm;
  }

  return {
    fingers: solvedFingers,
    thumb: solvedThumb,
    restingTipYMm,
    restingTipZMm,
    restingTipXMm,
  };
}

/**
 * The store actions' entry point: populates a `HandKinematicsInput` from biometrics, then runs the full solve.
 *
 * @param biometrics Anthropometric measurements.
 * @param effectiveRestingTipMiddleRelative The layered effective resting-tip set
 *   (`resolveEffectiveBiometrics`, `handBiometrics.layering.ts`), middle-relative.
 * @param thumbSource `EffectiveBiometrics.thumbSource` from the same layering
 *   call that produced `effectiveRestingTipMiddleRelative`, so
 *   `ThumbClusterPlacement.originSource` distinguishes `'measured'` from `'scaled'`.
 */
export function solveHandKinematicsFromBiometrics(
  biometrics: HandBiometrics,
  effectiveRestingTipMiddleRelative: RestingTipOffsetsMm,
  thumbSource: 'measured' | 'scaled',
): HandKinematicsSolution {
  return solveHandKinematics(
    populateHandKinematicsInputFromBiometrics(biometrics, effectiveRestingTipMiddleRelative, thumbSource),
  );
}
