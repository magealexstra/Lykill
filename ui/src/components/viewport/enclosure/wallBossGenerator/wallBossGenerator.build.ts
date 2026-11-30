/**
 * wallBossGenerator.build.ts -- one flat wall boss as a mesh (its drafted column, its 45-degree end, its
 * cavity wound in step by step), a batch of them, and the batch unioned into one solid. The cavity is the
 * caller's `shell/shellCavity` profile: the heat-set insert's hole, or with magnets at the baseplate joint the
 * case's magnet pocket (`shellCavity.magnet.ts`), the boss sized to it by its spec.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { ScrewHardwareSpec } from '@/data/hardwareCatalog';
import {
  CAVITY_END_CLEARANCE_MM,
  cavityClearanceEnvelope,
  holeRadiusMm,
  insertHoleProfile,
  type CavityProfile,
} from '../../shell/shellCavity';
import type { ManifoldToplevel } from 'manifold-3d';
import { manifoldMeshToBufferGeometry } from '../../manifold/manifoldToThree';
import type { CaseFastenerLocation, WallBossAnchor, WallBossBatchResult, WallBossContact } from './wallBossGenerator.types';
import { bufferGeometryToManifold, vertexCountOf } from '../../manifold/manifoldBufferGeometry';

/** No line of a faceplate boss's column ends shallower than this under its opening face (mm). */
const MIN_LINE_DEPTH_MM = 0.2;

/** The draft's widening of a line and its end on the cone settle together in this many steps. */
const LINE_END_ITERATIONS = 4;

/**
 * Column height (opening face to the column's top) from the cavity alone: the cavity's depth and the
 * end clearance beyond it (`cavityClearanceEnvelope`). A baseplate boss is exactly this tall.
 */
export function computeWallBossColumnHeight(spec: ScrewHardwareSpec, cavity: CavityProfile = insertHoleProfile(spec)): number {
  return cavityClearanceEnvelope(cavity).floorDepthMm;
}

/**
 * How deep a faceplate boss hanging from `topZ` is built when it would otherwise reach `clipZ` (the floor
 * plane, the baseplate's top plus the boss's box, `BOSS_BOX_MM.side`): clipped flat
 * there where the cut stays `CAVITY_END_CLEARANCE_MM` or more under the cavity's closed end, else built
 * whole (and `warn` says so). The height floor (`wallHeightMinFor`) keeps the cut there on every board.
 */
export function faceplateBossClipDepthMm(
  topZ: number,
  clipZ: number,
  warn: (message: string) => void,
  cavity: CavityProfile,
): number {
  const depth = topZ - clipZ;
  const under = depth - cavity.depthMm;
  if (under >= CAVITY_END_CLEARANCE_MM - 1e-9) return depth;
  warn(
    `clipping the faceplate bosses at z ${clipZ.toFixed(2)} would leave ${under.toFixed(2)} mm under their cavities ` +
    `(need ${CAVITY_END_CLEARANCE_MM}); built whole, reaching into the baseplate`
  );
  return Infinity;
}

/**
 * Builds a single watertight wall boss at (x, y). Local geometry is authored with the cavity's opening
 * face at local z = 0, the boss extending toward +localZ; for `attachesTo: 'faceplate'` the whole shape
 * is mirrored about `anchorZ` (worldZ = anchorZ - localZ) and every triangle's winding is reversed to
 * keep normals outward after the mirror. For `'baseplate'` it is placed unmirrored.
 *
 * The column is drafted by `draftAngleDeg` (it widens away from the opening face, as the wall does). Every
 * boss ends in a cone at 45 degrees, each line of the column cut where it meets it:
 * - a baseplate boss with no contact: the cone's point on the axis, so every line of the column ends at
 *   `computeWallBossColumnHeight` and the cone caps it;
 * - a faceplate boss, and a baseplate boss given a contact: the cone rising from `contact` (local depth
 *   `contact.depthMm`). Where `contact` stands outside
 *   the column, the boss's outline is the column's and the two tangents from it to `contact`, so it
 *   reaches the wall. The underside is fanned from the contact: every triangle holds the cone's apex, so
 *   none is flatter than the cone. `maxDepthMm` clips it flat at that local depth, never closer than
 *   `CAVITY_END_CLEARANCE_MM` beyond the cavity (`faceplateBossClipDepthMm` picks the depth).
 * `segments` facets the column and the cavity alike (the cavity's own count by default).
 */
function buildWallBossGeometry(
  x: number,
  y: number,
  attachesTo: WallBossAnchor,
  anchorZ: number,
  spec: ScrewHardwareSpec,
  draftAngleDeg: number,
  maxDepthMm: number,
  cavity: CavityProfile,
  contact: WallBossContact | null,
  segments: number = cavity.segments
): THREE.BufferGeometry {
  const rBoss = spec.bossOuterDiameter / 2;
  const hCol = computeWallBossColumnHeight(spec, cavity);
  const tanDraft = Math.tan((draftAngleDeg * Math.PI) / 180);
  const flip = attachesTo === 'faceplate';
  const clipDepth = Math.max(maxDepthMm, cavity.depthMm + CAVITY_END_CLEARANCE_MM);
  // With no contact given, the cone's apex is on the axis: a faceplate boss's deep enough for the cavity, a
  // baseplate boss's over its whole column (the column's top radius over its height).
  const apex = contact ?? {
    x, y, depthMm: flip ? cavity.depthMm + CAVITY_END_CLEARANCE_MM + cavity.outerRadiusMm : hCol + rBoss + hCol * tanDraft,
  };
  const apexOff = Math.hypot(apex.x - x, apex.y - y);
  const apexAngle = Math.atan2(apex.y - y, apex.x - x);
  const apexOutside = apexOff > rBoss + 1e-6;

  // The outline, as angles round the axis (star-shaped from it): the column's even `segments`, and where
  // the contact stands outside the column, the arc between the two tangent points from the contact, the
  // contact itself between them.
  type RimPoint = { theta: number; apex: boolean };
  const wrap = (a: number): number => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let rim: RimPoint[] = Array.from({ length: segments }, (_, s) => ({ theta: (s / segments) * Math.PI * 2, apex: false }));
  if (apexOutside) {
    const half = Math.acos(rBoss / apexOff);
    const inWedge = (theta: number): boolean => Math.abs(Math.atan2(Math.sin(theta - apexAngle), Math.cos(theta - apexAngle))) < half - 1e-9;
    rim = rim.filter((p) => !inWedge(p.theta));
    rim.push({ theta: wrap(apexAngle - half), apex: false }, { theta: wrap(apexAngle + half), apex: false }, { theta: wrap(apexAngle), apex: true });
    rim.sort((a, b) => a.theta - b.theta);
  }
  const count = rim.length;

  // Where each line of the column ends, local depth, and its plan point there (the draft widens it).
  const lineEnd = (p: RimPoint): { px: number; py: number; depth: number } => {
    if (p.apex) return { px: apex.x, py: apex.y, depth: Math.min(clipDepth, apex.depthMm) };
    const cos = Math.cos(p.theta);
    const sin = Math.sin(p.theta);
    const radiusAt = (d: number): number => rBoss + d * tanDraft;
    let depth = apex.depthMm;
    for (let i = 0; i < LINE_END_ITERATIONS; i++) {
      const r = radiusAt(depth);
      depth = Math.max(MIN_LINE_DEPTH_MM, Math.min(clipDepth, apex.depthMm - Math.hypot(x + r * cos - apex.x, y + r * sin - apex.y)));
    }
    const r = radiusAt(depth);
    return { px: x + r * cos, py: y + r * sin, depth };
  };

  const worldZ = (localZ: number): number => (flip ? anchorZ - localZ : anchorZ + localZ);
  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;
  const addVertex = (px: number, py: number, localZ: number): number => {
    positions.push(px, py, worldZ(localZ));
    return vertOffset++;
  };
  // Reversing winding on flip compensates for the orientation inversion the z-mirror introduces.
  const addTri = (a: number, b: number, c: number) => {
    if (flip) indices.push(a, c, b);
    else indices.push(a, b, c);
  };
  const addQuad = (a: number, b: number, c: number, d: number) => {
    addTri(a, b, c);
    addTri(a, c, d);
  };
  const ring = (radius: number, localZ: number): number[] => {
    const out: number[] = [];
    for (let s = 0; s < segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      out.push(addVertex(x + radius * Math.cos(theta), y + radius * Math.sin(theta), localZ));
    }
    return out;
  };

  const foot = rim.map((p) => (p.apex
    ? addVertex(apex.x, apex.y, 0)
    : addVertex(x + rBoss * Math.cos(p.theta), y + rBoss * Math.sin(p.theta), 0)));
  const ends = rim.map(lineEnd);
  const end = ends.map((e) => addVertex(e.px, e.py, e.depth));
  // Where the clip cuts the cone (its apex deeper than the clip): the circle of radius `flatRadius` round
  // the apex in plan. Each outline edge that crosses it gets a vertex there, so the flat and the cone
  // meet on an edge of both.
  const flatRadius = apex.depthMm - clipDepth;
  const clipped = ends.map((e) => flatRadius > 1e-9 && e.depth >= clipDepth - 1e-9);
  const crossing: number[] = ends.map((a, i) => {
    const b = ends[(i + 1) % count];
    if (clipped[i] === clipped[(i + 1) % count]) return -1;
    const dx = b.px - a.px;
    const dy = b.py - a.py;
    const fx = a.px - apex.x;
    const fy = a.py - apex.y;
    const qa = dx * dx + dy * dy;
    const qb = 2 * (fx * dx + fy * dy);
    const qc = fx * fx + fy * fy - flatRadius * flatRadius;
    const root = Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc));
    const t = [(-qb - root) / (2 * qa), (-qb + root) / (2 * qa)].find((u) => u >= -1e-9 && u <= 1 + 1e-9) ?? 0.5;
    return addVertex(a.px + dx * t, a.py + dy * t, clipDepth);
  });
  // The end: the cone, fanned from its apex (the contact: a vertex of the outline when it stands outside the
  // column, else one inside it). Clipped, the flat round the apex is fanned from it, and the cone between the
  // flat's edge and the outline is laid in strips along its lines through the apex.
  const apexIndex = rim.findIndex((p) => p.apex);
  const hub = apexIndex >= 0 ? end[apexIndex] : addVertex(apex.x, apex.y, Math.min(clipDepth, apex.depthMm));
  // The underside's outline, crossings included: each point, and its place on the flat's edge (itself
  // where it is on the flat, else its projection onto the circle from the apex).
  const edge: Array<{ rim: number; flat: number }> = [];
  ends.forEach((e, i) => {
    if (flatRadius <= 1e-9 || clipped[i]) {
      edge.push({ rim: end[i], flat: end[i] });
    } else {
      const d = Math.hypot(e.px - apex.x, e.py - apex.y) || 1;
      const onCircle = addVertex(apex.x + ((e.px - apex.x) / d) * flatRadius, apex.y + ((e.py - apex.y) / d) * flatRadius, clipDepth);
      edge.push({ rim: end[i], flat: onCircle });
    }
    if (crossing[i] >= 0) edge.push({ rim: crossing[i], flat: crossing[i] });
  });
  const m = edge.length;
  for (let k = 0; k < m; k++) {
    const a = edge[k];
    const b = edge[(k + 1) % m];
    if (flatRadius <= 1e-9) {
      if (a.rim !== hub && b.rim !== hub) addTri(a.rim, b.rim, hub);
      continue;
    }
    if (a.flat !== hub && b.flat !== hub) addTri(a.flat, b.flat, hub);
    if (b.rim !== b.flat) addTri(a.rim, b.rim, b.flat);
    if (a.rim !== a.flat) addTri(a.rim, b.flat, a.flat);
  }

  // The cavity, mouth first: one ring pair per run of steps of one radius (the insert hole's pocket and
  // melt chamber are one bore), from the opening face into the boss.
  const cavityRings: Array<{ lo: number[]; hi: number[] }> = [];
  const runs: Array<{ radiusMm: number; depthMm: number }> = [];
  for (const step of cavity.steps) {
    const last = runs.at(-1);
    if (last && Math.abs(last.radiusMm - step.radiusMm) < 1e-9) last.depthMm += step.depthMm;
    else runs.push({ radiusMm: step.radiusMm, depthMm: step.depthMm });
  }
  let zStep = 0;
  for (const run of runs) {
    // A hole: circumscribed (`holeRadiusMm`), so its flats stand at the step's radius.
    const holeR = holeRadiusMm(run.radiusMm);
    cavityRings.push({ lo: ring(holeR, zStep), hi: ring(holeR, zStep + run.depthMm) });
    zStep += run.depthMm;
  }
  const cavityCeilingCenter = addVertex(x, y, zStep);

  // The opening face: the boss's outline and the cavity's mouth, zipped by angle.
  const mouth = cavityRings[0].lo;
  for (let i = 0, j = 0; i < count || j < segments;) {
    const nextFoot = i < count ? (i + 1 < count ? rim[i + 1].theta : 2 * Math.PI + rim[0].theta) : Infinity;
    const nextMouth = j < segments ? ((j + 1) / segments) * Math.PI * 2 : Infinity;
    if (nextMouth <= nextFoot) {
      addTri(foot[i % count], mouth[j % segments], mouth[(j + 1) % segments]);
      j++;
    } else {
      addTri(foot[i % count], mouth[j % segments], foot[(i + 1) % count]);
      i++;
    }
  }
  // The column's side, each line from the opening face to its own end (and through a crossing between).
  for (let i = 0; i < count; i++) {
    const n = (i + 1) % count;
    if (crossing[i] < 0) {
      addQuad(foot[i], foot[n], end[n], end[i]);
    } else {
      addTri(foot[i], foot[n], end[n]);
      addTri(foot[i], end[n], crossing[i]);
      addTri(foot[i], crossing[i], end[i]);
    }
  }
  // The cavity: each step's wall, the shelf between steps (facing the narrower side), the ceiling.
  for (let s = 0; s < segments; s++) {
    const n = (s + 1) % segments;
    cavityRings.forEach(({ lo, hi }, k) => {
      addQuad(lo[s], hi[s], hi[n], lo[n]);
      const next = cavityRings.at(k + 1);
      if (next) addQuad(hi[n], hi[s], next.lo[s], next.lo[n]);
    });
    const last = cavityRings[cavityRings.length - 1].hi;
    addTri(last[n], last[s], cavityCeilingCenter);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function mergeNonIndexedGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  let normalsComplete = true;

  for (const geo of geometries) {
    if (vertexCountOf(geo) === 0) continue;
    const posAttr = geo.getAttribute('position');
    for (let i = 0; i < posAttr.count; i++) {
      positions.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    }
    const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
    if (normAttr) {
      for (let i = 0; i < normAttr.count; i++) {
        normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      }
    } else {
      normalsComplete = false;
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normalsComplete && normals.length === positions.length) {
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  } else {
    merged.computeVertexNormals();
  }
  return merged;
}

/**
 * Builds one wall boss per fastener position and merges them into a single geometry. Returns
 * `shiftedFasteners` -- the exact centres the bosses were built at -- so callers that drill matching
 * holes in the opposite plate use the same positions. The centres are placed upstream (the screw rule,
 * `insetFastenersToWallPerimeter`, and the fit to the edited wall in `flatEdits.fastenerFollow.ts`).
 * `contacts[i]` is where faceplate boss `i`'s 45-degree end rests on the wall (`faceplateBossContact`); a
 * baseplate boss is given none and ends in its cap on the axis, clipped at `maxDepthMm` (the ceiling).
 */
export function buildWallBossesGeometry(
  fasteners: CaseFastenerLocation[],
  attachesTo: WallBossAnchor,
  anchorZ: number,
  spec: ScrewHardwareSpec,
  draftAngleDeg: number,
  maxDepthMm: number = Infinity,
  cavity: CavityProfile = insertHoleProfile(spec),
  contacts: ReadonlyArray<WallBossContact | null> = []
): WallBossBatchResult {
  if (fasteners.length === 0) {
    return { geometry: new THREE.BufferGeometry(), shiftedFasteners: [], parts: [] };
  }

  const shiftedFasteners: CaseFastenerLocation[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  fasteners.forEach((f, i) => {
    shiftedFasteners.push({ ...f });
    geometries.push(buildWallBossGeometry(f.x, f.y, attachesTo, anchorZ, spec, draftAngleDeg, maxDepthMm, cavity, contacts[i] ?? null));
  });

  return { geometry: mergeNonIndexedGeometries(geometries), shiftedFasteners, parts: geometries };
}

/**
 * A half's bosses, both kinds, as one solid: a faceplate boss reaching out to a
 * pushed wall can meet its baseplate twin, and two overlapping shells in one mesh are not a solid the
 * case's union can take. Each boss is made a manifold and all are unioned; this deletes every handle it makes.
 */
export function unionWallBosses(mf: ManifoldToplevel, parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const solids = parts.filter((g) => vertexCountOf(g) > 0).map((g) => bufferGeometryToManifold(g, mf));
  if (solids.length === 0) return new THREE.BufferGeometry();
  const united = mf.Manifold.union(solids);
  try {
    return manifoldMeshToBufferGeometry(united.getMesh());
  } finally {
    united.delete();
    solids.forEach((m) => m.delete());
  }
}
