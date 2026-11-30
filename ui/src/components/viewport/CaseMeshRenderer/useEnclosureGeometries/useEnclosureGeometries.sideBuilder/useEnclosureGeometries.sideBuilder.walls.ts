/**
 * useEnclosureGeometries.sideBuilder.walls.ts -- THE WALLS STEP of a flat half, callable on its own:
 *   - `halfRingsAt`: the wall's rings at a floor on an outline, data only: the top outer ring the outline cleaned, the
 *     bottom outer ring the top pushed out per vertex by the draft over the wall's drop (`draftPushedBottomRing`) with
 *     the half's wall-bottom edits on it (`resolveWallBottomRings`), paired vertex for vertex. The pre-build read
 *     places the bosses on them before anything is lofted;
 *   - `loftHalfWalls`: the skirt lofted between the paired rings (`buildFlatSidewallGeometry`, one soup, no boolean)
 *     and each inner vertex's outward bisector with its bottom point (`boundaryProfiles`);
 *   - `buildHalfWallsStep`: the skirt on the read's answer less the half's wall holes (`holes/holes.walls.ts`, cut
 *     before any boss or part joins the walls), the parts checked with the seats the read resolved on
 *     the walls in plan it resolved them on (`flatPartsOnWalls`), and THE CAP RULE (`capRuleStrikes`).
 *
 * The derived bottom loop is what the baseplate bosses are inset from, so no bottom edit moves a solved hole; the
 * edited loop is what the wall is lofted to and what the baseplate, its bumpons and the wrist rest are built on.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { type WallCriticalProfile, offsetPolygon2D, draftPushedBottomRing, cleanPolygon2D } from '../../../enclosure';
import type { LoopPoint } from '../../../shell/shellEdits';
import type { MountToWallInput, MountToWallReport } from '../../../mountToWall/mountToWall.types';
import type { SeatWalls } from '../../../mountToWall/mountToWall.rule';
import { buildFlatSidewallGeometry } from '../useEnclosureGeometries.sidewallLoft';
import { resolveHalfScrewFrame, wallRingsFor } from './useEnclosureGeometries.sideBuilder.fasteners';
import { flatPartsOnWalls } from './useEnclosureGeometries.sideBuilder.mount';
import { capRuleStrikes, type CapRuleStrike } from './useEnclosureGeometries.sideBuilder.capRule';
import { wallsLessHoles } from '../../../holes/holes.walls';
import type { HalfRings, SideEnclosureInput } from './useEnclosureGeometries.sideBuilder.types';

/** The half's wall rings at the floor `floorDatumZ` on the outline `contour`. */
export function halfRingsAt(input: SideEnclosureInput, contour: LoopPoint[], floorDatumZ: number): HalfRings {
  const frame = resolveHalfScrewFrame({ ...input, floorDatumZ });
  const outerContour = cleanPolygon2D(contour.map((p) => new THREE.Vector2(p.x, p.y)));
  const derivedBottomContour = draftPushedBottomRing(outerContour, frame.draftExpansionMm);
  const rings = wallRingsFor(input, frame, outerContour, derivedBottomContour);
  return { frame, floorDatumZ, contour, outerContour, derivedBottomContour, rings };
}

/** The skirt lofted on `r` (the wall's ridge bearing on the baseplate's top), and the wall's profiles. Caller owns the
 * geometry. */
function loftHalfWalls(input: SideEnclosureInput, r: HalfRings): { geometry: THREE.BufferGeometry; boundaryProfiles: WallCriticalProfile[] } {
  const { frame, outerContour, rings, floorDatumZ } = r;
  const innerContour = offsetPolygon2D(outerContour, -frame.wallThicknessMm);
  const bottomOuterContour = rings.bottom.map((p) => new THREE.Vector2(p.x, p.y));
  const boundaryProfiles: WallCriticalProfile[] = [];
  if (innerContour.length >= 3 && outerContour.length >= 3) {
    const numPts = Math.min(innerContour.length, outerContour.length);
    for (let i = 0; i < numPts; i++) {
      const prev = innerContour[(i - 1 + numPts) % numPts];
      const next = innerContour[(i + 1) % numPts];
      const curr = innerContour[i];
      const v1 = new THREE.Vector2().subVectors(curr, prev).normalize();
      const v2 = new THREE.Vector2().subVectors(next, curr).normalize();
      const n1 = new THREE.Vector2(v1.y, -v1.x);
      const n2 = new THREE.Vector2(v2.y, -v2.x);
      const bisect2D = new THREE.Vector2().addVectors(n1, n2).normalize();
      const outwardNormal = new THREE.Vector3(bisect2D.x, bisect2D.y, 0);
      // Each top vertex's own bottom vertex: the edited bottom at that vertex (the rings are paired).
      const k = rings.originalIndex[i];
      const bo = new THREE.Vector3(bottomOuterContour[k].x, bottomOuterContour[k].y, floorDatumZ);
      boundaryProfiles.push({ bo, bisectorAxis: outwardNormal });
    }
  }
  const geometry = buildFlatSidewallGeometry(
    rings, frame.wallThicknessMm, floorDatumZ, input.faceplateBottomZ, frame.baseplateThicknessMm
  );
  return { geometry, boundaryProfiles };
}

/** What the walls step hands the hardware step and the result: the skirt, the profiles, the parts' reports, and the keys
 * whose cap box reaches the case. */
interface HalfWallsStep {
  geometry: THREE.BufferGeometry;
  boundaryProfiles: WallCriticalProfile[];
  mounts: MountToWallReport[];
  capStrikes: CapRuleStrike[];
}

/** THE WALLS STEP: the skirt on the read's rings `r`, each part checked with its resolved seat (`seats`) on the
 * walls in plan it was resolved on (`seatWalls`), and THE CAP RULE: the rim, the head pads and the bolsters against
 * every key's cap box (`capRuleStrikes`). */
export function buildHalfWallsStep(
  input: SideEnclosureInput, r: HalfRings, seats: readonly MountToWallInput[], seatWalls: SeatWalls | null,
): HalfWallsStep {
  const lofted = loftHalfWalls(input, r);
  // The wall holes, cut from the walls alone before anything joins them.
  const geometry = input.mf
    ? wallsLessHoles(input.mf, lofted.geometry, input.wallHoles, r.outerContour, {
      floorZ: r.floorDatumZ, wallThicknessMm: r.frame.wallThicknessMm, leanMm: r.frame.draftExpansionMm,
    })
    : lofted.geometry;
  if (geometry !== lofted.geometry) lofted.geometry.dispose();
  const loft = { ...lofted, geometry };
  const mounts = flatPartsOnWalls(seatWalls, seats, r.frame.baseplateTopZ, input.faceplateBottomZ);
  const capStrikes = capRuleStrikes(input.capFloors, {
    rimZ: input.faceplateTopZ,
    padZ: input.faceplateHeadPad ? input.faceplateBottomZ : -Infinity,
    bolsterZ: r.frame.topZ,
  });
  return { ...loft, mounts, capStrikes };
}
