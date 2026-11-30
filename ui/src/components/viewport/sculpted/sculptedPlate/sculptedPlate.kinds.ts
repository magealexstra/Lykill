/**
 * sculptedPlate.kinds.ts -- per-face kind tags carried through the plate's Manifold calls (the
 * constructor, the union, the constructor after the notch fill) without changing what Manifold
 * builds. The rule, per output triangle:
 * 1. Its three vertices are an input triangle's (same float32 positions): that triangle's kind.
 * 2. Otherwise (Manifold split or simplified it): the kind of the input triangle under its
 *    centroid, searched first in the coplanar group its `faceID` names (for a mesh built without
 *    `faceID`, Manifold numbers each coplanar group by one of its triangles), then in the whole
 *    input. A group can mix kinds: a join end quad is coplanar with the socket end face it caps.
 * 3. Failing both, the kind of the triangle the `faceID` names.
 * `faceID` is never supplied to Manifold: supplying it stops Manifold merging coplanar triangles,
 * and the 5x6 left plate grows from 2504 to 2672 triangles.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import { cross, dot, sub } from './sculptedPlate.soup';
import type { PlateFaceKind } from './sculptedPlate.types';

const KIND_OF_TAG: Record<string, PlateFaceKind> = {
  top: 'socketTop',
  bottom: 'socketBottom',
  'side+x': 'socketSide',
  'side-x': 'socketSide',
  'side+y': 'socketSide',
  'side-y': 'socketSide',
  inner: 'socketInner',
  loftTop: 'loftTop',
  loftBottom: 'loftBottom',
  'loft+x': 'loftSide',
  'loft-x': 'loftSide',
  'loft+y': 'loftSide',
  'loft-y': 'loftSide',
  'loft?': 'loftSide',
  joinTop: 'joinTop',
  joinBottom: 'joinBottom',
  joinEnd: 'joinEnd',
};

/** A soup or socket face tag as a plate face kind. */
export function kindOfTag(tag: string): PlateFaceKind {
  const k = KIND_OF_TAG[tag];
  if (!k) throw new Error(`no plate face kind for tag '${tag}'`);
  return k;
}

interface ManifoldMeshView {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  runIndex: Uint32Array;
  runOriginalID: Uint32Array;
  faceID: Uint32Array;
}

/** One input to a Manifold call, as the kind lookup sees it. */
export interface KindSource {
  kinds: PlateFaceKind[];
  /** The input mesh. */
  mesh: { vertProperties: Float32Array; triVerts: Uint32Array };
  /** Exact position (float32 bits) to the input's first vertex there. */
  vertexAt: Map<string, number>;
  /** Sorted vertex triple to the input's triangle. */
  triByVerts: Map<string, number>;
  /** Coplanar group (Manifold's `faceID`) to its input triangles, from `attachGroups`. */
  groups: Map<number, number[]>;
}

const positionKey = (bits: Uint32Array, i: number): string => `${bits[3 * i]},${bits[3 * i + 1]},${bits[3 * i + 2]}`;
const tripleKey = (a: number, b: number, c: number): string => {
  const s = a < b ? (b < c ? [a, b, c] : a < c ? [a, c, b] : [c, a, b]) : (a < c ? [b, a, c] : b < c ? [b, c, a] : [c, b, a]);
  return `${s[0]},${s[1]},${s[2]}`;
};
const bitsOf = (vp: Float32Array) => new Uint32Array(vp.buffer, vp.byteOffset, vp.length);

/** An input mesh (numProp 3) and the kind of each of its triangles. */
export function kindSource(vertProperties: Float32Array, triVerts: Uint32Array, kinds: PlateFaceKind[]): KindSource {
  const bits = bitsOf(vertProperties);
  const vertexAt = new Map<string, number>();
  for (let i = 0; i < vertProperties.length / 3; i++) {
    const k = positionKey(bits, i);
    if (!vertexAt.has(k)) vertexAt.set(k, i);
  }
  const canon = (i: number) => vertexAt.get(positionKey(bits, i))!;
  const triByVerts = new Map<string, number>();
  for (let t = 0; t < kinds.length; t++) triByVerts.set(tripleKey(canon(triVerts[3 * t]), canon(triVerts[3 * t + 1]), canon(triVerts[3 * t + 2])), t);
  return { kinds, mesh: { vertProperties, triVerts }, vertexAt, triByVerts, groups: new Map() };
}

/** The input triangle an output triangle `t` of `out` is, by exact positions, or -1. */
function sameTriangle(src: KindSource, out: { triVerts: Uint32Array }, keyOf: (i: number) => string, t: number): number {
  const a = src.vertexAt.get(keyOf(out.triVerts[3 * t]));
  const b = src.vertexAt.get(keyOf(out.triVerts[3 * t + 1]));
  const c = src.vertexAt.get(keyOf(out.triVerts[3 * t + 2]));
  if (a === undefined || b === undefined || c === undefined) return -1;
  return src.triByVerts.get(tripleKey(a, b, c)) ?? -1;
}

/** Reads the source's coplanar groups off the Manifold built from it alone (its `getMesh()`):
 * each output triangle that is an input triangle joins the group its `faceID` names. */
export function attachGroups(src: KindSource, built: { vertProperties: Float32Array; triVerts: Uint32Array; faceID: Uint32Array }): void {
  const bits = bitsOf(built.vertProperties);
  const keyOf = (i: number) => positionKey(bits, i);
  for (let t = 0; t < built.triVerts.length / 3; t++) {
    const i = sameTriangle(src, built, keyOf, t);
    if (i < 0) continue;
    const g = src.groups.get(built.faceID[t]);
    if (g) g.push(i); else src.groups.set(built.faceID[t], [i]);
  }
}

/** Whether `p` lies on input triangle `t` (within 1e-4 mm of its plane, inside it). */
function onTriangle(m: KindSource['mesh'], t: number, p: Vec3): boolean {
  const vp = m.vertProperties, tv = m.triVerts;
  const P = (i: number): Vec3 => [vp[3 * i], vp[3 * i + 1], vp[3 * i + 2]];
  const a = P(tv[3 * t]), b = P(tv[3 * t + 1]), c = P(tv[3 * t + 2]);
  const e1 = sub(b, a), e2 = sub(c, a), w = sub(p, a);
  const n = cross(e1, e2);
  const nn = dot(n, n);
  if (nn < 1e-18 || Math.abs(dot(w, n)) / Math.sqrt(nn) > 1e-4) return false;
  const u = dot(cross(w, e2), n) / nn, v = dot(cross(e1, w), n) / nn;
  return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6;
}

/** Kinds of a Manifold output mesh's triangles: `runOriginalID` picks the source; a run of no
 * known source is `fallback` (a hull), or an error when `fallback` is null. */
export function kindsFromRuns(mesh: ManifoldMeshView, sources: Map<number, KindSource>, fallback: PlateFaceKind | null): PlateFaceKind[] {
  const triCount = mesh.triVerts.length / 3;
  const out: PlateFaceKind[] = new Array(triCount);
  const bits = bitsOf(mesh.vertProperties);
  const posKeys: Array<string | undefined> = new Array(mesh.vertProperties.length / 3);
  const keyOf = (i: number) => (posKeys[i] ??= positionKey(bits, i));
  for (let r = 0; r < mesh.runOriginalID.length; r++) {
    const src = sources.get(mesh.runOriginalID[r]);
    for (let t = mesh.runIndex[r] / 3; t < mesh.runIndex[r + 1] / 3; t++) {
      if (!src) {
        if (!fallback) throw new Error(`run ${r}: original id ${mesh.runOriginalID[r]} is no known input`);
        out[t] = fallback;
        continue;
      }
      const fid = mesh.faceID[t];
      let k: PlateFaceKind | undefined;
      const same = sameTriangle(src, mesh, keyOf, t);
      if (same >= 0) k = src.kinds[same];
      else {
        const c: Vec3 = [0, 0, 0];
        for (let e = 0; e < 3; e++) for (let d = 0; d < 3; d++) c[d] += mesh.vertProperties[3 * mesh.triVerts[3 * t + e] + d] / 3;
        const members = src.groups.get(fid) ?? [];
        let under = members.find((i) => onTriangle(src.mesh, i, c)) ?? -1;
        for (let i = 0; under < 0 && i < src.kinds.length; i++) if (onTriangle(src.mesh, i, c)) under = i;
        if (under >= 0) k = src.kinds[under];
      }
      k ??= src.kinds[fid];
      if (!k) throw new Error(`faceID ${fid} names no triangle of input ${mesh.runOriginalID[r]}`);
      out[t] = k;
    }
  }
  for (let t = 0; t < triCount; t++) if (!out[t]) throw new Error(`triangle ${t} is in no run`);
  return out;
}
