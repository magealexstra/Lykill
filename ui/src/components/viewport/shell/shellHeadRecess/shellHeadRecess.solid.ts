/**
 * shellHeadRecess.solid.ts -- the cutter a case screw takes out of a panel: the head's recess from
 * the face it enters and the clearance hole on through the panel. Both engines'
 * panels cut this one solid: the flat and sculpted baseplates (`manifold/manifoldBaseplate.ts`, the
 * recess opening on the underside) and the flat faceplate (`flat/flatPlate/`, opening on the top).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { CAVITY_MOUTH_OVERSHOOT_MM, STEP_FUSE_MM, holeRadiusMm } from '../shellCavity';
import type { HeadRecessProfile } from './shellHeadRecess.profile';

/**
 * The cutter in its own frame: the face on z = 0, the recess running down -z, the clearance hole on
 * to z = -`panelDepthMm`, and both ends reaching `CAVITY_MOUTH_OVERSHOOT_MM` past the panel so the cut
 * leaves no skin. Caller owns `.delete()`.
 */
function buildHeadRecessCutter(mf: ManifoldToplevel, profile: HeadRecessProfile, panelDepthMm: number): Manifold {
  const over = CAVITY_MOUTH_OVERSHOOT_MM;
  const n = profile.segments;
  const parts: Manifold[] = [];
  // A cylinder placed at `z`: the translate makes the placed copy, the bare cylinder is freed here.
  const cylinderAt = (height: number, r0: number, r1: number, z: number): Manifold => {
    // Every cylinder here is a hole: circumscribed, so its flats stand at the profile's radii.
    const bare = mf.Manifold.cylinder(height, holeRadiusMm(r0), holeRadiusMm(r1), n);
    const placed = bare.translate([0, 0, z]);
    bare.delete();
    return placed;
  };
  const boreHeight = panelDepthMm + 2 * over;
  parts.push(cylinderAt(boreHeight, profile.clearanceRadiusMm, profile.clearanceRadiusMm, -panelDepthMm - over));
  parts.push(cylinderAt(profile.straightDepthMm + over, profile.mouthRadiusMm, profile.mouthRadiusMm, -profile.straightDepthMm));
  const coneDepth = profile.depthMm - profile.straightDepthMm;
  if (coneDepth > 1e-9) {
    // The cone from the clearance radius at the recess's bottom up to the mouth radius, reaching
    // `STEP_FUSE_MM` into the straight part above (the mouth radius carried on, so nothing changes).
    parts.push(cylinderAt(coneDepth, profile.clearanceRadiusMm, profile.mouthRadiusMm, -profile.depthMm));
    parts.push(cylinderAt(STEP_FUSE_MM, profile.mouthRadiusMm, profile.mouthRadiusMm, -profile.straightDepthMm - STEP_FUSE_MM / 2));
  }
  const cutter = mf.Manifold.union(parts);
  parts.forEach((p) => p.delete());
  return cutter;
}

/**
 * The cutter seated in a panel: the face on the plane z = `faceZ` at (x, y), the recess running
 * `'down'` (a head entering a top face, the faceplate) or `'up'` (entering an underside, a baseplate).
 * Caller owns `.delete()`.
 */
export function placeHeadRecessCutter(
  mf: ManifoldToplevel,
  profile: HeadRecessProfile,
  x: number,
  y: number,
  faceZ: number,
  runs: 'down' | 'up',
  panelDepthMm: number,
): Manifold {
  const cutter = buildHeadRecessCutter(mf, profile, panelDepthMm);
  const turned = runs === 'up' ? cutter.mirror([0, 0, 1]) : cutter;
  const placed = turned.translate([x, y, faceZ]);
  if (turned !== cutter) turned.delete();
  cutter.delete();
  return placed;
}
