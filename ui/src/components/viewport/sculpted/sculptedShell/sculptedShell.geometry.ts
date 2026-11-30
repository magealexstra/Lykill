/**
 * sculptedShell.geometry.ts -- the shell's meshes as the viewport draws them.
 *
 * Non-indexed: every triangle carries its own three vertices, so the STL written from the geometry
 * (`services/exportService/` `exportBufferGeometryToBinarySTL`) has the mesh's triangles in the mesh's
 * order, and each face is flat-shaded with its own normal (`toNonIndexed` then `computeVertexNormals`, so no
 * crease is smoothed over). Every sculpted case is drawn this way, coarse or finished: the viewport shows what the
 * user gets, the triangles the export writes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';

export interface ShellMeshArrays {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

function nonIndexedPositions(mesh: ShellMeshArrays): Float32Array {
  const { vertProperties: P, triVerts: T } = mesh;
  const out = new Float32Array(T.length * 3);
  for (let c = 0; c < T.length; c++) {
    const v = T[c];
    out[3 * c] = P[3 * v];
    out[3 * c + 1] = P[3 * v + 1];
    out[3 * c + 2] = P[3 * v + 2];
  }
  return out;
}

/** A case or a baseplate as drawn: non-indexed, per-face normals. */
export function flatShadedGeometry(mesh: ShellMeshArrays): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(nonIndexedPositions(mesh), 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
