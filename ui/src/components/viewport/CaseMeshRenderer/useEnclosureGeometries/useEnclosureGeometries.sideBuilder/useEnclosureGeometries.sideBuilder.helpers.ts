/**
 * useEnclosureGeometries.sideBuilder.helpers.ts -- a plan-space helper of the side builder: the wall profiles the
 * collision split reads on a given outline.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { WallCriticalProfile, offsetPolygon2D } from '../../../enclosure';

/**
 * What the collision split reads of the wall on a given outline: per vertex of the wall's inner face,
 * the outward bisector there and the derived bottom outer point with the same index -- the fields of
 * `boundaryProfiles` it reads, computed the same way, so the split can run on the unedited outline, and on an
 * unedited one it reads exactly the wall's own.
 */
export function splitProfilesOn(
  outer: THREE.Vector2[],
  bottom: THREE.Vector2[],
  wallThicknessMm: number
): Array<Pick<WallCriticalProfile, 'bo' | 'bisectorAxis'>> {
  const inner = offsetPolygon2D(outer, -wallThicknessMm);
  if (inner.length < 3 || outer.length < 3 || bottom.length === 0) return [];
  const numPts = Math.min(inner.length, outer.length);
  const profiles: Array<Pick<WallCriticalProfile, 'bo' | 'bisectorAxis'>> = [];
  for (let i = 0; i < numPts; i++) {
    const prev = inner[(i - 1 + numPts) % numPts];
    const next = inner[(i + 1) % numPts];
    const v1 = new THREE.Vector2().subVectors(inner[i], prev).normalize();
    const v2 = new THREE.Vector2().subVectors(next, inner[i]).normalize();
    const bisect2D = new THREE.Vector2().addVectors(new THREE.Vector2(v1.y, -v1.x), new THREE.Vector2(v2.y, -v2.x)).normalize();
    profiles.push({
      bo: new THREE.Vector3(bottom[i % bottom.length].x, bottom[i % bottom.length].y, 0),
      bisectorAxis: new THREE.Vector3(bisect2D.x, bisect2D.y, 0),
    });
  }
  return profiles;
}
