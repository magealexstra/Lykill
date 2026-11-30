/**
 * manifoldMeshArrays.ts -- a solid's mesh as plain arrays and back: the three-figures-a-point, three-points-a-triangle
 * form the builders pass between stages, and the Manifold made from it. The wrap hands the arrays to the solid as they
 * are; the copy-out takes its own copy of each array, so what it returns outlives the solid.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldModule, ManifoldInstance } from './manifoldInit';

/** A solid's mesh as arrays: three figures (x, y, z) a vertex, three vertex indices a triangle. */
export interface SolidArrays {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** The solid `mesh` describes, positions only. The solid reads `mesh`'s arrays in place; the caller owns the solid. */
export function solidFromArrays(mf: ManifoldModule, mesh: SolidArrays): ManifoldInstance {
  return new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: mesh.vertProperties, triVerts: mesh.triVerts }));
}

/** A copy of `mesh`'s vertices and triangles as plain arrays: for a mesh already read from a solid. */
export function copyArrays(mesh: SolidArrays): SolidArrays {
  return { vertProperties: Float32Array.from(mesh.vertProperties), triVerts: Uint32Array.from(mesh.triVerts) };
}

/** A copy of `solid`'s vertices and triangles as plain arrays. */
export function arraysOfSolid(solid: ManifoldInstance): SolidArrays {
  return copyArrays(solid.getMesh());
}
