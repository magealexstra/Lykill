/**
 * sculptedShell.mirror.ts -- a right half is built as the mirror image of a left one: the halves
 * mirror exactly.
 *
 * The board files are exact mirrors (every right socket's matrix is its left partner's reflected in
 * x, bit for bit), but the construction is not mirror-symmetric: the walls' loops start where
 * the Clipper offset happens to start them and run CCW, and Manifold's unions and constructors
 * triangulate by position. Built in its own frame, a right half came out up to 0.57 mm off the left's
 * mirror. So a right half is built in the build frame, its own frame reflected in x (`x -> -x`): its
 * sockets, its socket body, its feet and holes are reflected in, the left's construction
 * runs on them (loop start, loop direction, stitching and all), and the result is reflected back.
 * Where the inputs are the left's mirror, the build-frame inputs are the left's own and the right half
 * is the left's result reflected, exactly.
 *
 * The socket in the build frame (its band and underside) is `sculptedShell.template.ts`'s.
 *
 * Reflecting negates x exactly and reverses each triangle's winding, so reflecting twice gives the
 * input back bit for bit.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { WallBossPlan } from '../sculptedWalls';
import type { SculptedBaseplate } from '../sculptedBaseplate';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { mirrorX } from '../../shell/outline2d';

/** A mesh reflected in x: x negated, each triangle's winding reversed. */
export function mirrorMeshX<M extends ShellMeshArrays>(mesh: M): M {
  const P = Float32Array.from(mesh.vertProperties);
  for (let i = 0; i < P.length; i += 3) P[i] = -P[i];
  const T = Uint32Array.from(mesh.triVerts);
  for (let t = 0; t < T.length; t += 3) { const b = T[t + 1]; T[t + 1] = T[t + 2]; T[t + 2] = b; }
  return { ...mesh, vertProperties: P, triVerts: T };
}

/** A socket reflected in x: the same local frame at the reflected pose (`S M S`, `S` = diag(-1, 1,
 * 1)), the collar corners renumbered so corner 0 stays local (-x, -y), its tent reflected. */
export function mirrorSocketX(s: SocketCriticalPoints3D): SocketCriticalPoints3D {
  const e = s.worldMatrix.elements;
  const m = new THREE.Matrix4();
  // Column-major: element (row r, column c) is e[4c + r]; S M S negates row 0 and column 0 but (0, 0).
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m.elements[4 * c + r] = (r === 0) !== (c === 0) ? -e[4 * c + r] : e[4 * c + r];
  const v = (p: THREE.Vector3) => new THREE.Vector3(-p.x, p.y, p.z);
  const corners = (q: SocketCriticalPoints3D['topCollar']): SocketCriticalPoints3D['topCollar'] => [v(q[1]), v(q[0]), v(q[3]), v(q[2])];
  const loop = (l: THREE.Vector3[] | undefined) => (l ? l.map(v).reverse() : undefined);
  const r = s.worldRotation;
  return {
    ...s,
    worldPosition: v(s.worldPosition),
    worldRotation: new THREE.Euler(r.x, -r.y, -r.z, r.order),
    worldMatrix: m,
    topCollar: corners(s.topCollar),
    botCollar: corners(s.botCollar),
    topCollarLoop: loop(s.topCollarLoop),
    botCollarLoop: loop(s.botCollarLoop),
    // The tent reflected, its pivot in x and its turn about Y negated (`S R_y(a) S = R_y(-a)`).
    ...(s.handTent ? { handTent: { aboutYRad: -s.handTent.aboutYRad, aboutXRad: s.handTent.aboutXRad, pivot: [-s.handTent.pivot[0], s.handTent.pivot[1], s.handTent.pivot[2]] } } : {}),
  };
}

/** Plan points (bosses, feet, holes) reflected in x; `null` stays `null`. */
export function mirrorPointsX<T extends { x: number }>(points: T[]): T[];
export function mirrorPointsX<T extends { x: number }>(points: T[] | null | undefined): T[] | null;
export function mirrorPointsX<T extends { x: number }>(points: T[] | null | undefined): T[] | null {
  return points ? points.map(mirrorX) : null;
}

/** The bosses reflected: their centres and webs (the plan direction `a` becomes `pi - a`). */
export function mirrorWallBossPlanX(plan: WallBossPlan): WallBossPlan {
  return {
    ...plan,
    bosses: plan.bosses.map((b) => ({
      ...b,
      x: -b.x,
      web: {
        ...b.web,
        dirRad: Math.PI - b.web.dirRad,
      },
    })),
    skipped: plan.skipped.map(mirrorX),
  };
}

export function mirrorBaseplateX(bp: SculptedBaseplate): SculptedBaseplate {
  return { ...bp, mesh: mirrorMeshX(bp.mesh), feet: bp.feet.map((f) => (f.at === 'screw' && f.pocketAt ? { ...mirrorX(f), pocketAt: mirrorX(f.pocketAt) } : mirrorX(f))), centre: mirrorX(bp.centre) };
}
