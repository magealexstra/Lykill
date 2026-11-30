/**
 * Baseplate accessories, both engines': the feet, their display cones and the tripod boss.
 *
 * The feet at the screws (`types/keyboardTypes.feet.ts`): one at every baseplate screw, its bumpon pocket over the
 * screw head's recess (`manifold/manifoldBaseplate.ts` cuts both), so the bumpon covers the screw; the keyboard adds
 * its placed feet and the mount leg to them (`baseplateGenerator.legs.ts` `baseplateFeetOf`). The silicone feet are
 * drawn as display cones under them, each under its leg; the 1/4"-20 UNC tripod mounting boss is the other accessory.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { TRIPOD_MOUNT_SPEC } from '@/data/hardwareCatalog';
import type { Foot } from '@/types/keyboardTypes.feet';

/** The feet at the screws: one at every baseplate screw position, in the screws' order, a bare pocket (no leg). A
 * half's screws are already its own (a right half's mirrored from the left's where the halves rule says so), so its
 * feet are mirrored with them. */
export const feetAtScrews = (screws: ReadonlyArray<{ x: number; y: number }>): Foot[] =>
  screws.map((s) => ({ at: 'screw', x: s.x, y: s.y, legHeightMm: 0 }));

/**
 * The silicone feet under the baseplate, drawn as shallow cones hanging from each foot's desk face `deskZ` (the slab's
 * underside, or its leg's bottom face), exactly where given.
 */
export function buildRubberFeetGeometry(
  centres: ReadonlyArray<{ x: number; y: number; deskZ: number }>,
  footRadiusMm: number,
  radialSegments: number = 16
): THREE.BufferGeometry {
  /** The silicone pad's height below the desk face, mm. */
  const footHeight = 1.2;
  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addVertex = (x: number, y: number, z: number): number => {
    positions.push(x, y, z);
    return vertOffset++;
  };

  for (const center of centres) {
    const zDesk = center.deskZ;
    const centerIdx = addVertex(center.x, center.y, zDesk - footHeight);
    const ringVerts: number[] = [];

    for (let s = 0; s < radialSegments; s++) {
      const theta = (s / radialSegments) * Math.PI * 2;
      ringVerts.push(addVertex(center.x + footRadiusMm * Math.cos(theta), center.y + footRadiusMm * Math.sin(theta), zDesk));
    }

    // Cone fan
    for (let s = 0; s < radialSegments; s++) {
      const sNext = (s + 1) % radialSegments;
      indices.push(centerIdx, ringVerts[s], ringVerts[sNext]);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The 1/4"-20 UNC camera tripod mounting boss at `center`, standing on `bottomZ`.
 *
 * Dimensions from `TRIPOD_MOUNT_SPEC` (`@/data/hardwareCatalog.ts`): a 1/4"-20 heat-set insert needs an
 * 8.86 mm pilot and is 7.62 mm long, so the boss stands taller than the insert it seats.
 */
export function buildTripodBossGeometry(
  center: THREE.Vector2,
  bottomZ: number,
  radialSegments: number = 16
): THREE.BufferGeometry {
  const outerR = TRIPOD_MOUNT_SPEC.bossOuterDiameterMm / 2.0;
  const innerR = TRIPOD_MOUNT_SPEC.pilotDiameterMm / 2.0;
  const bossH = TRIPOD_MOUNT_SPEC.bossHeightMm;
  const zBase = bottomZ;
  const zTop = bottomZ + bossH;

  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addVertex = (x: number, y: number, z: number): number => {
    positions.push(x, y, z);
    return vertOffset++;
  };

  const botOut: number[] = [];
  const topOut: number[] = [];
  const topIn: number[] = [];
  const botIn: number[] = [];

  for (let s = 0; s < radialSegments; s++) {
    const theta = (s / radialSegments) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    botOut.push(addVertex(center.x + outerR * cosT, center.y + outerR * sinT, zBase));
    topOut.push(addVertex(center.x + outerR * cosT, center.y + outerR * sinT, zTop));
    topIn.push(addVertex(center.x + innerR * cosT, center.y + innerR * sinT, zTop));
    botIn.push(addVertex(center.x + innerR * cosT, center.y + innerR * sinT, zBase));
  }

  for (let s = 0; s < radialSegments; s++) {
    const sNext = (s + 1) % radialSegments;
    // Outer wall
    indices.push(
      botOut[s],
      botOut[sNext],
      topOut[sNext],
      botOut[s],
      topOut[sNext],
      topOut[s]
    );
    // Top rim
    indices.push(
      topOut[s],
      topOut[sNext],
      topIn[sNext],
      topOut[s],
      topIn[sNext],
      topIn[s]
    );
    // Inner bore
    indices.push(
      topIn[s],
      topIn[sNext],
      botIn[sNext],
      topIn[s],
      botIn[sNext],
      botIn[s]
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
