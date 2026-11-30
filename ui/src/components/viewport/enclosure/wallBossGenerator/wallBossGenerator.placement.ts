/**
 * wallBossGenerator.placement.ts -- where the flat wall bosses stand: the faceplate/baseplate pair split
 * apart on a short wall, every centre re-projected to its inset from the wall's outer loop, and a split
 * pair's spacing restored along the inset locus.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { ScrewHardwareSpec } from '@/data/hardwareCatalog';
import { WallCriticalProfile } from '../types';
import { CAVITY_END_CLEARANCE_MM, type CavityProfile } from '../../shell/shellCavity';
import { closestPointOnPolygon2D, isPointInPolygon2D } from '../baseplatePolygonUtils';
import { LoopSegmentIndex } from '../loopSegmentIndex';
import type { CaseFastenerLocation } from './wallBossGenerator.types';

/**
 * The baseplate boss and the faceplate boss embed in the same wall column at the same default X/Y: fine
 * when the wall is tall enough for both end to end, but on a short case they occupy nearly the same Z-span.
 * Rather than shrink either boss, the two are split apart laterally along the local wall tangent so they
 * sit side by side. Lateral gap kept between a split pair's outer walls (mm).
 */
export const WALL_BOSS_SPLIT_CLEARANCE_MM = 1.0;

/** Z margin kept between a faceplate boss's underside and its baseplate twin's cap (mm). */
const PAIR_REACH_MARGIN_MM = 1.0;

/**
 * How far a faceplate boss's 45-degree underside reaches below the wall top at its axis (mm): the cavity,
 * the end clearance beyond it, and the cone's rise over the cavity's outer radius (the cone's apex with no
 * contact, `buildWallBossGeometry`; M2: 6.6). Where the boss reaches out to a wall the cone's lowest point
 * is the contact, deeper still, but that stands off the partner's axis.
 */
export function faceplateBossConeDepthMm(cavity: CavityProfile): number {
  return cavity.depthMm + CAVITY_END_CLEARANCE_MM + cavity.outerRadiusMm;
}

/**
 * How far a baseplate boss's cap tops out over its anchor (mm): the column's height, then the 45-degree cap
 * to its point on the axis, the column's top radius (its radius widened by the draft over its height) over
 * (`buildWallBossGeometry`; M2: 8.46).
 */
export function baseplateBossCapTopMm(columnHeightMm: number, bossRadiusMm: number, tanDraft: number): number {
  return columnHeightMm + bossRadiusMm + columnHeightMm * tanDraft;
}

/**
 * Whether a baseplate boss and a faceplate boss at one X/Y would meet in Z: the wall's span between their
 * anchors does not hold the faceplate boss's cone and the baseplate boss's cap end to end with a 1 mm margin.
 * `pairReachMm` is the two reaches added, `faceplateBossConeDepthMm` and `baseplateBossCapTopMm` (M2: a span
 * under 16.1 mm splits the pair).
 *
 * Measured on the lily58-pro left half (PCB mode, M2 both plates, Top screws): a stacked pair stands about 1.5 mm
 * apart in plan (the two insets differ); the built bosses overlapped at spans 11.05, 12.05 and 13.05 mm (25, 11 and
 * 2 mm3), and at span 14.05 they stood 0.4 mm apart over the baseplate boss's axis.
 */
export function wallBossPairsCollide(pairReachMm: number, availableSpan: number): boolean {
  return availableSpan < pairReachMm + PAIR_REACH_MARGIN_MM;
}

/**
 * Splits each baseplate/faceplate boss pair apart along the local wall tangent where the wall is too short for the
 * two to stack (`wallBossPairsCollide`), or always with `force`.
 */
export function splitCollidingBossFasteners(
  fasteners: CaseFastenerLocation[],
  pairReachMm: number,
  availableSpan: number,
  bossOuterDiameterMm: number,
  // Only each profile's bottom-outer point and wall normal are read, so a caller may pass profiles
  // built on another outline than the wall's (the unedited one).
  boundaryProfiles: ReadonlyArray<Pick<WallCriticalProfile, 'bo' | 'bisectorAxis'>>,
  // Split however tall the wall (a hidden screw's run must not have a baseplate boss under it).
  force = false,
): {
  baseplateFasteners: CaseFastenerLocation[];
  faceplateFasteners: CaseFastenerLocation[];
  /** True when the pair was split laterally (short case); false when both share one column. */
  splitApplied: boolean;
} {
  if ((!force && !wallBossPairsCollide(pairReachMm, availableSpan)) || boundaryProfiles.length === 0) {
    return { baseplateFasteners: fasteners, faceplateFasteners: fasteners, splitApplied: false };
  }

  const halfSplit = (bossOuterDiameterMm + WALL_BOSS_SPLIT_CLEARANCE_MM) / 2.0;
  const baseplateFasteners: CaseFastenerLocation[] = [];
  const faceplateFasteners: CaseFastenerLocation[] = [];

  for (const f of fasteners) {
    // The nearest bottom-outer profile gives the local wall normal: the fasteners are solved from
    // that same contour.
    let nearest = boundaryProfiles[0];
    let bestDistSq = Infinity;
    for (const profile of boundaryProfiles) {
      const dx = profile.bo.x - f.x;
      const dy = profile.bo.y - f.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        nearest = profile;
      }
    }

    const normal = nearest.bisectorAxis;
    const tangentLen = Math.sqrt(normal.y * normal.y + normal.x * normal.x) || 1;
    const tx = -normal.y / tangentLen;
    const ty = normal.x / tangentLen;

    baseplateFasteners.push({ ...f, x: f.x - tx * halfSplit, y: f.y - ty * halfSplit });
    faceplateFasteners.push({ ...f, x: f.x + tx * halfSplit, y: f.y + ty * halfSplit });
  }

  return { baseplateFasteners, faceplateFasteners, splitApplied: true };
}

/**
 * Distance from the wall's exterior face to a wall-boss centre. Measured so the countersunk head
 * recess's outer rim (the visible feature) sits `exteriorClearanceMm` inside the wall face --
 * see `ScrewHardwareSpec.exteriorClearanceMm`. Single source for the screw rule's placement, the
 * fastener gizmo's inset preview, and the perimeter re-projection below.
 */
export function computeWallBossPerimeterInsetMm(spec: ScrewHardwareSpec): number {
  return spec.countersunkDiameter / 2.0 + spec.exteriorClearanceMm;
}

const PERIMETER_INSET_TOLERANCE_MM = 0.02;

const PERIMETER_INSET_MAX_ITERATIONS = 16;

/** A wall's outer loop (CCW), or its segment index where the loop is read many times (the screw solve's): both give
 * the same answers (`loopSegmentIndex.ts`). */
type WallContour =readonly THREE.Vector2[] | LoopSegmentIndex;

/** The points of a wall contour. */
const contourPoints = (contour: WallContour): readonly THREE.Vector2[] =>
  contour instanceof LoopSegmentIndex ? contour.points : contour;

/** Inward unit normal of a CCW contour edge (left-hand normal of the edge direction). */
function edgeInwardNormal(contour: WallContour, edgeIndex: number): THREE.Vector2 {
  const points = contourPoints(contour);
  const a = points[edgeIndex];
  const b = points[(edgeIndex + 1) % points.length];
  const edge = new THREE.Vector2().subVectors(b, a).normalize();
  return new THREE.Vector2(-edge.y, edge.x);
}

/**
 * Moves `p` (in place) along the local wall normal until it sits exactly `insetMm` inside
 * `outerContour` (CCW). Iterative because the nearest edge can change as the point moves (a convex
 * corner's inset locus is an arc, not a vertex); converges in one or two steps on straight walls.
 * Also used by the bump-on placement, against the baseplate's own outer perimeter.
 */
export function projectPointToPerimeterInset(p: THREE.Vector2, outerContour: WallContour, insetMm: number): void {
  for (let iter = 0; iter < PERIMETER_INSET_MAX_ITERATIONS; iter++) {
    const closest = closestPointOnPolygon2D(p, outerContour);
    const depth = isPointInPolygon2D(p, outerContour) ? closest.distance : -closest.distance;
    const error = insetMm - depth;
    if (Math.abs(error) <= PERIMETER_INSET_TOLERANCE_MM) return;

    if (closest.distance > 1e-6) {
      // The unit vector from the boundary point to `p`, turned inward when `p` is outside.
      const inv = 1 / closest.distance;
      let ix = (p.x - closest.point.x) * inv, iy = (p.y - closest.point.y) * inv;
      if (depth < 0) { ix = -ix; iy = -iy; }
      p.x += ix * error; p.y += iy * error;
    } else {
      p.addScaledVector(edgeInwardNormal(outerContour, closest.edgeIndex), error);
    }
  }
}

/**
 * Re-projects every boss centre so it sits exactly `insetMm` inside the wall's exterior
 * outline (`outerContour`, CCW) at the boss's own anchor plane. Each centre moves only along the local
 * wall normal, by the amount its depth is off spec; lateral placement along the wall is left alone (see
 * `separateWallBossPairsAlongPerimeter` for the split pair's spacing).
 */
export function insetFastenersToWallPerimeter(
  fasteners: CaseFastenerLocation[],
  outerContour: WallContour,
  insetMm: number
): CaseFastenerLocation[] {
  if (contourPoints(outerContour).length < 3 || fasteners.length === 0) return fasteners;
  return fasteners.map((f) => {
    const p = new THREE.Vector2(f.x, f.y);
    projectPointToPerimeterInset(p, outerContour, insetMm);
    return { ...f, x: p.x, y: p.y };
  });
}

const PAIR_SEPARATION_TOLERANCE_MM = 0.05;

const PAIR_SEPARATION_MAX_ITERATIONS = 32;

/**
 * Restores the lateral spacing between each baseplate/faceplate boss pair after the
 * perimeter re-projection. At a wall corner both split points project inward onto the same corner arc
 * and converge, so each pair is pushed apart along its own chord and re-projected until the separation
 * holds on the inset locus itself. Only meaningful when the split was applied.
 */
export function separateWallBossPairsAlongPerimeter(
  baseplateFasteners: CaseFastenerLocation[],
  faceplateFasteners: CaseFastenerLocation[],
  baseplateContour: WallContour,
  faceplateContour: WallContour,
  insetMm: number,
  requiredSeparationMm: number
): { baseplateFasteners: CaseFastenerLocation[]; faceplateFasteners: CaseFastenerLocation[] } {
  if (contourPoints(baseplateContour).length < 3 || contourPoints(faceplateContour).length < 3) {
    return { baseplateFasteners, faceplateFasteners };
  }
  const count = Math.min(baseplateFasteners.length, faceplateFasteners.length);
  const outBase = baseplateFasteners.slice();
  const outFace = faceplateFasteners.slice();

  for (let i = 0; i < count; i++) {
    const b = new THREE.Vector2(outBase[i].x, outBase[i].y);
    const f = new THREE.Vector2(outFace[i].x, outFace[i].y);

    for (let iter = 0; iter < PAIR_SEPARATION_MAX_ITERATIONS; iter++) {
      const chord = new THREE.Vector2().subVectors(f, b);
      const sep = chord.length();
      const deficit = requiredSeparationMm - sep;
      if (deficit <= PAIR_SEPARATION_TOLERANCE_MM) break;

      let dir: THREE.Vector2;
      if (sep > 1e-6) {
        dir = chord.divideScalar(sep);
      } else {
        // Coincident: split along the local wall tangent, matching splitCollidingBossFasteners.
        const inward = edgeInwardNormal(baseplateContour, closestPointOnPolygon2D(b, baseplateContour).edgeIndex);
        dir = new THREE.Vector2(-inward.y, inward.x);
      }
      b.addScaledVector(dir, -deficit / 2);
      f.addScaledVector(dir, deficit / 2);
      projectPointToPerimeterInset(b, baseplateContour, insetMm);
      projectPointToPerimeterInset(f, faceplateContour, insetMm);
    }

    outBase[i] = { ...outBase[i], x: b.x, y: b.y };
    outFace[i] = { ...outFace[i], x: f.x, y: f.y };
  }

  return { baseplateFasteners: outBase, faceplateFasteners: outFace };
}
