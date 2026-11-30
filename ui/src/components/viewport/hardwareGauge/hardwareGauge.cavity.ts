/**
 * hardwareGauge.cavity.ts -- the mouth chamfer added to every cavity cut on the gauge, and only on
 * the gauge: the gauge prints face down, so every insert-hole and magnet-seat mouth sits on the bed, where first-layer squish ("elephant's foot")
 * narrows the first layers of the opening -- the very layers an insert or magnet goes in through
 * first. A 0.3 mm x 45-degree chamfer at each mouth keeps the squish from reading the fit tighter
 * than the case, whose own bosses (`shell/shellCavity`) cut no chamfer and stay as they are; the
 * chamfer is a gauge-only addition on top of the shared `CavityProfile`, not a change to it.
 *
 * The chamfer is a frustum: the profile's own mouth radius at `-chamferMm`, widening to
 * `radius + chamferMm` flush with the top face (z = 0), so the mouth stands about 1.7 mm from the
 * tolerance face at its widest, by design; the side is measured below it (`hardwareGauge.measure.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { buildCavitySolid, holeRadiusMm, type CavityProfile } from '../shell/shellCavity';

/** Chamfer width and depth at a cavity's mouth, mm: 0.3 mm at 45 degrees, so the mouth radius
 * grows by 0.3 mm over the top 0.3 mm of depth. */
const CAVITY_MOUTH_CHAMFER_MM = 0.3;

/** The chamfer alone, in the cavity's own frame: a frustum from the profile's mouth radius (its first
 * step) at `-CAVITY_MOUTH_CHAMFER_MM` to `radius + CAVITY_MOUTH_CHAMFER_MM` at z = 0. Caller owns `.delete()`. */
export function buildCavityMouthChamfer(mf: ManifoldToplevel, profile: CavityProfile): Manifold {
  const mouthRadiusMm = profile.steps[0].radiusMm;
  return mf.Manifold
    .cylinder(
      CAVITY_MOUTH_CHAMFER_MM,
      holeRadiusMm(mouthRadiusMm),
      holeRadiusMm(mouthRadiusMm + CAVITY_MOUTH_CHAMFER_MM),
      profile.segments,
    )
    .translate([0, 0, -CAVITY_MOUTH_CHAMFER_MM]);
}

/** The cavity cut (`shell/shellCavity`'s own profile solid) plus its mouth chamfer, one solid, in the
 * cavity's own frame. Caller owns `.delete()`. */
export function buildGaugeCavityCutter(mf: ManifoldToplevel, profile: CavityProfile): Manifold {
  const cavity = buildCavitySolid(mf, profile);
  const chamfer = buildCavityMouthChamfer(mf, profile);
  const cutter = mf.Manifold.union([cavity, chamfer]);
  cavity.delete();
  chamfer.delete();
  return cutter;
}
