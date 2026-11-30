/**
 * hardwareGauge.measure.ts -- reads each cell's clearances back off the built solid, so what the
 * gauge claims to test is what it holds: a gauge whose measured clearances miss the rule is refused
 * like one that fails a check, each miss named. Each figure is read to 0.1 mm against its number
 * (`validation/clearanceReading.ts`), so no miss is named for a difference the print cannot show.
 *
 * Read in the design frame (face on z = 0): each cell's wall, face to back, against its thickness; the
 * distance from a hole's corner to the plate's outer face (the tolerance face, a wall's flat side), read
 * along the hole's own line, to the circumscribed hole's corners, as the layout places them, in the strip
 * below the mouth chamfer (the walls are full thickness only round the holes, the strip is 1 mm), against
 * the 2 mm side (an insert) or the ring (a magnet); a thin vertical probe down an insert hole's middle gives
 * the solid under its closed end, against `CAVITY_END_CLEARANCE_MM`; a slice through the letters gives the
 * least distance from any letter to any other opening, against `LABEL_CAVITY_CLEARANCE_MM`.
 *
 * The mouth chamfer (`hardwareGauge.cavity.ts`, gauge-only) widens a cavity's mouth over its top
 * `CAVITY_MOUTH_CHAMFER_MM`, so the side is read below it, on the plain bore. The letter-to-cavity rule
 * is read near the top face, against the chamfer's outer edge, since that is the narrowest solid a
 * letter and a cavity's mouth share. The baseplate magnet pocket goes through: only its side is read.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { CAVITY_END_CLEARANCE_MM, CAVITY_SIDE_CLEARANCE_MM } from '../shell/shellCavity';
import { distanceToLoop, signedArea, toPolygons } from '../shell/outline2d';
import { LABEL_CAVITY_CLEARANCE_MM } from './hardwareGauge.label';
import type { GaugeCell } from './hardwareGauge.types';
import { clearanceReadsOff, clearanceReadsShort } from '../validation/clearanceReading';

const PROBE_HALF_MM = 0.02;
/** Openings within this of a label's box are measured against it, mm. */
const NEAR_LABEL_MM = 12;
/** How far below the top face the letters' slice is read, mm: close enough to the chamfer's
 * outer edge (z = 0) to read it, clear of the coincident top-face boolean seam. */
const NEAR_TOP_MM = 0.01;

type Poly = Vec2[];

function polyToPoly(a: Poly, b: Poly): number {
  let best = Infinity;
  for (const p of a) best = Math.min(best, distanceToLoop(b, p));
  for (const p of b) best = Math.min(best, distanceToLoop(a, p));
  return best;
}

function box(poly: Poly): { x0: number; y0: number; x1: number; y1: number } {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** The plate's outer face at height `y` on `face`: the least (left) or greatest (right) x where an outline crosses it. */
function outlineFaceX(polys: Poly[], y: number, face: 'left' | 'right'): number {
  let best = face === 'left' ? Infinity : -Infinity;
  for (const poly of polys) {
    if (signedArea(poly) <= 0) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
      const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
      best = face === 'left' ? Math.min(best, x) : Math.max(best, x);
    }
  }
  return best;
}

/** From the `hole`'s corner to the tolerance face on `face`: read along the hole's own line, to the plate's outer face
 * there (the wall round the hole is the face, flat where it is clipped; the strip stands on the same line). */
function faceGapMm(hole: Poly, polys: Poly[], y: number, face: 'left' | 'right'): number {
  const xs = hole.map((p) => p[0]);
  return face === 'left'
    ? Math.min(...xs) - outlineFaceX(polys, y, 'left')
    : outlineFaceX(polys, y, 'right') - Math.max(...xs);
}

function slice(solid: Manifold, z: number): Poly[] {
  const cs = solid.slice(z);
  const polys = toPolygons(cs);
  cs.delete();
  return polys;
}

/** The hole (clockwise contour) around (x, y) within `reach`, or null. */
function holeAround(polys: Poly[], x: number, y: number, reach: number): Poly | null {
  return polys.find((poly) => signedArea(poly) < 0 && poly.every((p) => Math.hypot(p[0] - x, p[1] - y) <= reach)) ?? null;
}

/** Solid intervals [bottom, top] along a vertical line at (x, y), bottom first. */
function probeColumn(mf: ManifoldToplevel, solid: Manifold, x: number, y: number, depth: number): Array<[number, number]> {
  const bare = mf.Manifold.cube([2 * PROBE_HALF_MM, 2 * PROBE_HALF_MM, depth + 2]);
  const column = bare.translate([x - PROBE_HALF_MM, y - PROBE_HALF_MM, -depth - 1]);
  bare.delete();
  const hit = mf.Manifold.intersection(solid, column);
  const parts = hit.decompose();
  const intervals = parts.map((p) => {
    const b = p.boundingBox();
    p.delete();
    return [b.min[2], b.max[2]] as [number, number];
  });
  hit.delete();
  column.delete();
  return intervals.sort((a, b) => a[0] - b[0]);
}

/** A cavity cell's side to the tolerance face, read in the strip below the mouth chamfer, on the plain bore: the
 * ring for a magnet's through pocket, the 2 mm for an insert; and an insert hole's floor, read down its middle. */
function measureCavityCell(mf: ManifoldToplevel, solid: Manifold, cell: GaugeCell, failures: string[]) {
  if (cell.feature.kind !== 'cavity') return;
  const { profile, x, y, magnet, face } = cell.feature;
  const mid = slice(solid, -cell.stripMm / 2);
  const hole = holeAround(mid, x, y, profile.outerRadiusMm + 0.5);
  const sideToFaceMm = hole ? faceGapMm(hole, mid, y, face) : NaN;
  const sideMm = magnet ? magnet.ringMm : CAVITY_SIDE_CLEARANCE_MM;
  if (clearanceReadsOff(sideToFaceMm, sideMm)) {
    failures.push(`${cell.item.code}: cavity ${sideToFaceMm.toFixed(3)} mm from the outer face, not ${sideMm}`);
  }
  if (magnet) return;
  const probe = probeColumn(mf, solid, x, y, cell.thicknessMm);
  const floorMm = probe.length ? probe[probe.length - 1][1] - probe[0][0] : NaN;
  if (clearanceReadsOff(floorMm, CAVITY_END_CLEARANCE_MM)) {
    failures.push(`${cell.item.code}: ${floorMm.toFixed(3)} mm under the cavity, not ${CAVITY_END_CLEARANCE_MM}`);
  }
}

/** Least distance from each cell's letters to any other opening in the face, read near the top face
 * (`NEAR_TOP_MM`) so a cavity's opening reads at its mouth chamfer's outer edge
 * (`hardwareGauge.cavity.ts`), the narrowest solid a letter and a cavity actually share; the letters
 * themselves are a uniform extrusion through the full deboss depth, so the same slice reads them unchanged. */
function measureLetters(solid: Manifold, cells: GaugeCell[], failures: string[]) {
  const holes = slice(solid, -NEAR_TOP_MM).filter((p) => signedArea(p) < 0).map((poly) => ({ poly, box: box(poly) }));
  const labelBox = (c: GaugeCell) => ({
    x0: c.labelX - 0.05, x1: c.labelX + c.label.widthMm + 0.05,
    y0: c.labelY + c.label.minY - 0.05, y1: c.labelY + c.label.maxY + 0.05,
  });
  const boxes = cells.map(labelBox);
  const inside = (b: ReturnType<typeof box>, l: ReturnType<typeof labelBox>) => b.x0 >= l.x0 && b.x1 <= l.x1 && b.y0 >= l.y0 && b.y1 <= l.y1;
  const letters = holes.map((h) => boxes.findIndex((l) => inside(h.box, l)));
  cells.forEach((cell, i) => {
    const l = boxes[i];
    const mine = holes.filter((_, k) => letters[k] === i);
    const others = holes.filter((h, k) => letters[k] < 0
      && h.box.x1 >= l.x0 - NEAR_LABEL_MM && h.box.x0 <= l.x1 + NEAR_LABEL_MM
      && h.box.y1 >= l.y0 - NEAR_LABEL_MM && h.box.y0 <= l.y1 + NEAR_LABEL_MM);
    let best = Infinity;
    for (const a of mine) for (const b of others) best = Math.min(best, polyToPoly(a.poly, b.poly));
    if (mine.length === 0) failures.push(`${cell.item.code}: no letters found in the face`);
    if (clearanceReadsShort(best, LABEL_CAVITY_CLEARANCE_MM)) {
      failures.push(`${cell.item.code}: a letter ${best.toFixed(3)} mm from an opening, under ${LABEL_CAVITY_CLEARANCE_MM}`);
    }
  });
}

/** Every cell's clearances read off `solid` (design frame): the ones that miss the rule, each named. */
export function measureGauge(mf: ManifoldToplevel, solid: Manifold, cells: GaugeCell[]): string[] {
  const failures: string[] = [];
  for (const cell of cells) {
    // The wall round the hole, a millimetre in from its edge on the label's side (where no neighbour's wall is shared):
    // solid face to back.
    const w = cell.wall;
    const towardLabel = cell.feature.kind === 'cavity' && cell.feature.face === 'right' ? -1 : 1;
    const corner = probeColumn(mf, solid, w.x + towardLabel * (w.halfX - 1), w.y, cell.thicknessMm);
    const thicknessMm = corner.length ? corner[corner.length - 1][1] - corner[0][0] : NaN;
    if (clearanceReadsOff(thicknessMm, cell.thicknessMm)) {
      failures.push(`${cell.item.code}: ${thicknessMm.toFixed(3)} mm thick, not ${cell.thicknessMm.toFixed(3)}`);
    }
    measureCavityCell(mf, solid, cell, failures);
  }
  measureLetters(solid, cells, failures);
  return failures;
}
