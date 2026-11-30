/**
 * shellCavity.types.ts -- the cavity rule's constants and the profile shape both engines' hardware
 * cavities are described by.
 *
 * A cavity is a stack of coaxial cylinders cut from a face: the first step opens on the face (the
 * mouth), each later step starts at the floor of the one before it. The heat-set insert hole is one
 * radius in two steps (the catalog's pocket, then its melt chamber); the magnet pocket is two radii
 * (the seat, then the narrower adhesive chamber).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** Least solid from a cavity's widest step to the case's outer face sideways, mm. Both engines' bosses and
 * the hardware gauge read it. */
export const CAVITY_SIDE_CLEARANCE_MM = 2.0;

/** Least solid beyond a cavity's closed end to any outer surface, mm: a baseplate boss's flat top stands this
 * far over its hole, and a faceplate boss is clipped no closer than this under its hole. 1.0 IS THE
 * MEASUREMENT: there is no
 * 1.2 mm rule for bosses (the 1.2 is the plate's wall rule between sockets); the thin-wall check reads this
 * 1.000 at every boss's closed end and it is right, not a defect. */
export const CAVITY_END_CLEARANCE_MM = 1.0;

/** Least solid between a boss's own side and the case's outer face, mm (one line width): nearer than
 * this a sculpted boss is clipped to the face inset by it, and a flat boss moves in from it. */
export const BOSS_OUTER_FACE_MARGIN_MM = 0.4;

/** Facets round a SOLID cylinder (a boss column, a boss's envelope and cone, a baseplate column): 12, vertices on the radius as Manifold makes them. The rule
 * is a facet sag at or under 0.1 mm at the radii the engine builds (r 3.2: 0.11), the coarsest the printer cannot
 * tell from finer. */
export const SOLID_SEGMENTS = 12;

/** Facets round a HOLE (the insert bore, the magnet pocket, the screw clearance, any other cut), circumscribed:
 * 12, the cylinder made at `holeRadiusMm(r)` so its flats sit at `r` and its corners outside, and a hole is never
 * narrower across its flats than the round one. */
export const HOLE_SEGMENTS = 12;

/** The radius a hole's cylinder (or revolve profile) is built at so its flats stand at `radiusMm`: `r / cos(pi /
 * HOLE_SEGMENTS)`. Every hole in both engines takes its radius through it. */
export const holeRadiusMm = (radiusMm: number): number => radiusMm / Math.cos(Math.PI / HOLE_SEGMENTS);

/** How far a cavity solid reaches past its mouth so the cut leaves no skin on the face, mm. */
export const CAVITY_MOUTH_OVERSHOOT_MM = 0.3;

/** How far each later step reaches back into the step before it, so the steps fuse, mm. The step
 * before is as wide or wider, so the reach changes nothing in the cut. */
export const STEP_FUSE_MM = 0.01;

type CavityKind = 'insert' | 'magnet';

/** One coaxial step: a cylinder of `radiusMm`, `depthMm` deep from the floor of the step before it
 * (or from the face, for the first). */
export interface CavityStep {
  name: string;
  radiusMm: number;
  depthMm: number;
}

/** A cavity, mouth first. */
export interface CavityProfile {
  kind: CavityKind;
  steps: CavityStep[];
  /** The widest step's radius, mm: what the side clearance is measured from. */
  outerRadiusMm: number;
  /** All steps together, mm: what the end clearance is measured beyond. */
  depthMm: number;
  /** The hole's facets (`HOLE_SEGMENTS`); every step's radius is where the flats stand, the cylinders are made at
   * `holeRadiusMm` of it. */
  segments: number;
}

/** The least solid a cavity needs beyond its closed end, from its mouth. */
export interface CavityClearanceEnvelope {
  /** Mouth to the outer face beyond the closed end, at least, mm. */
  floorDepthMm: number;
}
