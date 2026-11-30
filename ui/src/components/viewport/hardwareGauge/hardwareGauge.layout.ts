/**
 * hardwareGauge.layout.ts -- where every cell of the gauge goes.
 *
 * Design frame: the face (where cavities open and labels are cut) is the plane z = 0 and the block lies below it;
 * x runs across the columns, y down the list (the first cell on top). The gauge prints face down, so the face is one
 * plane across every cell and each cell's thickness shows only on the back.
 *
 * STACKED AS A LIST. Cells run along an edge in a column, each cell its hole and then its label beside it on the same
 * line, the next cell below. A column's hole sits near its tolerance face (the column's outer long face, left, or right
 * for the second column, which stands back to back with the first and reads the same way mirrored); the label is on
 * the side away from it, every label of a column starting at the same line. Only the cavity cells need a tolerance
 * face, so the hardware takes one column or two; the sockets, which have none, form their own columns beneath.
 *
 * THE THICKNESS IS ONLY ROUND THE HOLE. Each hole's wall is the pocket's full depth and `GAUGE_WALL_MM` (2 mm) wide
 * round it, the hole's own shape (a ring round a round hole, a rectangle round a socket's footprint); adjacent holes
 * share a wall. A magnet cell's ring is the plastic between the seat and the tolerance face: the wall is clipped flat
 * there at the ring's width. Everything else, the label's strip and what joins the cells, is
 * `GAUGE_STRIP_MM` (1 mm) thick, and the letters are cut straight through it.
 *
 * Every rule stands to the hole's corners, the real material edge: the hole is cut circumscribed, its corners at
 * `holeRadiusMm` of its radius, and the measure reads to the same corners. The widest step sits exactly the ring (the
 * 2 mm `CAVITY_SIDE_CLEARANCE_MM` for an insert, the ring for a magnet) from the tolerance face, and nothing is cut between
 * the two. A label starts a margin past its column's widest wall, which is past the 2 mm to the cavity's mouth
 * chamfer (`hardwareGauge.cavity.ts`); a margin is 1 mm, above the 0.8 mm that prints.
 *
 * THE BED. The whole gauge fits `GAUGE_BED_MM` x `GAUGE_BED_MM`, always: the arrangement of columns with the least
 * area that fits is taken, and a selection that cannot fit is refused (`GaugeBedError`), naming how many gauges do.
 *
 * An insert cell is the insert's hole at the user's bore tolerance for its size, and a magnet cell the baseplate's
 * pocket at the user's seat tolerance for its size (`GaugeTolerances`, as the case cuts them): through the cell (the
 * real slab, or its column) with the capture lip at the back.
 *
 * A socket cell is a wall round the socket's footprint as deep as the socket's declared depth (the depth the case's
 * band is built to), the body (the whole GLB as it is, never modified) seated in it as the flat plate seats one (its
 * footprint cut, the body filling it, collar top on the face).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  CAVITY_END_CLEARANCE_MM,
  CAVITY_SIDE_CLEARANCE_MM,
  baseplateMagnetPocket,
  caseMagnetPocketProfile,
  holeRadiusMm,
  insertBoreProfile,
  insertHoleProfile,
  type CavityProfile,
} from '../shell/shellCavity';
import { BASEPLATE_THICKNESS_MM } from '@/data/baseplateStack';
import type {
  GaugeCell,
  GaugeItem,
  GaugeLabelOutline,
  GaugeLayout,
  GaugeMagnetFeature,
  GaugeSocketBody,
  GaugeTolerances,
  GaugeWall,
} from './hardwareGauge.types';
import { SCREW_HARDWARE_SPECS, magnetJointOf, mountInsertBore, resolveInsertHardware, type StandoffScrewSize } from '@/data/hardwareCatalog';
import type { MountLegInsert } from '@/types/keyboardTypes.feet';

/** The print bed the whole gauge fits, mm each way. */
const GAUGE_BED_MM = 180;
/** The wall round each hole, mm: the same 2 mm as a cavity's side. */
const GAUGE_WALL_MM = CAVITY_SIDE_CLEARANCE_MM;
/** The strip under a label and between the walls, mm. */
const GAUGE_STRIP_MM = 1.0;
/** Solid past a label's far end, above and below its letters and between a wall and a letter, mm: above the 0.8 mm that
 * prints (`LABEL_MIN_SOLID_MM`), so the thin-wall check reads no wall under 0.8 mm at the limit. */
const MARGIN_MM = 1.0;
/** A ring's radius is trimmed by this, mm, so its tangent never lies on the strip's edge. */
const WALL_TRIM_MM = 0.001;
/** The hardware cells take one column, or two back to back: each column needs an outer long face. */
const MAX_HARDWARE_COLUMNS = 2;
/** A label may sit this far past the bed in a comparison without the gauge being refused, mm (float noise). */
const BED_EPS_MM = 1e-6;

/** A selection too big for the bed at its smallest layout. */
export class GaugeBedError extends Error {}

/** What a cell holds: a cavity (an insert hole, or a magnet's baseplate pocket) or a socket body. */
type PlanFeature =
  | { kind: 'cavity'; profile: CavityProfile; magnet: GaugeMagnetFeature | null }
  | { kind: 'socket'; socket: GaugeSocketBody };

/** A cell before placement: `u` runs from its column's near face across the column, `v` down the list. */
interface CellPlan {
  item: GaugeItem;
  thicknessMm: number;
  /** Half the cell's own height, mm: the feature and the label are centred on its middle. */
  halfV: number;
  /** From the feature's centre to the column's outer edge when the cell is the first or last, mm. */
  edgeV: number;
  /** The feature's centre from the column's near face, mm. */
  holeU: number;
  /** The least distance from the column's near face to where the label starts, mm. */
  labelU: number;
  /** The wall's half extents, and whether it is clipped flat at the near face. */
  wallHalfU: number;
  wallHalfV: number;
  round: boolean;
  clipped: boolean;
  feature: PlanFeature;
  label: GaugeLabelOutline;
}

const labelHeight = (label: GaugeLabelOutline) => label.maxY - label.minY;

/** A magnet item's pocket at the user's seat tolerance for its size (`null` for any other item). */
function magnetFeatureOf(item: GaugeItem, tolerances: GaugeTolerances): GaugeMagnetFeature | null {
  if (item.kind !== 'magnet') return null;
  return { joint: magnetJointOf(item.spec, tolerances.magnetSeatToleranceMm), ringMm: item.ringMm };
}

/** The baseplate pocket's cell thickness, mm: the slab, or its column where the magnet and the lip pass it. */
const baseplatePocketThicknessMm = (m: GaugeMagnetFeature): number =>
  Math.max(BASEPLATE_THICKNESS_MM, m.joint.spec.thicknessMm + baseplateMagnetPocket(m.joint).lipMm);

const isCaseScrewSize = (insert: MountLegInsert): insert is StandoffScrewSize => insert in SCREW_HARDWARE_SPECS;

/** The cell's cavity as steps, mouth first: the insert hole the case cuts for a case screw's size, the mount leg's
 * bore for its larger inserts and the 1/4-20; or the baseplate pocket's through seat and its lip, read as its
 * opening (the cut itself is the lip's 45-degree cone, `hardwareGauge.build.ts`). */
function cavityProfileOf(item: GaugeItem, magnet: GaugeMagnetFeature | null, tolerances: GaugeTolerances): CavityProfile {
  if (item.kind === 'screw') {
    return isCaseScrewSize(item.insert)
      ? insertHoleProfile(resolveInsertHardware(item.insert, tolerances.insertBoreToleranceMm))
      : insertBoreProfile(mountInsertBore(item.insert, tolerances.insertBoreToleranceMm));
  }
  if (magnet) {
    const pocket = baseplateMagnetPocket(magnet.joint);
    const thick = baseplatePocketThicknessMm(magnet);
    const seat = caseMagnetPocketProfile(magnet.joint);
    return {
      ...seat,
      steps: [
        { name: 'seat (through)', radiusMm: pocket.seatRadiusMm, depthMm: thick - pocket.lipMm },
        { name: 'lip opening', radiusMm: pocket.openingRadiusMm, depthMm: pocket.lipMm },
      ],
      outerRadiusMm: pocket.seatRadiusMm,
      depthMm: thick,
    };
  }
  throw new Error(`${item.id}: not a cavity item`);
}

function planCavityCell(item: GaugeItem, label: GaugeLabelOutline, tolerances: GaugeTolerances): CellPlan {
  const magnet = magnetFeatureOf(item, tolerances);
  const profile = cavityProfileOf(item, magnet, tolerances);
  const cornerMm = holeRadiusMm(profile.outerRadiusMm);
  // The widest step's corner sits the ring from the tolerance face (a magnet cell: its ring; else the wall).
  const ringMm = magnet ? magnet.ringMm : GAUGE_WALL_MM;
  const holeU = ringMm + cornerMm;
  const h = labelHeight(label);
  const wallMm = cornerMm + GAUGE_WALL_MM - WALL_TRIM_MM;
  return {
    item,
    thicknessMm: magnet ? baseplatePocketThicknessMm(magnet) : profile.depthMm + CAVITY_END_CLEARANCE_MM,
    // Adjacent holes share one wall: half of it each way; a label taller than the hole sets the height instead.
    halfV: Math.max(cornerMm + GAUGE_WALL_MM / 2, h / 2 + MARGIN_MM / 2),
    edgeV: Math.max(cornerMm + GAUGE_WALL_MM, h / 2 + MARGIN_MM),
    holeU,
    // A margin past the wall, which is already past the 2 mm to the cavity's mouth chamfer.
    labelU: holeU + cornerMm + GAUGE_WALL_MM + MARGIN_MM,
    wallHalfU: wallMm,
    wallHalfV: wallMm,
    round: true,
    clipped: ringMm < GAUGE_WALL_MM - 1e-9,
    feature: { kind: 'cavity', profile, magnet },
    label,
  };
}

function planSocketCell(socket: GaugeSocketBody, label: GaugeLabelOutline): CellPlan {
  const m = GAUGE_WALL_MM;
  const hx = socket.body.halfExtentXMm;
  const hy = socket.body.halfExtentYMm;
  const h = labelHeight(label);
  return {
    item: socket.item,
    // The socket's declared depth, the same the case's socket band is built to.
    thicknessMm: socket.item.modelHeightMm,
    halfV: Math.max(hy + m, h / 2 + MARGIN_MM / 2),
    edgeV: Math.max(hy + m, h / 2 + MARGIN_MM),
    holeU: m + hx,
    labelU: 2 * m + 2 * hx + MARGIN_MM,
    wallHalfU: hx + m,
    wallHalfV: hy + m,
    round: false,
    clipped: false,
    feature: { kind: 'socket', socket },
    label,
  };
}

interface ColumnSize {
  widthMm: number;
  heightMm: number;
}

/** A column's width: its labels start on one line past the widest wall, and end a margin past the longest. */
function columnWidthMm(plans: CellPlan[]): number {
  return Math.max(...plans.map((p) => p.labelU)) + Math.max(...plans.map((p) => p.label.widthMm)) + MARGIN_MM;
}

/** A column's height: its cells, and the outer edge's own margin above the first and below the last. */
function columnHeightMm(plans: CellPlan[]): number {
  const first = plans[0];
  const last = plans[plans.length - 1];
  return plans.reduce((sum, p) => sum + 2 * p.halfV, 0) + (first.edgeV - first.halfV) + (last.edgeV - last.halfV);
}

const sizeOf = (plans: CellPlan[]): ColumnSize => ({ widthMm: columnWidthMm(plans), heightMm: columnHeightMm(plans) });

/** Splits `plans`, in order, into at most `count` columns of about equal height. */
function splitColumns(plans: CellPlan[], count: number): CellPlan[][] {
  if (plans.length === 0) return [];
  const columns = Math.max(1, Math.min(count, plans.length));
  const total = plans.reduce((sum, p) => sum + 2 * p.halfV, 0);
  const target = total / columns;
  const out: CellPlan[][] = [[]];
  let run = 0;
  for (const plan of plans) {
    // A cell goes to the column its middle falls in.
    if (out[out.length - 1].length > 0 && out.length < columns && run + plan.halfV > target * out.length) out.push([]);
    out[out.length - 1].push(plan);
    run += 2 * plan.halfV;
  }
  return out;
}

interface Arrangement {
  hardware: CellPlan[][];
  sockets: CellPlan[][];
  widthMm: number;
  depthMm: number;
  /** The hardware section's depth: the sockets begin beneath it. */
  hardwareDepthMm: number;
}

/** The arrangement of columns that fits the bed with the least area (then the fewest columns), or `null`. */
function arrange(hardware: CellPlan[], sockets: CellPlan[]): Arrangement | null {
  let best: (Arrangement & { columns: number }) | null = null;
  const hardwareCounts = hardware.length === 0 ? [0] : Array.from({ length: Math.min(MAX_HARDWARE_COLUMNS, hardware.length) }, (_, k) => k + 1);
  const socketCounts = sockets.length === 0 ? [0] : Array.from({ length: sockets.length }, (_, k) => k + 1);
  for (const hc of hardwareCounts) {
    const hw = splitColumns(hardware, hc);
    const hwSizes = hw.map(sizeOf);
    const hwWidth = hwSizes.reduce((sum, c) => sum + c.widthMm, 0);
    const hwDepth = Math.max(0, ...hwSizes.map((c) => c.heightMm));
    for (const sc of socketCounts) {
      const sk = splitColumns(sockets, sc);
      const skSizes = sk.map(sizeOf);
      const widthMm = Math.max(hwWidth, skSizes.reduce((sum, c) => sum + c.widthMm, 0));
      const depthMm = hwDepth + Math.max(0, ...skSizes.map((c) => c.heightMm));
      if (widthMm > GAUGE_BED_MM + BED_EPS_MM || depthMm > GAUGE_BED_MM + BED_EPS_MM) continue;
      const columns = hw.length + sk.length;
      if (!best || widthMm * depthMm < best.widthMm * best.depthMm - 1e-9 || (Math.abs(widthMm * depthMm - best.widthMm * best.depthMm) <= 1e-9 && columns < best.columns)) {
        best = { hardware: hw, sockets: sk, widthMm, depthMm, hardwareDepthMm: hwDepth, columns };
      }
    }
  }
  return best;
}

/** Places one column from `x0`, its first cell's top at `yTop`, the list running down. A `mirrored` column has its
 * near face (the tolerance face) on its right and its label on the left of the hole; the letters are never mirrored. */
function placeColumn(plans: CellPlan[], x0: number, yTop: number, mirrored: boolean): { cells: GaugeCell[]; widthMm: number } {
  const widthMm = columnWidthMm(plans);
  const labelU = Math.max(...plans.map((p) => p.labelU));
  const xNear = mirrored ? x0 + widthMm : x0;
  const sign = mirrored ? -1 : 1;
  const first = plans[0];
  const last = plans[plans.length - 1];
  const cells: GaugeCell[] = [];
  let top = yTop;
  plans.forEach((plan, index) => {
    const above = index === 0 ? first.edgeV - first.halfV : 0;
    const below = index === plans.length - 1 ? last.edgeV - last.halfV : 0;
    const centreY = top - above - plan.halfV;
    const y1 = top;
    const y0 = centreY - plan.halfV - below;
    top = y0;
    const x = xNear + sign * plan.holeU;
    const h = labelHeight(plan.label);
    const labelLeft = mirrored ? x0 + widthMm - labelU - plan.label.widthMm : x0 + labelU;
    const wall: GaugeWall = {
      shape: plan.round ? 'round' : 'rect',
      x,
      y: centreY,
      halfX: plan.wallHalfU,
      halfY: plan.wallHalfV,
      clipX0: plan.clipped && !mirrored ? xNear : null,
      clipX1: plan.clipped && mirrored ? xNear : null,
    };
    cells.push({
      item: plan.item,
      x0,
      y0,
      x1: x0 + widthMm,
      y1,
      thicknessMm: plan.thicknessMm,
      stripMm: Math.min(GAUGE_STRIP_MM, plan.thicknessMm),
      wall,
      feature: plan.feature.kind === 'socket'
        ? { kind: 'socket', socket: plan.feature.socket, x, y: centreY }
        : { kind: 'cavity', profile: plan.feature.profile, x, y: centreY, face: mirrored ? 'right' : 'left', magnet: plan.feature.magnet },
      label: plan.label,
      labelX: labelLeft,
      labelY: centreY - h / 2 - plan.label.minY,
    });
  });
  return { cells, widthMm };
}

/** Places a section's columns side by side from x 0, mirroring the second when `mirrorSecond`. */
function placeSection(columns: CellPlan[][], yTop: number, mirrorSecond: boolean): GaugeCell[] {
  const cells: GaugeCell[] = [];
  let x = 0;
  columns.forEach((plans, index) => {
    const placed = placeColumn(plans, x, yTop, mirrorSecond && index === 1);
    cells.push(...placed.cells);
    x += placed.widthMm;
  });
  return cells;
}

/**
 * Lays the selection out: the insert and magnet cells first (catalog order) in one column or two back to back, the
 * sockets in columns beneath. `labels` holds each item's fitted label by its `labelText`; `sockets` each socket item's
 * loaded body by item id; `tolerances` are the Export tab's, the insert bores and magnet seats as the case cuts them.
 * Throws `GaugeBedError` when the selection cannot fit the bed.
 */
export function layOutGauge(
  items: GaugeItem[],
  labels: Map<string, GaugeLabelOutline>,
  sockets: Map<string, GaugeSocketBody>,
  tolerances: GaugeTolerances,
): GaugeLayout {
  const labelOf = (item: GaugeItem) => {
    const label = labels.get(item.labelText);
    if (!label) throw new Error(`${item.id}: no label fitted for "${item.labelText}"`);
    return label;
  };
  const plans = items.map((item): CellPlan => {
    if (item.kind !== 'socket') return planCavityCell(item, labelOf(item), tolerances);
    const socket = sockets.get(item.id);
    if (!socket) throw new Error(`${item.id}: socket body not loaded`);
    return planSocketCell(socket, labelOf(item));
  });
  const arrangeFirst = (n: number) => arrange(
    plans.slice(0, n).filter((p) => p.feature.kind === 'cavity'),
    plans.slice(0, n).filter((p) => p.feature.kind === 'socket'),
  );

  const arrangement = arrangeFirst(plans.length);
  if (!arrangement) {
    let fit = plans.length - 1;
    while (fit > 0 && !arrangeFirst(fit)) fit--;
    throw new GaugeBedError(
      `The selection does not fit the ${GAUGE_BED_MM} x ${GAUGE_BED_MM} mm print bed: ${fit} of the ${plans.length} gauges fit at the smallest layout. Select fewer.`,
    );
  }
  const cells = [
    ...placeSection(arrangement.hardware, arrangement.depthMm, true),
    ...placeSection(arrangement.sockets, arrangement.depthMm - arrangement.hardwareDepthMm, false),
  ];
  return {
    cells,
    lengthMm: arrangement.widthMm,
    depthMm: arrangement.depthMm,
    maxThicknessMm: Math.max(...cells.map((c) => c.thicknessMm)),
  };
}
