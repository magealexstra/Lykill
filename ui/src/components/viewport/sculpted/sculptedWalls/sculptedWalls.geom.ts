/**
 * sculptedWalls.geom.ts -- the small geometry every sculptedWalls module shares: the vector helpers
 * the plate module does not already export, the closest point on a triangle, the 2D polygon helpers,
 * and the socket frames (up, local frame, box test, nearest socket) the band and the columns read.
 *
 * `sub`, `add`, `cross`, `dot`, `len3`, `nrm` and `edgeKey` are the plate module's, re-exported here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec2, Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { signedArea } from '../../shell/outline2d';
import type { SocketBox } from '../sculptedPlate/sculptedPlate.types';
import { add, sub, dot } from '../sculptedPlate/sculptedPlate.soup';

export { add, cross, dot, edgeKey, len3, nrm, sub } from '../sculptedPlate/sculptedPlate.soup';

export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];

/** Closest point on triangle abc to p (Ericson, Real-Time Collision Detection 5.1.5). */
export function closestOnTri(p: Vec3, a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return add(b, sub(c, b), w);
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  return add(add(a, ab, v), ac, w);
}

// =============================================================================
// 2D polygons
// =============================================================================

/** Cumulative arc length of a closed polygon: `s[i]` at vertex i, `s[n]` the perimeter. */
export const cumLen = (pts: Vec2[]): number[] => {
  const s = [0];
  for (let i = 1; i <= pts.length; i++) {
    const p = pts[i - 1], q = pts[i % pts.length];
    s.push(s[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return s;
};

/** Equal arc-length resampling of a closed polygon, starting at its first vertex (at least 12). */
export function resample(poly: Vec2[], spacing: number): Vec2[] {
  const n = poly.length;
  const seg: number[] = [];
  let L = 0;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    seg.push(l);
    L += l;
  }
  const count = Math.max(12, Math.round(L / spacing));
  const step = L / count;
  const out: Vec2[] = [];
  let i = 0, acc = 0;
  for (let k = 0; k < count; k++) {
    const target = k * step;
    while (i < n - 1 && acc + seg[i] < target - 1e-9) { acc += seg[i]; i++; }
    const u = seg[i] > 0 ? (target - acc) / seg[i] : 0;
    const p = poly[i], q = poly[(i + 1) % n];
    out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]);
  }
  return out;
}

/** The polygon with the largest absolute area. */
export const largest = (ps: Vec2[][]): Vec2[] => ps.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a));

// =============================================================================
// Socket frames
// =============================================================================

/** The tolerance the walls ask a socket's box with (`SocketFrames.socketOfPt`) in the wall build, mm: the walls' read
 * (`sculptedShell.wallsRead.ts`) shows a socket never asked only past it, so both hold this one figure. */
export const BOX_ASK_MM = 0.12;

export interface SocketFrames {
  sockets: SocketCriticalPoints3D[];
  /** Each socket's up (its local +z in world). */
  ups: Vec3[];
  /** A world point in socket k's local frame. */
  loc(p: Vec3, k: number): Vec3;
  /** Is p inside socket k's box (its own placeholder's half widths and depth), grown by tol? */
  inBox(p: Vec3, k: number, tol: number): boolean;
  /** The first socket whose box holds p, or -1. */
  socketOfPt(p: Vec3, tol: number): number;
  /** The socket whose origin is nearest p (the first on a tie). */
  nearestSocket(p: Vec3): number;
}

/** The sockets' frames; `boxes` each socket's own box, in the same order (the plate's placeholders). */
export function socketFrames(sockets: SocketCriticalPoints3D[], boxes: readonly SocketBox[]): SocketFrames {
  const invs = sockets.map((s) => new THREE.Matrix4().copy(s.worldMatrix).invert());
  const ups = sockets.map((s) => {
    const u = new THREE.Vector3(0, 0, 1).transformDirection(s.worldMatrix);
    return [u.x, u.y, u.z] as Vec3;
  });
  const loc = (p: Vec3, k: number): Vec3 => {
    const q = new THREE.Vector3(...p).applyMatrix4(invs[k]);
    return [q.x, q.y, q.z];
  };
  const inBox = (p: Vec3, k: number, tol: number): boolean => {
    const l = loc(p, k);
    const b = boxes[k];
    return Math.abs(l[0]) <= b.halfX + tol && Math.abs(l[1]) <= b.halfY + tol && l[2] <= tol && l[2] >= -b.depth - tol;
  };
  const socketOfPt = (p: Vec3, tol: number): number => sockets.findIndex((_, k) => inBox(p, k, tol));
  const nearestSocket = (p: Vec3): number => {
    let b = 0, bd = Infinity;
    sockets.forEach((s, k) => {
      const w = s.worldPosition;
      const d = Math.hypot(p[0] - w.x, p[1] - w.y, p[2] - w.z);
      if (d < bd) { bd = d; b = k; }
    });
    return b;
  };
  return { sockets, ups, loc, inBox, socketOfPt, nearestSocket };
}
