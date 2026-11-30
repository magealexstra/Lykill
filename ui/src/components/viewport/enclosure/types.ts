/**
 * The flat case's shared types: the wall's boundary profile, the baseplate's options and result,
 * and the enclosure result the side builder returns.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { CaseFastenerLocation } from './wallBossGenerator/wallBossGenerator.types';
import type { Foot } from '@/types/keyboardTypes.feet';

// =============================================================================
// Wall Profile
// =============================================================================

/** One vertex of the wall's boundary: the outer bottom point on the floor datum and the outward bisector there. */
export interface WallCriticalProfile {
  bo: THREE.Vector3; // Bottom Outer (desk plane floor edge at Z = bottomZ)
  bisectorAxis: THREE.Vector3; // Outward bisector normal vector
}

// =============================================================================
// Baseplate Options (screw hardware: `@/data/hardwareCatalog.ts`)
// =============================================================================

export interface BaseplateOptions {
  baseplateThicknessMm: number; // the board's baseplate slab (`baseplateThicknessMm`)
  hasTripodMount?: boolean; // true adds the tripod boss; absent or false adds none
  wallThicknessMm?: number; // the wall's thickness, which sets the slab's edge where no `ledgeInsets` are given (3.0 mm absent)
  /** The feet (`baseplateFeetOf`), a bumpon drawn under each but the mount leg, under its leg where it has one; with
   * none, no feet are drawn. */
  feet?: ReadonlyArray<Foot>;
  /** The foot's diameter, mm (`bumponDiameterMm`; default the catalog's). */
  bumponDiameterMm?: number;
}

// =============================================================================
// Result Data Structures
// =============================================================================

/** The baseplate build, undrilled (the screw holes and the PCB columns are cut and added downstream,
 * `manifold/manifoldBaseplate.ts`). */
export interface BaseplateGeometryResult {
  baseplateGeometry: THREE.BufferGeometry;
  rubberFeetGeometry?: THREE.BufferGeometry;
  tripodBossGeometry?: THREE.BufferGeometry;
}

export interface EnclosureGeometryResult {
  sidewallGeometry: THREE.BufferGeometry;
  screwBossesGeometry: THREE.BufferGeometry;
  bolsterGeometry: THREE.BufferGeometry;
  bottomOuterContour: Array<{ x: number; y: number }>;
  // The Z the wall's top ring sits at.
  wallTopZ?: number;
  fasteners: CaseFastenerLocation[];
  // Faceplate-anchored boss fastener positions, independent of `fasteners` (the baseplate-side list): the
  // collision fix can offset the two apart laterally when they would otherwise overlap in Z on a short case.
  faceplateFasteners: CaseFastenerLocation[];
}

