/**
 * sculptedShell.footprint.ts -- a sculpted half's plan footprint, walked in the worker where the case's vertices are
 * made: the outer hull of the drawn case's outside per height band, in the half's own frame. The worker hands it back
 * with every shell (from the plate part's and the walls part's vertices: the bosses stand inside them) and with the
 * export's solid (from the solid's vertices) (`sculptedShell.workerJobs.ts`); the main thread only writes it to the
 * store for the spacing of the halves and the tenting (`sculptedShell.publish.ts` `publishFootprint`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LoopPoint } from '../../shell/shellEdits/shellEdits.types';
import type { SculptedFootprintLoop } from '@/stores/geometryStore';
import type { ShellMeshArrays } from './sculptedShell.geometry';

/** The height of one band of the footprint, mm: the tenting reads a loop's height, so the hull is cut by height. */
const FOOTPRINT_BAND_MM = 5;

const crossOf = (o: LoopPoint, a: LoopPoint, b: LoopPoint): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** The convex hull of plan points (monotone chain), counter-clockwise. The points a quick octagon of the set's eight
 * extremes already holds inside are left out first: a case's mesh has some 10^4 to 10^5 of them. */
function planHull(points: LoopPoint[]): LoopPoint[] {
  const dirs: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const octagon = dirs.map(([dx, dy]) => points.reduce((best, p) => (p.x * dx + p.y * dy > best.x * dx + best.y * dy ? p : best), points[0]));
  const kept = points.filter((p) => octagon.some((o, i) => crossOf(o, octagon[(i + 1) % octagon.length], p) <= 0));
  kept.sort((a, b) => a.x - b.x || a.y - b.y);
  const chain = (ordered: LoopPoint[]): LoopPoint[] => {
    const out: LoopPoint[] = [];
    for (const p of ordered) {
      while (out.length >= 2 && crossOf(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...chain(kept), ...chain([...kept].reverse())];
}

/** One height band of a mesh's vertices: the points its plan hull stands on, and the lowest and the highest vertex in
 * it. */
interface FootprintBand { points: LoopPoint[]; zLow: number; zHigh: number }

/** A mesh's vertices (flat xyz, each vertex once, in the half's own frame) cut into height bands, by band number:
 * each band down to its plan hull's points (every point of a band too small for a hull). */
function footprintBands(vertices: Float32Array): Map<number, FootprintBand> {
  const bands = new Map<number, FootprintBand>();
  for (let i = 0; i < vertices.length; i += 3) {
    const z = vertices[i + 2];
    const key = Math.floor(z / FOOTPRINT_BAND_MM);
    const band = bands.get(key) ?? { points: [], zLow: z, zHigh: z };
    band.points.push({ x: vertices[i], y: vertices[i + 1] });
    band.zLow = Math.min(band.zLow, z);
    band.zHigh = Math.max(band.zHigh, z);
    bands.set(key, band);
  }
  for (const band of bands.values()) {
    const hull = planHull(band.points);
    if (hull.length > 0) band.points = hull;
  }
  return bands;
}

/** Each mesh's bands, by its vertex array, walked once a mesh: a part a build hands back unchanged (the very object of
 * the build before) is not walked again. */
const bandsOfVertices = new WeakMap<Float32Array, Map<number, FootprintBand>>();

/** The plan footprint of a drawn case, from the meshes of its outside (each one's vertices): the vertices cut into
 * height bands, each band's outer hull over all the meshes (the hull of each one's own hull points), standing at the
 * band's lowest and its highest vertex (so the viewport's tenting, which reads a loop's height, never reads the case's
 * inner edge short). The bands in order of height. */
function shellFootprint(meshes: readonly Float32Array[]): SculptedFootprintLoop[] {
  const bands = new Map<number, FootprintBand>();
  for (const vertices of meshes) {
    let own = bandsOfVertices.get(vertices);
    if (!own) {
      own = footprintBands(vertices);
      bandsOfVertices.set(vertices, own);
    }
    for (const [key, band] of own) {
      const sofar = bands.get(key);
      bands.set(key, sofar
        ? { points: [...sofar.points, ...band.points], zLow: Math.min(sofar.zLow, band.zLow), zHigh: Math.max(sofar.zHigh, band.zHigh) }
        : band);
    }
  }
  const loops: SculptedFootprintLoop[] = [];
  for (const key of [...bands.keys()].sort((a, b) => a - b)) {
    const band = bands.get(key)!;
    const hull = planHull(band.points);
    if (hull.length < 3) continue;
    loops.push({ z: band.zLow, points: hull });
    if (band.zHigh > band.zLow) loops.push({ z: band.zHigh, points: hull });
  }
  return loops;
}

/** A shell's footprint: its plate part's and its walls part's vertices (the bosses and the baseplate stand inside
 * them). */
export function partsFootprint(parts: { plate: ShellMeshArrays; walls: ShellMeshArrays | null }): SculptedFootprintLoop[] {
  return shellFootprint(parts.walls ? [parts.plate.vertProperties, parts.walls.vertProperties] : [parts.plate.vertProperties]);
}

/** The export's solid's footprint: its own vertices. */
export function solidFootprint(mesh: ShellMeshArrays): SculptedFootprintLoop[] {
  return shellFootprint([mesh.vertProperties]);
}

/** Two footprints the same, loop for loop and point for point. */
export function sameFootprint(a: readonly SculptedFootprintLoop[] | null, b: readonly SculptedFootprintLoop[] | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((loop, i) => {
    const other = b[i];
    return loop.z === other.z && loop.points.length === other.points.length
      && loop.points.every((p, k) => p.x === other.points[k].x && p.y === other.points[k].y);
  });
}
