/**
 * Candidate Adjacency Calculation Engine -- pure geometry helpers: a key-frame offset and a centroid, shared by the
 * delete's home and the viewport's adjacency overlay.
 *
 * Strictly zero emojis.
 */

import * as THREE from 'three';

/**
 * Offsets a 3D position in the local reference frame of the key node.
 */
export function computePinnedPosition(
  basePos: [number, number, number],
  rotation: readonly [number, number, number],
  offsetLocal: [number, number, number]
): [number, number, number] {
  if (rotation[0] === 0 && rotation[1] === 0 && rotation[2] === 0) {
    return [
      basePos[0] + offsetLocal[0],
      basePos[1] + offsetLocal[1],
      basePos[2] + offsetLocal[2],
    ];
  }
  const euler = new THREE.Euler(rotation[0], rotation[1], rotation[2], 'XYZ');
  const vec = new THREE.Vector3(offsetLocal[0], offsetLocal[1], offsetLocal[2]);
  vec.applyEuler(euler);
  return [basePos[0] + vec.x, basePos[1] + vec.y, basePos[2] + vec.z];
}

/**
 * Computes average centroid vector of an array of positions.
 */
export function computeCentroid(positions: [number, number, number][]): [number, number, number] {
  if (positions.length === 0) return [0, 0, 0];
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  for (const pos of positions) {
    sumX += pos[0];
    sumY += pos[1];
    sumZ += pos[2];
  }
  return [sumX / positions.length, sumY / positions.length, sumZ / positions.length];
}
