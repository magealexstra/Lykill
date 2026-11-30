/**
 * shellCavity.profile.ts -- the hardware catalog's specs as cavity profiles, and the solid each
 * profile cuts.
 *
 * Pure functions from a catalog spec (`data/hardwareCatalog.ts`) to a `CavityProfile`, and from a
 * profile to a Manifold. The solid is in the cavity's own frame: the mouth on the plane z = 0, the
 * cavity running down -z, the axis on x = y = 0. A caller seats it with one `translate` (a cavity
 * opening on a top face) or a rotation first (a cavity opening downward, a faceplate boss).
 *
 * Adopters: the hardware gauge (`viewport/hardwareGauge/`), the flat wall bosses
 * (`enclosure/wallBossGenerator/`, which winds the same profile into its mesh) and the sculpted
 * bosses (`sculpted/sculptedWalls/sculptedWalls.bosses.ts`); the baseplate's magnet pockets
 * (`manifold/manifoldBaseplate.ts`) are cut from the magnet profile too, and a standing part's insert hole from its own
 * (`standingInsertHoleProfile`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import {
  INSERT_EXPANSION_GAP_MM,
  magnetAdhesiveChamberRadiusMm,
  type MagnetHardwareSpec,
  type ScrewHardwareSpec,
} from '@/data/hardwareCatalog';
import {
  CAVITY_END_CLEARANCE_MM,
  CAVITY_MOUTH_OVERSHOOT_MM,
  HOLE_SEGMENTS,
  STEP_FUSE_MM,
  holeRadiusMm,
  type CavityClearanceEnvelope,
  type CavityProfile,
  type CavityStep,
} from './shellCavity.types';

function profileOf(kind: CavityProfile['kind'], steps: CavityStep[]): CavityProfile {
  return {
    kind,
    steps,
    outerRadiusMm: Math.max(...steps.map((s) => s.radiusMm)),
    depthMm: steps.reduce((sum, s) => sum + s.depthMm, 0),
    segments: HOLE_SEGMENTS,
  };
}

/**
 * The heat-set insert's installation hole: the catalog's pilot diameter, `pilotDepth` of pocket and
 * then `meltReservoirDepth` of melt chamber at the same diameter -- the hole both engines' bosses cut.
 */
export function insertHoleProfile(spec: ScrewHardwareSpec): CavityProfile {
  const radiusMm = spec.pilotDiameter / 2;
  return profileOf('insert', [
    { name: 'pocket', radiusMm, depthMm: spec.pilotDepth },
    { name: 'melt chamber', radiusMm, depthMm: spec.meltReservoirDepth },
  ]);
}

/**
 * A STANDING PART'S insert hole (the battery holder's, in the baseplate under it): the catalog's pilot diameter,
 * `lengthMm` for the insert the user chose for that part, then `INSERT_EXPANSION_GAP_MM` at the same diameter, in place
 * of the card's melt chamber.
 */
export function standingInsertHoleProfile(spec: ScrewHardwareSpec, lengthMm: number): CavityProfile {
  const radiusMm = spec.pilotDiameter / 2;
  return profileOf('insert', [
    { name: 'insert', radiusMm, depthMm: lengthMm },
    { name: 'expansion gap', radiusMm, depthMm: INSERT_EXPANSION_GAP_MM },
  ]);
}

/** A mount leg's insert bore (`mountInsertBore`): one bore of the insert's pilot, its whole depth. */
export function insertBoreProfile(bore: { diameterMm: number; depthMm: number }): CavityProfile {
  return profileOf('insert', [{ name: 'bore', radiusMm: bore.diameterMm / 2, depthMm: bore.depthMm }]);
}

/**
 * The magnet pocket: the seat, the magnet's diameter plus the
 * radial clearance on each side and its thickness plus the catalog's sub-flush recess deep; then the
 * adhesive chamber, the magnet's diameter less twice the catalog's glue shelf
 * (`magnetAdhesiveChamberRadiusMm`) and the catalog's chamber depth.
 */
export function magnetPocketProfile(
  spec: MagnetHardwareSpec,
  seatClearanceMm = spec.seatClearanceMm,
): CavityProfile {
  return profileOf('magnet', [
    { name: 'seat', radiusMm: spec.diameterMm / 2 + seatClearanceMm, depthMm: spec.thicknessMm + spec.subflushDepthMm },
    { name: 'adhesive chamber', radiusMm: magnetAdhesiveChamberRadiusMm(spec.diameterMm), depthMm: spec.adhesiveChamberDepthMm },
  ]);
}

/** The solid a cavity needs beyond its closed end: its depth plus the end clearance. */
export function cavityClearanceEnvelope(profile: CavityProfile): CavityClearanceEnvelope {
  return { floorDepthMm: profile.depthMm + CAVITY_END_CLEARANCE_MM };
}

/**
 * The cavity as a solid to subtract: mouth on z = 0, running down to z = -`depthMm`, reaching
 * `mouthOvershootMm` above the mouth. Consecutive steps of one radius are cut as one cylinder, so the
 * insert hole is a single bore, as the bosses cut it. Caller owns `.delete()`.
 */
export function buildCavitySolid(
  mf: ManifoldToplevel,
  profile: CavityProfile,
  mouthOvershootMm = CAVITY_MOUTH_OVERSHOOT_MM,
): Manifold {
  const runs: CavityStep[] = [];
  for (const step of profile.steps) {
    const last = runs.at(-1);
    if (last && Math.abs(last.radiusMm - step.radiusMm) < 1e-9) last.depthMm += step.depthMm;
    else runs.push({ ...step });
  }
  const parts: Manifold[] = [];
  let top = 0;
  runs.forEach((run, i) => {
    const reach = i === 0 ? mouthOvershootMm : STEP_FUSE_MM;
    const height = run.depthMm + reach;
    // A hole: circumscribed, so its flats stand at the profile's radius.
    const r = holeRadiusMm(run.radiusMm);
    const bare = mf.Manifold.cylinder(height, r, r, profile.segments);
    parts.push(bare.translate([0, 0, top - run.depthMm]));
    bare.delete();
    top -= run.depthMm;
  });
  if (parts.length === 1) return parts[0];
  const solid = mf.Manifold.union(parts);
  parts.forEach((p) => p.delete());
  return solid;
}

/**
 * The cavity solid seated in a part: mouth on the plane z = `mouthZ` at (x, y), running `'down'` (a
 * cavity opening on a top face, the frame `buildCavitySolid` builds in) or `'up'` (opening on an
 * underside: a boss rising from the baseplate, its hole taking the screw from below). Caller owns
 * `.delete()`.
 */
export function placeCavitySolid(
  mf: ManifoldToplevel,
  profile: CavityProfile,
  x: number,
  y: number,
  mouthZ: number,
  runs: 'down' | 'up',
): Manifold {
  const solid = buildCavitySolid(mf, profile);
  const turned = runs === 'up' ? solid.mirror([0, 0, 1]) : solid;
  const placed = turned.translate([x, y, mouthZ]);
  if (turned !== solid) turned.delete();
  solid.delete();
  return placed;
}
