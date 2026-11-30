/**
 * hardwareGauge.build.ts -- the hardware calibration gauge as one solid.
 *
 * One block per Create, holding only the selected items (`hardwareGauge.layout.ts`): each cell's
 * block (a 1 mm strip, and the full-thickness wall round its hole) is unioned (a socket cell's patch with its footprint cut and its body seated in it), then
 * every cavity (`shell/shellCavity`, the same profiles the bosses are meant to cut, each with its
 * mouth chamfer from `hardwareGauge.cavity.ts`, gauge-only) and every label (straight through the strip) is subtracted in
 * one cut.
 * A magnet cell cuts the baseplate pocket's own solid instead: the through hole with its 45-degree lip at the
 * back, so each adds one to the expected genus.
 * The solid is checked (`hardwareGauge.checks.ts`) and measured (`hardwareGauge.measure.ts`) in the
 * design frame, then turned face down for printing: a half turn about x, so the face lies on the bed
 * at z = 0 and the letters are the first layers.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { manifoldMeshToBufferGeometry } from '../manifold/manifoldToThree';
import { disposeAll } from '../shell/outline2d';
import { CAVITY_MOUTH_OVERSHOOT_MM, baseplateMagnetPocketSolid, type CavityProfile } from '../shell/shellCavity';
import { buildCavityMouthChamfer, buildGaugeCavityCutter } from './hardwareGauge.cavity';
import { runGaugeChecks } from './hardwareGauge.checks';
import type { GaugeFont } from './hardwareGauge.font';
import { fitGaugeLabels } from './hardwareGauge.label';
import { layOutGauge } from './hardwareGauge.layout';
import { measureGauge } from './hardwareGauge.measure';
import { buildSocketPatch, readSocketGenus } from './hardwareGauge.socketCell';
import type { GaugeBuild, GaugeCell, GaugeItem, GaugeMagnetFeature, GaugeSocketBody, GaugeTolerances, GaugeWall } from './hardwareGauge.types';

interface GaugeBuildInput {
  mf: ManifoldToplevel;
  font: GaugeFont;
  /** The selection, in catalog order. */
  items: GaugeItem[];
  /** Each selected socket item's loaded body, by item id. The caller owns and deletes the bodies. */
  sockets: Map<string, GaugeSocketBody>;
  /** Every item the picker offers, for the file name's "all-screws" and the like. */
  allItems: GaugeItem[];
  /** The Export tab's tolerances, so an insert cell and a magnet cell cut what the case does. */
  tolerances: GaugeTolerances;
}

const GROUP_NAME: Record<GaugeItem['kind'], string> = { screw: 'screws', magnet: 'magnets', socket: 'sockets' };

/** The STL's name, for what it holds: a whole group as `all-<group>`, else each item's code. */
function gaugeFileName(items: GaugeItem[], allItems: GaugeItem[]): string {
  const chosen = new Set(items.map((i) => i.id));
  const parts: string[] = [];
  for (const kind of ['screw', 'magnet', 'socket'] as const) {
    const all = allItems.filter((i) => i.kind === kind);
    const picked = all.filter((i) => chosen.has(i.id));
    if (picked.length === 0) continue;
    if (picked.length === all.length && all.length > 1) parts.push(`all-${GROUP_NAME[kind]}`);
    else parts.push(...picked.map((i) => i.code));
  }
  return `lykill_gauge_${parts.join('_')}.stl`;
}

/** Segments of a ring round a round hole: fine enough that the chord falls well inside the measure's tolerance. */
const WALL_RING_SEGMENTS = 128;

/** The wall round a cell's hole, `t` deep below the face: a ring (clipped flat at the tolerance face where the ring is
 * narrower than the wall), or the rectangle round a socket's footprint. */
function wallSolid(mf: ManifoldToplevel, wall: GaugeWall, t: number): Manifold {
  if (wall.shape === 'rect') {
    const bare = mf.Manifold.cube([2 * wall.halfX, 2 * wall.halfY, t]);
    const box = bare.translate([wall.x - wall.halfX, wall.y - wall.halfY, -t]);
    bare.delete();
    return box;
  }
  const bare = mf.Manifold.cylinder(t, wall.halfX, wall.halfX, WALL_RING_SEGMENTS);
  const ring = bare.translate([wall.x, wall.y, -t]);
  bare.delete();
  if (wall.clipX0 === null && wall.clipX1 === null) return ring;
  const x0 = wall.clipX0 ?? wall.x - wall.halfX - 1;
  const x1 = wall.clipX1 ?? wall.x + wall.halfX + 1;
  const bareKeep = mf.Manifold.cube([x1 - x0, 2 * wall.halfY + 2, t + 2]);
  const keep = bareKeep.translate([x0, wall.y - wall.halfY - 1, -t - 1]);
  const clipped = ring.intersect(keep);
  bareKeep.delete(); keep.delete(); ring.delete();
  return clipped;
}

/** Each cell's block (first): the thin strip over its rectangle joined to the full-thickness wall round the hole; and,
 * for a socket cell, its body seated in it (second). */
function cellSolids(mf: ManifoldToplevel, cell: GaugeCell): Manifold[] {
  const t = cell.thicknessMm;
  if (cell.feature.kind === 'socket') {
    const w = cell.wall;
    const rect = { x0: w.x - w.halfX, y0: w.y - w.halfY, x1: w.x + w.halfX, y1: w.y + w.halfY };
    return buildSocketPatch(mf, cell.feature.socket, rect, t, cell.feature.x, cell.feature.y, { rect: cell, thicknessMm: cell.stripMm });
  }
  const bareStrip = mf.Manifold.cube([cell.x1 - cell.x0, cell.y1 - cell.y0, cell.stripMm]);
  const strip = bareStrip.translate([cell.x0, cell.y0, -cell.stripMm]);
  const wall = wallSolid(mf, cell.wall, t);
  const block = mf.Manifold.union([strip, wall]);
  bareStrip.delete(); strip.delete(); wall.delete();
  return [block];
}

/** A magnet cell's pocket in the cell's own frame (mouth on z = 0, running down through the cell `thicknessMm`):
 * the baseplate pocket turned mouth up, with the gauge's mouth chamfer. */
function magnetCutter(mf: ManifoldToplevel, magnet: GaugeMagnetFeature, profile: CavityProfile, thicknessMm: number): Manifold {
  const up = baseplateMagnetPocketSolid(mf, magnet.joint, 0, 0, 0, thicknessMm);
  const down = up.mirror([0, 0, 1]);
  const chamfer = buildCavityMouthChamfer(mf, profile);
  const cut = mf.Manifold.union([down, chamfer]);
  [up, down, chamfer].forEach((s) => s.delete());
  return cut;
}

/** Every cavity and every label, as solids to subtract. */
function cutterSolids(mf: ManifoldToplevel, cell: GaugeCell): Manifold[] {
  const cutters: Manifold[] = [];
  if (cell.feature.kind === 'cavity') {
    const { magnet, profile, x, y } = cell.feature;
    const cavity = magnet ? magnetCutter(mf, magnet, profile, cell.thicknessMm) : buildGaugeCavityCutter(mf, profile);
    cutters.push(cavity.translate([x, y, 0]));
    cavity.delete();
  }
  const bareSection = new mf.CrossSection(cell.label.polygons, 'Positive');
  const section = bareSection.translate([cell.labelX, cell.labelY]);
  // The letters go straight through the strip.
  const prism = section.extrude(cell.stripMm + 2 * CAVITY_MOUTH_OVERSHOOT_MM);
  cutters.push(prism.translate([0, 0, -cell.stripMm - CAVITY_MOUTH_OVERSHOOT_MM]));
  bareSection.delete(); section.delete(); prism.delete();
  return cutters;
}

/**
 * Builds, checks and measures the gauge for `items`. Throws when nothing is selected or a part cannot
 * be built at all; a gauge that builds but fails a check or a measure comes back with its verdict and
 * failures, for the caller to refuse and name.
 */
export function buildHardwareGauge(input: GaugeBuildInput): GaugeBuild {
  const { mf, font, items, sockets, allItems, tolerances } = input;
  if (items.length === 0) throw new Error('hardware gauge: nothing selected');

  const labels = fitGaugeLabels(mf, font, items.map((i) => i.labelText));
  const layout = layOutGauge(items, labels, sockets, tolerances);

  const owned: Manifold[] = [];
  try {
    const parts = layout.cells.map((c) => cellSolids(mf, c));
    parts.forEach((p) => owned.push(...p));
    // The gauge's own material (every block and patch, no socket body): what the aperture check reads.
    const ownMaterial = mf.Manifold.union(parts.map((p) => p[0]));
    owned.push(ownMaterial);
    const block = mf.Manifold.union([ownMaterial, ...parts.flatMap((p) => p.slice(1))]);
    owned.push(block);
    const cutters = layout.cells.flatMap((c) => cutterSolids(mf, c));
    owned.push(...cutters);
    const cut = mf.Manifold.union(cutters);
    owned.push(cut);
    const solid = block.subtract(cut);
    owned.push(solid);

    // Blind cavities add no loop, and cells meet face to face: the gauge's genus is its sockets' own, each read alone
    // in a bare patch, one for each magnet cell (its pocket goes through), and one for each piece of every label (a
    // letter is cut through the strip).
    let socketGenus = 0;
    for (const cell of layout.cells) {
      if (cell.feature.kind !== 'socket') continue;
      const { socket, x, y } = cell.feature;
      socketGenus += readSocketGenus(mf, socket, cell.thicknessMm, x, y);
    }
    const throughCells = layout.cells.filter((c) => c.feature.kind === 'cavity' && c.feature.magnet).length;
    const letterPieces = layout.cells.reduce((sum, c) => sum + c.label.inkPieces, 0);
    const expectedGenus = socketGenus + throughCells + letterPieces;
    const verdict = runGaugeChecks(mf, solid, ownMaterial, layout.cells, expectedGenus);
    const failures = measureGauge(mf, solid, layout.cells);

    const turned = solid.rotate([180, 0, 0]);
    owned.push(turned);
    const b = turned.boundingBox();
    const printed = turned.translate([-b.min[0], -b.min[1], -b.min[2]]);
    owned.push(printed);
    const mesh = printed.getMesh();
    const geometry = manifoldMeshToBufferGeometry(mesh);

    return {
      geometry,
      verdict,
      layout,
      measureFailures: failures,
      fileName: gaugeFileName(items, allItems),
    };
  } finally {
    disposeAll(...owned);
  }
}
