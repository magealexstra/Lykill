import type * as THREE from 'three';

/**
 * A part GLB with no normals is lit as near-black; flat-shade it (hard edges). Nothing on disk changes.
 * An indexed geometry is split first (`toNonIndexed`); one already non-indexed is shaded as it is. A mesh that
 * carries normals is left alone. Shared by the socket, switch and keycap loaders.
 */
export function flatShadeIfNoNormals(mesh: THREE.Mesh): void {
  if (mesh.geometry.getAttribute('normal')) return;
  if (mesh.geometry.index) mesh.geometry = mesh.geometry.toNonIndexed();
  mesh.geometry.computeVertexNormals();
}
