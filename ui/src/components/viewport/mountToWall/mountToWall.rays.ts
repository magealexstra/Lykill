/**
 * mountToWall.rays.ts -- rays against the walls' triangles: the triangles near a part (`wallTrianglesNear`,
 * `trianglesNear`), the first face a ray meets (`firstHit`), the solid it passes through (`throughSolid`) and WHAT THE
 * WALL IS (`isWallFace`): one answer for the snap (`mountToWall.snap/`), the band's check (`mountToWall.band.ts`) and
 * the arms' reach (`mountToWall.arms.ts`), which all look for a wall with them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';

/** A face is a wall's own when its normal is within 45 degrees of horizontal, strictly. Past it a face is the plate's
 * when it looks down and the wall's foot when it looks up (the ridge's 45-degree chamfer, a step low down). */
const WALL_NORMAL_MAX_Z = Math.SQRT1_2;

/**
 * WHAT THE WALL IS (one rule for every reader): a face of normal `n` is the wall's solid unless it LOOKS DOWN (the
 * plate's, over the mount). A wall's own face and any face that looks up (the ridge chamfer, the wall's foot) are the
 * wall.
 */
export const isWallFace = (n: THREE.Vector3): boolean => n.z > -WALL_NORMAL_MAX_Z;

/** A ray cast on through a face starts this far past it. */
const RAY_STEP_MM = 1e-4;

/** The walls' triangles near the mount, with each one's unit normal. */
export interface WallTris {
  v: Float32Array;
  t: number[];
  n: THREE.Vector3[];
}

export function wallTrianglesNear(walls: Manifold, centre: THREE.Vector3, radius: number): WallTris {
  const mesh = walls.getMesh();
  const np = mesh.numProp;
  const v = new Float32Array((mesh.vertProperties.length / np) * 3);
  for (let i = 0, j = 0; i < mesh.vertProperties.length; i += np, j += 3) {
    v[j] = mesh.vertProperties[i]; v[j + 1] = mesh.vertProperties[i + 1]; v[j + 2] = mesh.vertProperties[i + 2];
  }
  const t: number[] = [];
  const n: THREE.Vector3[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ac = new THREE.Vector3();
  for (let k = 0; k < mesh.triVerts.length; k += 3) {
    const ia = mesh.triVerts[k] * 3, ib = mesh.triVerts[k + 1] * 3, ic = mesh.triVerts[k + 2] * 3;
    if (!boxNear(v, ia, ib, ic, centre, radius)) continue;
    a.fromArray(v, ia); b.fromArray(v, ib); c.fromArray(v, ic);
    t.push(mesh.triVerts[k], mesh.triVerts[k + 1], mesh.triVerts[k + 2]);
    n.push(new THREE.Vector3().subVectors(b, a).cross(ac.subVectors(c, a)).normalize());
  }
  return { v, t, n };
}

/** Whether the box of the triangle whose corners start at `ia`, `ib`, `ic` in `v` comes within `radius` of `centre` on
 * every axis. */
function boxNear(v: Float32Array, ia: number, ib: number, ic: number, centre: THREE.Vector3, radius: number): boolean {
  return !(Math.min(v[ia], v[ib], v[ic]) > centre.x + radius || Math.max(v[ia], v[ib], v[ic]) < centre.x - radius
    || Math.min(v[ia + 1], v[ib + 1], v[ic + 1]) > centre.y + radius || Math.max(v[ia + 1], v[ib + 1], v[ic + 1]) < centre.y - radius
    || Math.min(v[ia + 2], v[ib + 2], v[ic + 2]) > centre.z + radius || Math.max(v[ia + 2], v[ib + 2], v[ic + 2]) < centre.z - radius);
}

/** Those of `tris` whose box comes within `radius` of `centre` (the same vertices, fewer faces). */
export function trianglesNear(tris: WallTris, centre: THREE.Vector3, radius: number): WallTris {
  const t: number[] = [];
  const n: THREE.Vector3[] = [];
  for (let k = 0; k < tris.n.length; k++) {
    if (!boxNear(tris.v, tris.t[3 * k] * 3, tris.t[3 * k + 1] * 3, tris.t[3 * k + 2] * 3, centre, radius)) continue;
    t.push(tris.t[3 * k], tris.t[3 * k + 1], tris.t[3 * k + 2]);
    n.push(tris.n[k]);
  }
  return { v: tris.v, t, n };
}

/** The first face a ray meets (both sides), its distance and index; null for none. Moller-Trumbore, on the flat
 * arrays, nothing allocated per face. */
export function firstHit(tris: WallTris, origin: THREE.Vector3, dir: THREE.Vector3): { d: number; tri: number } | null {
  const { v, t } = tris;
  const ox = origin.x, oy = origin.y, oz = origin.z, dx = dir.x, dy = dir.y, dz = dir.z;
  let bestD = Infinity, bestTri = -1;
  for (let k = 0; k < tris.n.length; k++) {
    const ia = t[3 * k] * 3, ib = t[3 * k + 1] * 3, ic = t[3 * k + 2] * 3;
    const ax = v[ia], ay = v[ia + 1], az = v[ia + 2];
    const e1x = v[ib] - ax, e1y = v[ib + 1] - ay, e1z = v[ib + 2] - az;
    const e2x = v[ic] - ax, e2y = v[ic + 1] - ay, e2z = v[ic + 2] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = ox - ax, sy = oy - ay, sz = oz - az;
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const w = (dx * qx + dy * qy + dz * qz) * inv;
    if (w < 0 || u + w > 1) continue;
    const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (d < 0) continue;
    if (bestTri < 0 || d < bestD) { bestD = d; bestTri = k; }
  }
  return bestTri < 0 ? null : { d: bestD, tri: bestTri };
}

/** Where a ray enters the solid it first meets and where it leaves it (a ray starting inside enters at 0), and the face
 * it leaves by (`null` where it never leaves). `hit` is the ray's first face, `firstHit`'s answer, when the caller has
 * it already. */
export function throughSolid(
  tris: WallTris, origin: THREE.Vector3, dir: THREE.Vector3, hit: { d: number; tri: number } | null = firstHit(tris, origin, dir),
): { inMm: number; outMm: number; outTri: number | null } | null {
  if (!hit) return null;
  if (tris.n[hit.tri].dot(dir) > 0) return { inMm: 0, outMm: hit.d, outTri: hit.tri };
  const past = origin.clone().addScaledVector(dir, hit.d + RAY_STEP_MM);
  const exit = firstHit(tris, past, dir);
  return { inMm: hit.d, outMm: exit ? hit.d + RAY_STEP_MM + exit.d : Infinity, outTri: exit ? exit.tri : null };
}
