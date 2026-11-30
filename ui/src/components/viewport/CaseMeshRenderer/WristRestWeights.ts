/**
 * WristRestWeights.ts -- the wrist rest's optional weight bars: two closed bars along the depth, one in each end wall
 * of the rest, voids for weights dropped in at a print pause.
 *
 * THE PLAN of a bar is a stadium (straight sides, semicircular ends of the bar's own radius) from over the front
 * bump-on pocket to over the back one, so with the vault on a bar stands in the wall the vault leaves at the end. Its
 * ends are the points `centresAt` gives for the bar's radius, which stand `WRIST_REST_POCKET_CLEAR_MM` clear of every
 * edge of the rest, so one rule places a bar at any width. THE SECTION is a flat floor, vertical sides, and a flat roof
 * with 45 degree shoulders (`WEIGHT_BAR_SHOULDER_MM` tall at most), the overhang a printer bridges.
 *
 * THE WIDTH is a percentage of its maximum, which follows the vault: the bump-on cut's width with the vault on (a bar
 * that wide stands in the wall with the pocket's clearance outside and the vault's wall inside), `WEIGHT_BAR_FREE_WIDTH_MM`
 * with it off (the widest roof that prints without sag).
 *
 * THE HEIGHT is what the rest's material there allows, found per bar: the bar stands on a floor of
 * `WEIGHT_POCKET_FLOOR_MM` over the bump-on pocket's ceiling (over the underside where the bump-ons are off) and
 * reaches up to the lowest point of the rest's finished top over its plan less the vault's minimum skin
 * (`VAULT_SKIN_MIN_MM`) and the facet sag. A bar with less than `WEIGHT_BAR_MIN_HEIGHT_MM` of room gets none, and the
 * figures name it. THE PAUSE HEIGHT is the lowest of the cut bars' tops over the base: the layer at which every cavity
 * is still open and the weights go in.
 *
 * The figures are published per half (`publishWristRestWeightFigures`) for the card and the export's readout.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, Vec2, Vec3 } from 'manifold-3d';
import type { ManifoldModule } from '../manifold';
import { FACET_SAG_MM, type WristRestEdge, type WristRestTop } from './WristRestGeometry';
import { highestOf, lowestOf, type WristRestPlan } from './WristRestPlan';
import { VAULT_SKIN_MIN_MM, createFiguresChannel, lowestTopMm } from './WristRestVault';
import { clearanceReadsShort } from '../validation/clearanceReading';
import { distanceToSegment } from '../shell/outline2d';

/** The solid under a bar, over the bump-on pocket's ceiling, mm: the vault's skin figure. */
const WEIGHT_POCKET_FLOOR_MM = VAULT_SKIN_MIN_MM;

/** The widest bar with the vault off, mm: the widest flat roof that bridges without sag. */
const WEIGHT_BAR_FREE_WIDTH_MM = 25;

/** The least room over a bar's floor that holds a bar, mm. */
const WEIGHT_BAR_MIN_HEIGHT_MM = 1;

/** The tallest the 45 degree shoulders of a bar's roof stand, mm. */
const WEIGHT_BAR_SHOULDER_MM = 2;

/** The widest a bar may be: the bump-on cut's width with the vault on, the free width with it off, mm. */
export const weightBarMaxWidthMm = (vaultOn: boolean, pocketWidthMm: number): number =>
  vaultOn ? pocketWidthMm : WEIGHT_BAR_FREE_WIDTH_MM;

/** The weight bars as set: the width's share, its maximum, and how far the bump-on pocket reaches up from the
 * underside (0 with the bump-ons off), mm. */
export interface WristRestWeightSetting {
  diameterPct: number;
  maxDiameterMm: number;
  underMm: number;
}

/** One bar: where it is, its two ends' centres in the plan's frame (`null` where the rest has no room for the bar's
 * width), and its height, 0 where the end wall holds none. */
interface WristRestWeightCorner {
  corner: 'left' | 'right';
  ends: [Vec2, Vec2] | null;
  heightMm: number;
}

/** The weight bars' figures, mm: the width (`diameterMm`) and its maximum, the bars' bottom over the base, each bar
 * (`corners`), the pause height over the base (`null` with no bar cut). */
export interface WristRestWeightFigures {
  diameterMaxMm: number;
  diameterMm: number;
  bottomMm: number;
  corners: WristRestWeightCorner[];
  pauseMm: number | null;
}

/**
 * The weight bars' figures on the rest over `plan`, at `setting`. `centresAt(radius)` gives the points a circle of
 * that radius stands at with its edge clear of the rest's edges, one at each corner; a bar runs between the two on
 * its side of the plan's middle, and an end wall with fewer than two has no room for a bar.
 */
export function wristRestWeightFiguresOf(
  plan: WristRestPlan, top: WristRestTop, edge: WristRestEdge, setting: WristRestWeightSetting, centresAt: (radiusMm: number) => Vec2[],
): WristRestWeightFigures {
  const diameterMm = (setting.maxDiameterMm * setting.diameterPct) / 100;
  const radius = diameterMm / 2;
  const bottomMm = setting.underMm + WEIGHT_POCKET_FLOOR_MM;
  const centres = radius > 0 ? centresAt(radius) : [];
  const corners = (['left', 'right'] as const).map((corner): WristRestWeightCorner => {
    const side = centres.filter(([x]) => (corner === 'left') === (x < plan.centreX));
    if (radius <= 0 || side.length < 2) return { corner, ends: null, heightMm: 0 };
    const front = side.reduce((a, b) => (b[1] < a[1] ? b : a));
    const back = side.reduce((a, b) => (b[1] > a[1] ? b : a));
    const xs = [front[0], back[0]], ys = [front[1], back[1]];
    const roomMm = lowestTopMm(
      plan, top, edge, lowestOf(xs) - radius, highestOf(xs) + radius, lowestOf(ys) - radius, highestOf(ys) + radius,
      (px, py) => distanceToSegment([px, py], front, back) <= radius,
    ) - VAULT_SKIN_MIN_MM - FACET_SAG_MM - bottomMm;
    // The bar is cut and the bar's line is named by this one reading: the room read to 0.1 mm against the least height.
    return { corner, ends: [front, back], heightMm: clearanceReadsShort(roomMm, WEIGHT_BAR_MIN_HEIGHT_MM) ? 0 : roomMm };
  });
  const tops = corners.filter((c) => c.heightMm > 0).map((c) => bottomMm + c.heightMm);
  return { diameterMaxMm: setting.maxDiameterMm, diameterMm, bottomMm, corners, pauseMm: tops.length > 0 ? lowestOf(tops) : null };
}

/** The bars that hold no void at a width above 0, by name: the bar's line for them. */
export function wristRestWeightLowCorners(figures: WristRestWeightFigures): string[] {
  return figures.diameterMm > 0 ? figures.corners.filter((c) => !(c.heightMm > 0)).map((c) => c.corner) : [];
}

/** The hull of a bar's two end rings, the section's three levels (the floor, where the shoulders begin, the roof) at
 * each, as points. */
function barPoints(figures: WristRestWeightFigures, bar: WristRestWeightCorner, floorZ: number): Vec3[] {
  const radius = figures.diameterMm / 2;
  const shoulder = Math.min(WEIGHT_BAR_SHOULDER_MM, bar.heightMm, radius / 2);
  const z0 = floorZ + figures.bottomMm;
  const levels: Array<[number, number]> = [[z0, radius], [z0 + bar.heightMm - shoulder, radius], [z0 + bar.heightMm, radius - shoulder]];
  const step = Math.acos(Math.max(-1, 1 - FACET_SAG_MM / radius));
  const segments = Math.max(8, Math.ceil(Math.PI / step));
  const points: Vec3[] = [];
  for (const [x, y] of bar.ends ?? []) {
    for (const [z, r] of levels) {
      for (let k = 0; k < segments; k++) {
        const t = (2 * Math.PI * k) / segments;
        points.push([x + r * Math.cos(t), y + r * Math.sin(t), z]);
      }
    }
  }
  return points;
}

/** The bars for a rest standing on `floorZ`, in the plan's frame, Manifolds the caller owns: one per bar that holds
 * a void. */
export function buildWristRestWeightCutters(mf: ManifoldModule, floorZ: number, figures: WristRestWeightFigures): Manifold[] {
  return figures.corners
    .filter((c) => c.ends !== null && c.heightMm > 0)
    .map((c) => mf.Manifold.hull(barPoints(figures, c, floorZ)));
}

const weightChannel = createFiguresChannel<WristRestWeightFigures>();

/** Publishes a half's weight pocket figures, or clears them. */
export const publishWristRestWeightFigures = weightChannel.publish;

/** A half's weight pocket figures as last published, for code outside a component: `null` while its rest has none. */
export const readWristRestWeightFigures = weightChannel.read;

/** A half's weight pocket figures as last published, for a component. */
export const useWristRestWeightFigures = weightChannel.use;
