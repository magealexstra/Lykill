/**
 * Three.js geometry adapter for Manifold raw mesh outputs.
 *
 * Converts Manifold raw Mesh structures (vertProperties + triVerts) into
 * Three.js BufferGeometry with calculated smooth vertex normals.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';

interface ManifoldRawMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  numProp?: number;
}

/**
 * Converts a raw Manifold Mesh into a Three.js BufferGeometry with calculated smooth normals.
 *
 * @param mesh Object containing vertProperties Float32Array and triVerts Uint32Array.
 * @returns Three.js BufferGeometry ready for rendering.
 */
export function manifoldMeshToBufferGeometry(
  mesh: ManifoldRawMesh
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const numProp = mesh.numProp ?? 3;

  let positions: Float32Array;
  if (numProp === 3) {
    positions = new Float32Array(mesh.vertProperties);
  } else {
    // If vertProperties contains additional custom properties, extract only XYZ (first 3 floats per vertex)
    const numVerts = Math.floor(mesh.vertProperties.length / numProp);
    positions = new Float32Array(numVerts * 3);
    for (let i = 0; i < numVerts; i++) {
      positions[i * 3] = mesh.vertProperties[i * numProp];
      positions[i * 3 + 1] = mesh.vertProperties[i * numProp + 1];
      positions[i * 3 + 2] = mesh.vertProperties[i * numProp + 2];
    }
  }

  const indices = new Uint32Array(mesh.triVerts);

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  return geometry;
}
