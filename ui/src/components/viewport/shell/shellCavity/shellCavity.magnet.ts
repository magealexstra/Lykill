/**
 * shellCavity.magnet.ts -- the magnet joint's two pockets and its boss, both engines and the gauge. The
 * numbers are the catalog's (`data/hardwareCatalog.ts`, the magnet joint section).
 *
 * - The case pocket: the shared magnet profile (`magnetPocketProfile`) with the joint's seat clearance,
 *   cut up into the boss from its bottom face: the seat, then the glue chamber. The boss is the screw boss
 *   with other dimensions: its radius the seat plus `MAGNET_SIDE_RING_MM`, its height the pocket plus
 *   `CAVITY_END_CLEARANCE_MM`, its least solid to the case's outer face `CAVITY_SIDE_CLEARANCE_MM` (2 mm, as
 *   for every cavity). A magnet boss sits flush on the baseplate (no seat gap).
 * - The baseplate pocket: from the underside, a through hole at the seat's radius up to
 *   `MAGNET_CAPTURE_LIP_MM` under the top face, then the 45-degree lip narrowing the opening
 *   `MAGNET_LIP_INSET_MM` a side to the top face. The magnet goes in from underneath against the lip and is
 *   pushed out from the top through the opening.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import {
  MAGNET_CAPTURE_LIP_MM,
  MAGNET_LIP_INSET_MM,
  MAGNET_SIDE_RING_MM,
  magnetSeatRadiusMm,
  type MagnetJoint,
  type ScrewHardwareSpec,
} from '@/data/hardwareCatalog';
import {
  CAVITY_MOUTH_OVERSHOOT_MM,
  CAVITY_SIDE_CLEARANCE_MM,
  HOLE_SEGMENTS,
  holeRadiusMm,
  type CavityProfile,
} from './shellCavity.types';
import { magnetPocketProfile } from './shellCavity.profile';

/** The case pocket the joint's boss carries, mouth first: the seat, then the glue chamber. */
export function caseMagnetPocketProfile(joint: MagnetJoint): CavityProfile {
  return magnetPocketProfile(joint.spec, joint.seatClearanceMm);
}

/** The magnet boss's radius, mm: the seat plus the side ring (3x2 at the default clearance: 2.775). */
export const magnetBossRadiusMm = (joint: MagnetJoint): number => magnetSeatRadiusMm(joint) + MAGNET_SIDE_RING_MM;

/**
 * The boss spec a builder reads for the magnet boss: the screw's spec with the magnet boss's diameter and
 * the magnet's side clearance to the outer face. The builders read only those two of it for a boss (its
 * cavity is given apart, `caseMagnetPocketProfile`).
 */
export function magnetBossSpec(joint: MagnetJoint, screw: ScrewHardwareSpec): ScrewHardwareSpec {
  return { ...screw, bossOuterDiameter: 2 * magnetBossRadiusMm(joint), exteriorClearanceMm: CAVITY_SIDE_CLEARANCE_MM };
}

/** The baseplate pocket's numbers: the seat's radius, the opening the lip leaves, the lip's height, mm. */
export interface BaseplateMagnetPocket {
  seatRadiusMm: number;
  openingRadiusMm: number;
  lipMm: number;
}

export function baseplateMagnetPocket(joint: MagnetJoint): BaseplateMagnetPocket {
  const seatRadiusMm = magnetSeatRadiusMm(joint);
  return { seatRadiusMm, openingRadiusMm: seatRadiusMm - MAGNET_LIP_INSET_MM, lipMm: MAGNET_CAPTURE_LIP_MM };
}

/**
 * The baseplate pocket as a solid to subtract at (x, y): its mouth on the underside `mouthZ`, the lip's top on
 * `topZ` (the slab's top, or its column's), reaching `CAVITY_MOUTH_OVERSHOOT_MM` past both faces. Where the
 * part is thinner than the lip the hole is the opening alone. Caller owns `.delete()`.
 */
export function baseplateMagnetPocketSolid(mf: ManifoldToplevel, joint: MagnetJoint, x: number, y: number, mouthZ: number, topZ: number): Manifold {
  const pocket = baseplateMagnetPocket(joint);
  // A hole: circumscribed, so the seat's and the opening's flats stand at their radii.
  const r = holeRadiusMm(pocket.seatRadiusMm), r0 = holeRadiusMm(pocket.openingRadiusMm), lipMm = pocket.lipMm;
  const h = topZ - mouthZ;
  const o = CAVITY_MOUTH_OVERSHOOT_MM;
  const lipBottom = Math.max(0, h - lipMm);
  const profile: [number, number][] = lipBottom > 0
    ? [[0, -o], [r, -o], [r, lipBottom], [r0, h], [r0, h + o], [0, h + o]]
    : [[0, -o], [r0, -o], [r0, h + o], [0, h + o]];
  const solid = mf.Manifold.revolve([profile], HOLE_SEGMENTS);
  const placed = solid.translate([x, y, mouthZ]);
  solid.delete();
  return placed;
}
