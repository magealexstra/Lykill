/**
 * shellChecks.thickness.ts -- the two-tier thin-wall sampler.
 *
 * Every exterior triangle that is not a socket face
 * (its three vertices sit inside one socket's own closed local box) and not a sliver (smallest
 * altitude under `MIN_ALTITUDE_MM` -- a union seam sliver or a 0.05 mm riser, whose normal is noise)
 * is sampled at the centroids of a lattice of sub-triangles at most `SAMPLE_SPACING_MM` long; a ray
 * from each sample along the inward normal is walked through a 2 mm grid (3D DDA, Moller-Trumbore);
 * the first face it crosses must be an exit (an entry is skipped) and that distance is the thickness.
 * `phi` is the angle between the exit face's outward normal and the ray (0 when the exit face squarely
 * opposes the face the ray left).
 *
 * FAIL tier: `phi` within `FAIL_TIER_DEG` (15 -- a slab's far side, the sliver rule), asserted at
 * `minWallMm` (2 x the 0.4 mm line width), its minimum read to 0.1 mm as every clearance is
 * (`clearanceReadsShort`). A solid with no sample in the FAIL tier fails: nothing of it was read. REPORT tier:
 * within `REPORT_TIER_DEG` (45 -- a ridge; at angle a the band thinner than T is T / tan(a) wide, at least T
 * at 45 degrees): its minimum, never asserted.
 *
 * A sample within `DEFAULT_LINE_WIDTH_MM` (the print's tolerance) of the surface of a cut the builder made on purpose
 * (`options.cuts`) is not read, whatever its kind: the edge of an opening is not a wall. A sample farther off is read.
 *
 * The sampler runs on flat arrays (each triangle's corner, edges and normal held once, a dense grid of cells),
 * with nothing allocated per ray. It takes about 1 s on a welled half's export solid; the app runs it at the
 * export only, and the plate check and the hardware gauge run it too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { clearanceReadsShort } from '../../validation/clearanceReading';
import type { SocketCriticalPoints3D } from '../socketSolid/socketSolid.types';
import { nearCutsOf, type CutMesh } from './shellChecks.nearCuts';
import type { ShellCheckIssue, ThicknessCheckResult, ThicknessTier } from './shellChecks.types';

export const DEFAULT_LINE_WIDTH_MM = 0.4;
const FAIL_TIER_DEG = 15;
const REPORT_TIER_DEG = 45;
const SAMPLE_SPACING_MM = 0.5;
const RAY_MAX_MM = 25;
const MIN_ALTITUDE_MM = 0.1;
const GRID_CELL_MM = 2;
const BOX_TOLERANCE_MM = 1e-3;
/** The most cells the grid may hold (2 mm cells: a box about 1 x 0.5 x 0.25 m); a solid past it is refused. */
const GRID_CELLS_MAX = 1 << 24;

/** One socket's own exclusion box in its local frame: a key whose socket body is not the
 * board's (an encoder socket, which also stands above the plate's top) is excluded by its own box. */
export interface SocketExclusionBox {
  halfExtentXMm: number;
  halfExtentYMm: number;
  zMinMm: number;
  zMaxMm: number;
}

interface ThicknessCheckOptions {
  /** Per-socket boxes, by index into `sockets`; a missing or null entry takes the uniform box
   * (`halfExtentXMm`/`halfExtentYMm`, z from `-depthMm` to 0). */
  socketBoxes?: ReadonlyArray<SocketExclusionBox | null | undefined>;
  /** The cuts the case builder made on purpose (an opening, a bore, a hole), as closed meshes in the solid's frame: a
   * sample within `DEFAULT_LINE_WIDTH_MM` of any cut's surface is not read (`shellChecks.nearCuts.ts`). */
  cuts?: readonly CutMesh[];
}

/** A tier's least sample so far: its thickness, where it is and its exit angle; `found` false with none. */
interface TierMin { found: boolean; mm: number; x: number; y: number; z: number; phiDeg: number }

const emptyMin = (): TierMin => ({ found: false, mm: Infinity, x: 0, y: 0, z: 0, phiDeg: 0 });

/**
 * Runs the two-tier sampler against a finished mesh. `sockets`/`halfExtentXMm`/`halfExtentYMm`/
 * `depthMm` describe the board socket's local exclusion box, and `options.socketBoxes` any key's own;
 * a triangle whose three vertices all fall inside one socket's box is a socket face and
 * is never sampled.
 */
export function checkThickness(
  vertProperties: ArrayLike<number>,
  stride: number,
  triVerts: ArrayLike<number>,
  sockets: SocketCriticalPoints3D[],
  halfExtentXMm: number,
  halfExtentYMm: number,
  depthMm: number,
  options: ThicknessCheckOptions = {}
): ThicknessCheckResult {
  const minWallMm = 2 * DEFAULT_LINE_WIDTH_MM;

  const triCount = triVerts.length / 3;
  const vertCount = vertProperties.length / stride;
  const pos = new Float64Array(vertCount * 3);
  for (let i = 0; i < vertCount; i++) {
    pos[3 * i] = vertProperties[i * stride]; pos[3 * i + 1] = vertProperties[i * stride + 1]; pos[3 * i + 2] = vertProperties[i * stride + 2];
  }
  const inverses = sockets.map((s) => new THREE.Matrix4().copy(s.worldMatrix).invert());
  const uniformBox: SocketExclusionBox = { halfExtentXMm, halfExtentYMm, zMinMm: -depthMm, zMaxMm: 0 };
  const boxes = sockets.map((_, k) => options.socketBoxes?.[k] ?? uniformBox);

  // The sockets whose box holds each vertex, in socket order (most vertices are in none).
  const inNone: readonly number[] = [];
  const vertexInSockets: (readonly number[])[] = new Array<readonly number[]>(vertCount);
  const w = new THREE.Vector3();
  for (let i = 0; i < vertCount; i++) {
    let inside: number[] | null = null;
    for (let k = 0; k < inverses.length; k++) {
      w.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]).applyMatrix4(inverses[k]);
      const box = boxes[k];
      if (Math.abs(w.x) <= box.halfExtentXMm + BOX_TOLERANCE_MM && Math.abs(w.y) <= box.halfExtentYMm + BOX_TOLERANCE_MM
        && w.z <= box.zMaxMm + BOX_TOLERANCE_MM && w.z >= box.zMinMm - BOX_TOLERANCE_MM) (inside ??= []).push(k);
    }
    vertexInSockets[i] = inside ?? inNone;
  }

  // Each triangle once: whether it is a socket face, its frame (its first corner, then its two edges from it, nine
  // numbers side by side), its unit normal, twice its area, and the grid cells its box covers.
  const socketFace = new Uint8Array(triCount);
  const frame = new Float64Array(triCount * 9);
  const normal = new Float64Array(triCount * 3);
  const twiceArea = new Float64Array(triCount);
  const cellLo = new Int32Array(triCount * 3), cellHi = new Int32Array(triCount * 3);
  let gx0 = Infinity, gy0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gy1 = -Infinity, gz1 = -Infinity;
  for (let t = 0; t < triCount; t++) {
    const a = triVerts[3 * t], b = triVerts[3 * t + 1], c = triVerts[3 * t + 2];
    const inA = vertexInSockets[a];
    if (inA.length > 0) {
      const inB = vertexInSockets[b], inC = vertexInSockets[c];
      if (inA.some((k) => inB.includes(k) && inC.includes(k))) socketFace[t] = 1;
    }
    const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2];
    const bx = pos[3 * b], by = pos[3 * b + 1], bz = pos[3 * b + 2];
    const cx = pos[3 * c], cy = pos[3 * c + 1], cz = pos[3 * c + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const f = 9 * t;
    frame[f] = ax; frame[f + 1] = ay; frame[f + 2] = az;
    frame[f + 3] = e1x; frame[f + 4] = e1y; frame[f + 5] = e1z;
    frame[f + 6] = e2x; frame[f + 7] = e2y; frame[f + 8] = e2z;
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz);
    const l = nLen || 1;
    normal[3 * t] = nx / l; normal[3 * t + 1] = ny / l; normal[3 * t + 2] = nz / l;
    twiceArea[t] = nLen;
    const lx = Math.floor(Math.min(ax, bx, cx) / GRID_CELL_MM), ly = Math.floor(Math.min(ay, by, cy) / GRID_CELL_MM), lz = Math.floor(Math.min(az, bz, cz) / GRID_CELL_MM);
    const hx = Math.floor(Math.max(ax, bx, cx) / GRID_CELL_MM), hy = Math.floor(Math.max(ay, by, cy) / GRID_CELL_MM), hz = Math.floor(Math.max(az, bz, cz) / GRID_CELL_MM);
    cellLo[3 * t] = lx; cellLo[3 * t + 1] = ly; cellLo[3 * t + 2] = lz;
    cellHi[3 * t] = hx; cellHi[3 * t + 1] = hy; cellHi[3 * t + 2] = hz;
    if (lx < gx0) gx0 = lx; if (ly < gy0) gy0 = ly; if (lz < gz0) gz0 = lz;
    if (hx > gx1) gx1 = hx; if (hy > gy1) gy1 = hy; if (hz > gz1) gz1 = hz;
  }

  // The grid: every cell's triangles, in triangle order, as one list (`cellStart` indexes it by cell).
  const gnx = triCount > 0 ? gx1 - gx0 + 1 : 0, gny = triCount > 0 ? gy1 - gy0 + 1 : 0, gnz = triCount > 0 ? gz1 - gz0 + 1 : 0;
  const cellCount = gnx * gny * gnz;
  if (cellCount > GRID_CELLS_MAX) {
    throw new Error(`the thin-wall sampler cannot grid this solid: it spans ${gnx * GRID_CELL_MM} x ${gny * GRID_CELL_MM} x ${gnz * GRID_CELL_MM} mm, over ${GRID_CELLS_MAX} cells of ${GRID_CELL_MM} mm`);
  }
  const cellStart = new Int32Array(cellCount + 1);
  for (let t = 0; t < triCount; t++) {
    for (let x = cellLo[3 * t]; x <= cellHi[3 * t]; x++)
      for (let y = cellLo[3 * t + 1]; y <= cellHi[3 * t + 1]; y++)
        for (let z = cellLo[3 * t + 2]; z <= cellHi[3 * t + 2]; z++) cellStart[((x - gx0) * gny + (y - gy0)) * gnz + (z - gz0) + 1]++;
  }
  for (let i = 0; i < cellCount; i++) cellStart[i + 1] += cellStart[i];
  const cellTris = new Int32Array(cellStart[cellCount]);
  const fill = cellStart.slice(0, cellCount);
  for (let t = 0; t < triCount; t++) {
    for (let x = cellLo[3 * t]; x <= cellHi[3 * t]; x++)
      for (let y = cellLo[3 * t + 1]; y <= cellHi[3 * t + 1]; y++)
        for (let z = cellLo[3 * t + 2]; z <= cellHi[3 * t + 2]; z++) cellTris[fill[((x - gx0) * gny + (y - gy0)) * gnz + (z - gz0)]++] = t;
  }

  // The distance along the ray to triangle `t`, or Infinity: Moller-Trumbore.
  const hitTriangle = (t: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number => {
    const f = 9 * t;
    const p0x = frame[f], p0y = frame[f + 1], p0z = frame[f + 2];
    const e1x = frame[f + 3], e1y = frame[f + 4], e1z = frame[f + 5];
    const e2x = frame[f + 6], e2y = frame[f + 7], e2z = frame[f + 8];
    const pvx = dy * e2z - dz * e2y, pvy = dz * e2x - dx * e2z, pvz = dx * e2y - dy * e2x;
    const det = e1x * pvx + e1y * pvy + e1z * pvz;
    if (Math.abs(det) < 1e-12) return Infinity;
    const tvx = ox - p0x, tvy = oy - p0y, tvz = oz - p0z;
    const u = (tvx * pvx + tvy * pvy + tvz * pvz) / det;
    if (u < -1e-9 || u > 1 + 1e-9) return Infinity;
    const qvx = tvy * e1z - tvz * e1y, qvy = tvz * e1x - tvx * e1z, qvz = tvx * e1y - tvy * e1x;
    const v = (dx * qvx + dy * qvy + dz * qvz) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) return Infinity;
    const tt = (e2x * qvx + e2y * qvy + e2z * qvz) / det;
    return tt > 1e-6 ? tt : Infinity;
  };

  // The first face a ray from a sample of triangle `src` crosses (`rayHitMm`, `rayHitTri`; -1 for none): the grid
  // walked cell by cell, each triangle tried once per ray (`stamp`), stopped once the best hit is nearer than the
  // next cell, or past `RAY_MAX_MM`.
  const stamp = new Int32Array(triCount).fill(-1);
  let rayId = 0;
  let rayHitMm = Infinity, rayHitTri = -1;
  const castRay = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, src: number): void => {
    rayId++;
    let cx = Math.floor(ox / GRID_CELL_MM), cy = Math.floor(oy / GRID_CELL_MM), cz = Math.floor(oz / GRID_CELL_MM);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(GRID_CELL_MM / (dx || 1e-30)), tdy = Math.abs(GRID_CELL_MM / (dy || 1e-30)), tdz = Math.abs(GRID_CELL_MM / (dz || 1e-30));
    let tmx = Math.abs(dx) < 1e-30 ? Infinity : ((cx + (dx > 0 ? 1 : 0)) * GRID_CELL_MM - ox) / dx;
    let tmy = Math.abs(dy) < 1e-30 ? Infinity : ((cy + (dy > 0 ? 1 : 0)) * GRID_CELL_MM - oy) / dy;
    let tmz = Math.abs(dz) < 1e-30 ? Infinity : ((cz + (dz > 0 ? 1 : 0)) * GRID_CELL_MM - oz) / dz;
    let best = Infinity, bestTriangle = -1, tCell = 0;
    while (tCell <= RAY_MAX_MM) {
      const ix = cx - gx0, iy = cy - gy0, iz = cz - gz0;
      if (ix >= 0 && ix < gnx && iy >= 0 && iy < gny && iz >= 0 && iz < gnz) {
        const cell = (ix * gny + iy) * gnz + iz;
        for (let k = cellStart[cell], end = cellStart[cell + 1]; k < end; k++) {
          const t = cellTris[k];
          if (t === src || stamp[t] === rayId) continue;
          stamp[t] = rayId;
          const h = hitTriangle(t, ox, oy, oz, dx, dy, dz);
          if (h < best) { best = h; bestTriangle = t; }
        }
      }
      // The nearest cell wall: x, y or z, ties to the later axis.
      const axis = tmx < tmy ? (tmx < tmz ? 0 : 2) : (tmy < tmz ? 1 : 2);
      if (axis === 0) { tCell = tmx; if (best <= tCell) break; cx += sx; tmx += tdx; }
      else if (axis === 1) { tCell = tmy; if (best <= tCell) break; cy += sy; tmy += tdy; }
      else { tCell = tmz; if (best <= tCell) break; cz += sz; tmz += tdz; }
    }
    rayHitMm = best; rayHitTri = bestTriangle;
  };

  const nearCut = nearCutsOf(options.cuts ?? [], DEFAULT_LINE_WIDTH_MM);
  const failMin = emptyMin(), reportMin = emptyMin();
  const take = (min: TierMin, mm: number, x: number, y: number, z: number, phiDeg: number): void => {
    min.found = true; min.mm = mm; min.x = x; min.y = y; min.z = z; min.phiDeg = phiDeg;
  };
  // One sample of triangle `t` at barycentric (u, v), its ray along `-normal`.
  const sample = (t: number, u: number, v: number, rx: number, ry: number, rz: number): void => {
    const f = 9 * t;
    const ox = frame[f] + u * frame[f + 3] + v * frame[f + 6];
    const oy = frame[f + 1] + u * frame[f + 4] + v * frame[f + 7];
    const oz = frame[f + 2] + u * frame[f + 5] + v * frame[f + 8];
    castRay(ox, oy, oz, rx, ry, rz, t);
    const hit = rayHitTri;
    const exitDot = hit >= 0 ? normal[3 * hit] * rx + normal[3 * hit + 1] * ry + normal[3 * hit + 2] * rz : 0;
    if (hit >= 0 && exitDot < 0) return; // the ray entered a face: not a wall's far side
    const thicknessMm = Math.min(rayHitMm, RAY_MAX_MM);
    const phiDeg = hit >= 0 ? (Math.acos(Math.max(-1, Math.min(1, exitDot))) * 180) / Math.PI : 0;
    if (phiDeg > REPORT_TIER_DEG) return; // the ray left through a corner
    // A sample that would be a tier's least, read only if it stands off every cut the builder made on purpose.
    const takesFail = phiDeg <= FAIL_TIER_DEG && thicknessMm < failMin.mm;
    if ((takesFail || thicknessMm < reportMin.mm) && nearCut?.(ox, oy, oz)) return;
    if (phiDeg <= FAIL_TIER_DEG && thicknessMm < failMin.mm) take(failMin, thicknessMm, ox, oy, oz, phiDeg);
    if (thicknessMm < reportMin.mm) take(reportMin, thicknessMm, ox, oy, oz, phiDeg);
  };

  for (let t = 0; t < triCount; t++) {
    if (socketFace[t]) continue;
    const f = 9 * t;
    const e1x = frame[f + 3], e1y = frame[f + 4], e1z = frame[f + 5];
    const e2x = frame[f + 6], e2y = frame[f + 7], e2z = frame[f + 8];
    const area = twiceArea[t] / 2;
    const b = 3 * triVerts[3 * t + 1], c = 3 * triVerts[3 * t + 2];
    const longestEdge = Math.max(Math.hypot(e1x, e1y, e1z), Math.hypot(e2x, e2y, e2z), Math.hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2]));
    if ((2 * area) / longestEdge < MIN_ALTITUDE_MM) continue;
    const n = Math.max(1, Math.ceil(longestEdge / SAMPLE_SPACING_MM));
    const rx = -normal[3 * t], ry = -normal[3 * t + 1], rz = -normal[3 * t + 2];
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      sample(t, (i + 1 / 3) / n, (j + 1 / 3) / n, rx, ry, rz);
      if (i + j <= n - 2) sample(t, (i + 2 / 3) / n, (j + 2 / 3) / n, rx, ry, rz);
    }
  }

  const nearestSocket = (x: number, y: number, z: number): number => {
    let best = 0, bestDist = Infinity;
    sockets.forEach((s, k) => {
      const d = Math.hypot(x - s.worldPosition.x, y - s.worldPosition.y, z - s.worldPosition.z);
      if (d < bestDist) { bestDist = d; best = k; }
    });
    return best;
  };
  const tierOf = (min: TierMin): ThicknessTier => min.found
    ? {
      minMm: min.mm,
      minAtDescription: `${min.mm.toFixed(3)} mm at (${[min.x, min.y, min.z].map((v) => v.toFixed(2)).join(', ')}), nearest ${sockets[nearestSocket(min.x, min.y, min.z)]?.keyId ?? '?'}, exit face ${min.phiDeg.toFixed(1)} deg from opposed`,
      minAt: [min.x, min.y, min.z],
    }
    : { minMm: Infinity, minAtDescription: 'no sample', minAt: null };

  const fail = tierOf(failMin);
  const report = tierOf(reportMin);
  const pass = failMin.found && !clearanceReadsShort(fail.minMm, minWallMm);
  const issues: ShellCheckIssue[] = pass ? [] : [{
    message: failMin.found
      ? `thin wall: FAIL-tier minimum ${fail.minMm.toFixed(3)} mm under ${minWallMm} mm at ${fail.minAtDescription}`
      : 'thin wall: no sample in the FAIL tier: no wall of the solid was read',
  }];

  return { pass, minWallMm, fail, report, issues };
}
