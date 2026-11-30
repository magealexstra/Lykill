/**
 * WristRestSolid.ts -- the wrist rest as one finished solid, as plain data: built on the rest's worker
 * (`WristRestWorker.ts`), drawn and exported by `WristRestMesh.tsx`, so the drawn mesh and the exported mesh are the
 * same triangles.
 *
 * The order is the design's: the plan is made in the rest frame, posed, from the case's front contour toward the user
 * (`WristRestPlan.ts`), the body is raised over it with the top's profiles and then the edge treatment over every edge
 * of that outline (`WristRestGeometry.ts`), then the vault is cut from below when it is on (`WristRestVault.ts`), its
 * wall derived from the pockets so they stand in it, then the weight bars' closed voids when they are on
 * (`WristRestWeights.ts`), and last the bump-on pockets are cut into the underside, one at each corner,
 * the project's one bump-on cut (`bumponPocketOf`), its edge `WRIST_REST_POCKET_CLEAR_MM` clear of each edge. Every
 * stage works in the rest frame; the finished triangles are carried onto the half's frame last.
 *
 * A rest that cannot be built as one solid is still handed over: as its raw surface (the body's mesh as far as it
 * was made, or the block it would stand on), with the reason.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, Vec2 } from 'manifold-3d';
import type { KeyboardState } from '@/types/keyboardTypes';
import type { WristRestPose } from '@/types/keyboardTypes.wristRest';
import type { ManifoldModule } from '../manifold/manifoldInit';
import { offsetRound } from '../shell/outline2d';
import { bumponPocketOf } from '../enclosure/baseplateGenerator.legs';
import { buildWristRestBody, wristRestBodyMesh, type WristRestEdge, type WristRestTop } from './WristRestGeometry';
import { ontoHalf, wristRestPlan, type WristRestFrame, type WristRestPlan, type WristRestStartShift } from './WristRestPlan';
import { buildWristRestWeightCutters, weightBarMaxWidthMm, wristRestWeightFiguresOf, type WristRestWeightFigures, type WristRestWeightSetting } from './WristRestWeights';
import { buildWristRestVaultCutter, wristRestVaultFiguresOf, vaultWallMmOf, type WristRestVaultFigures, type WristRestVaultSetting } from './WristRestVault';

/** How far each bump-on pocket's edge stands in from the rest's edges, mm. */
export const WRIST_REST_POCKET_CLEAR_MM = 2;

/** Segments round a bump-on pocket. */
const POCKET_SEGMENTS = 32;

/** How far a pocket's cutter reaches under the floor, so it opens the underside cleanly, mm. */
const POCKET_UNDERCUT_MM = 0.1;

/** The store's fields the rest is built from. */
export type WristRestFields = Pick<KeyboardState,
  | 'wristRestDepthMm' | 'wristRestWidthMm' | 'wristRestFrontHeightMm' | 'wristRestRearHeightMm'
  | 'wristRestSlopeEnabled' | 'wristRestWaveEnabled' | 'wristRestCupEnabled'
  | 'wristRestCrestHeightMm' | 'wristRestWaterfallStartPercent'
  | 'wristRestCupDepthMm' | 'wristRestCupWidthMm' | 'wristRestCupOffsetMm'
  | 'wristRestEdgeStyle' | 'wristRestEdgeRadiusMm' | 'wristRestRubberFeet' | 'bumponDiameterMm' | 'bumponDepthMm'
  | 'wristRestVaultEnabled' | 'wristRestVaultWidthPct' | 'wristRestVaultHeightPct'
  | 'wristRestWeightsEnabled' | 'wristRestWeightsDiameterPct'>;

/** The rest's fields read off the store, for a `useShallow` selector. */
export const wristRestFieldsOf = (s: WristRestFields): WristRestFields => ({
  wristRestDepthMm: s.wristRestDepthMm,
  wristRestWidthMm: s.wristRestWidthMm,
  wristRestFrontHeightMm: s.wristRestFrontHeightMm,
  wristRestRearHeightMm: s.wristRestRearHeightMm,
  wristRestSlopeEnabled: s.wristRestSlopeEnabled,
  wristRestWaveEnabled: s.wristRestWaveEnabled,
  wristRestCupEnabled: s.wristRestCupEnabled,
  wristRestCrestHeightMm: s.wristRestCrestHeightMm,
  wristRestWaterfallStartPercent: s.wristRestWaterfallStartPercent,
  wristRestCupDepthMm: s.wristRestCupDepthMm,
  wristRestCupWidthMm: s.wristRestCupWidthMm,
  wristRestCupOffsetMm: s.wristRestCupOffsetMm,
  wristRestEdgeStyle: s.wristRestEdgeStyle,
  wristRestEdgeRadiusMm: s.wristRestEdgeRadiusMm,
  wristRestRubberFeet: s.wristRestRubberFeet,
  bumponDiameterMm: s.bumponDiameterMm,
  bumponDepthMm: s.bumponDepthMm,
  wristRestVaultEnabled: s.wristRestVaultEnabled,
  wristRestVaultWidthPct: s.wristRestVaultWidthPct,
  wristRestVaultHeightPct: s.wristRestVaultHeightPct,
  wristRestWeightsEnabled: s.wristRestWeightsEnabled,
  wristRestWeightsDiameterPct: s.wristRestWeightsDiameterPct,
});

/** What the rest is built from, besides the case and the pose. */
export interface WristRestParams {
  widthMm: number;
  /** The top's profiles; a Slope with no rear height of its own rises to the case's front height. */
  top: Omit<WristRestTop, 'slope'> & { slope: { rearHeightMm: number | undefined } | null };
  edge: WristRestEdge;
  /** The bump-on cut at each corner, `null` with the pockets off, mm. */
  pocket: { radiusMm: number; depthMm: number } | null;
  /** The vault's percentages and its wall, derived from the bump-on cut whether or not the pockets are on, `null`
   * with the vault off. */
  vault: WristRestVaultSetting | null;
  /** The weight bars' share of the largest width and what they stand over, `null` with them off. */
  weights: WristRestWeightSetting | null;
}

export function wristRestParamsOf(s: WristRestFields): WristRestParams {
  return {
    widthMm: s.wristRestWidthMm,
    top: {
      frontHeightMm: s.wristRestFrontHeightMm,
      depthMm: s.wristRestDepthMm,
      slope: s.wristRestSlopeEnabled ? { rearHeightMm: s.wristRestRearHeightMm } : null,
      wave: s.wristRestWaveEnabled ? { crestMm: s.wristRestCrestHeightMm, startPercent: s.wristRestWaterfallStartPercent } : null,
      cup: s.wristRestCupEnabled ? { depthMm: s.wristRestCupDepthMm, widthMm: s.wristRestCupWidthMm, offsetMm: s.wristRestCupOffsetMm } : null,
    },
    edge: { style: s.wristRestEdgeStyle, radiusMm: s.wristRestEdgeRadiusMm },
    pocket: s.wristRestRubberFeet ? bumponPocketOf(s) : null,
    vault: s.wristRestVaultEnabled
      ? { widthPct: s.wristRestVaultWidthPct, heightPct: s.wristRestVaultHeightPct, wallMm: vaultWallMmOf(WRIST_REST_POCKET_CLEAR_MM, 2 * bumponPocketOf(s).radiusMm) }
      : null,
    weights: s.wristRestWeightsEnabled
      ? { diameterPct: s.wristRestWeightsDiameterPct, maxDiameterMm: weightBarMaxWidthMm(s.wristRestVaultEnabled, 2 * bumponPocketOf(s).radiusMm), underMm: s.wristRestRubberFeet ? bumponPocketOf(s).depthMm : 0 }
      : null,
  };
}

/**
 * A rest's build, in the half's frame, `positions` three figures a point and three points a triangle:
 * - `built`: the finished solid; `vault` the vault's figures with the vault on, `weights` the weight bars' with
 *   them on, `null` with either off.
 * - `failed`: the build could not be made as one solid; `positions` the raw surface it is drawn as (empty only where
 *   the case gave no place for a rest at all), and the export withholds it, naming `reason`.
 * A built rest also carries its `outline` in plan, in the half's frame, for the check that two rests of a pair do not
 * overlap. `pivot` is where the case puts the rest's pivot with no pose, in the half's frame (null where the case gave no place
 * for a rest): the point the pose's offsets and turn are measured from, which the selection's gizmo stands on.
 */
export type WristRestBuild =
  | { state: 'built'; positions: Float32Array; pivot: Vec2 | null; outline: Vec2[]; vault: WristRestVaultFigures | null; weights: WristRestWeightFigures | null }
  | { state: 'failed'; positions: Float32Array; pivot: Vec2 | null; reason: string };

/** The rest's pivot with no pose: the posed frame's origin less the pose's offsets (`wristRestPlan`'s frame). */
function unposedPivotOf(frame: WristRestFrame, pose: WristRestPose): Vec2 {
  const x = frame.originX - pose.offsetXMm, y = frame.originY + pose.offsetYMm;
  // A pose that is not three numbers was not applied (the plan's frame is the unposed one).
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : [frame.originX, frame.originY];
}

/** The nearest point to `p` on the loops' edges. */
function nearestOnLoops(loops: Vec2[][], p: Vec2): Vec2 | null {
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      const s = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
      const q: Vec2 = [a[0] + s * dx, a[1] + s * dy];
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bestD) { bestD = d; best = q; }
    }
  }
  return best;
}

/** The bump-on pockets' centres, one at each of the rest's four corners: the point nearest the corner on the outline
 * drawn in by the pocket's radius and its clearance, so its edge stands that clearance off every edge. */
export function wristRestPocketCentres(mf: ManifoldModule, plan: WristRestPlan, radiusMm: number): Vec2[] {
  const loops = offsetRound(mf, plan.outline, -(radiusMm + WRIST_REST_POCKET_CLEAR_MM));
  const corners: Vec2[] = [plan.outline[0], plan.outline[1], plan.backEdge[plan.backEdge.length - 1], plan.backEdge[0]];
  return corners.map((c) => nearestOnLoops(loops, c)).filter((q): q is Vec2 => q !== null);
}

/** Triangles (`triVerts`, indices into `vertProperties`, `numProp` figures a point, X, Y and Z first) as flat
 * positions, three points a triangle, carried from the plan's frame onto the half's by `frame`. */
function flatOntoHalf(vertProperties: ArrayLike<number>, triVerts: ArrayLike<number>, frame: WristRestFrame, numProp = 3): Float32Array {
  const out = new Float32Array(triVerts.length * 3);
  for (let i = 0; i < triVerts.length; i++) {
    const v = triVerts[i] * numProp;
    const [x, y] = ontoHalf(frame, [vertProperties[v], vertProperties[v + 1]]);
    out[3 * i] = x;
    out[3 * i + 1] = y;
    out[3 * i + 2] = vertProperties[v + 2];
  }
  return out;
}

/** The block a rest would stand on, as a raw surface: its top at the front height over `floorZ`, two triangles. */
function footprintSurface(footprint: Vec2[], floorZ: number, heightMm: number): { vertProperties: number[]; triVerts: number[] } {
  return { vertProperties: footprint.flatMap(([x, y]) => [x, y, floorZ + heightMm]), triVerts: [0, 1, 2, 0, 2, 3] };
}

/** Where an error was thrown, as a line of its own after the failure's words: the first frames of its stack, each as
 * its function and its file and line, the server's address and the query cut away. The bar's line keeps the words and
 * cuts this line (`plainReason`); the log carries both. Empty when the error carries no stack. */
export function thrownAt(err: unknown): string {
  const frames = (err instanceof Error ? err.stack ?? '' : '').split('\n').filter((line) => /^\s*at /.test(line)).slice(0, 5)
    .map((line) => line.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?[^:)]*/, ''));
  return frames.length > 0 ? `\n at ${frames.join(' < ')}` : '';
}

/**
 * The wrist rest of one half. `contour` is the case's walls' bottom outer loop, in the half's local frame; `floorZ`
 * is the floor the case and the rest stand on; `pose` the half's own (mirrored already: `wristRestPoseFor`). The
 * result is in the half's frame, before any viewport transform. `startShift` is where the rest starts across the case
 * (`wristRestPlan`). `caseFrontHeightMm` is how high the case's wall stands
 * over the floor at its front: where the Slope's rear stands while it has no height of its own.
 */
export function buildWristRestSolid(
  contour: ReadonlyArray<{ x: number; y: number }>,
  floorZ: number,
  caseFrontHeightMm: number | null,
  givenParams: WristRestParams,
  pose: WristRestPose,
  mf: ManifoldModule,
  startShift: WristRestStartShift = 0,
): WristRestBuild {
  const rearHeightMm = givenParams.top.slope ? givenParams.top.slope.rearHeightMm ?? caseFrontHeightMm : null;
  if (givenParams.top.slope && rearHeightMm === null) {
    return { state: 'failed', positions: new Float32Array(0), pivot: null, reason: 'the case gave no front height for the rest\'s back to start at: set the Rear Height' };
  }
  const params = { ...givenParams, top: { ...givenParams.top, slope: rearHeightMm === null ? null : { rearHeightMm } } };
  const planned = wristRestPlan(mf, contour, params.widthMm, params.top.depthMm, pose, startShift);
  if ('fault' in planned) {
    const surface = planned.footprint && planned.frame ? footprintSurface(planned.footprint, floorZ, params.top.frontHeightMm) : null;
    return {
      state: 'failed',
      positions: surface && planned.frame ? flatOntoHalf(surface.vertProperties, surface.triVerts, planned.frame) : new Float32Array(0),
      pivot: planned.frame ? unposedPivotOf(planned.frame, pose) : null,
      reason: planned.fault,
    };
  }
  const plan = planned.plan;
  const pivot = unposedPivotOf(plan.frame, pose);
  // The raw surface a failure is drawn as: the block until the body's mesh is made, then that mesh.
  let raw = footprintSurface([[plan.outline[0][0], plan.userEdgeY], [plan.outline[1][0], plan.userEdgeY], plan.backEdge[plan.backEdge.length - 1], plan.backEdge[0]], floorZ, params.top.frontHeightMm);
  const failed = (reason: string): WristRestBuild => ({ state: 'failed', positions: flatOntoHalf(raw.vertProperties, raw.triVerts, plan.frame), pivot, reason });

  const owned: Manifold[] = [];
  const track = (m: Manifold): Manifold => { owned.push(m); return m; };
  try {
    const body = wristRestBodyMesh(mf, plan, floorZ, params.top, params.edge);
    raw = { vertProperties: Array.from(body.vertProperties), triVerts: Array.from(body.triVerts) };
    if (body.fault !== null) return failed(body.fault);
    let solid = track(buildWristRestBody(mf, body));
    const low = solid.boundingBox().min[2];
    if (low < floorZ - 1e-6) return failed(`the top reaches under the floor (${(floorZ - low).toFixed(2)} mm): raise the front height or ease the profiles`);
    const vault = params.vault ? wristRestVaultFiguresOf(plan, params.top, params.edge, params.vault) : null;
    const cutter = vault ? buildWristRestVaultCutter(mf, floorZ, vault) : null;
    if (cutter) solid = track(solid.subtract(track(cutter)));
    const weights = params.weights ? wristRestWeightFiguresOf(plan, params.top, params.edge, params.weights, (radiusMm) => wristRestPocketCentres(mf, plan, radiusMm)) : null;
    if (weights) for (const bar of buildWristRestWeightCutters(mf, floorZ, weights)) solid = track(solid.subtract(track(bar)));
    if (params.pocket) {
      const { radiusMm, depthMm } = params.pocket;
      for (const [x, y] of wristRestPocketCentres(mf, plan, radiusMm)) {
        const cutter = track(track(mf.Manifold.cylinder(depthMm + POCKET_UNDERCUT_MM, radiusMm, radiusMm, POCKET_SEGMENTS)).translate([x, y, floorZ - POCKET_UNDERCUT_MM]));
        solid = track(solid.subtract(cutter));
      }
    }
    if (solid.isEmpty()) return failed('the rest came out empty');
    // One closed solid, or it is not exported. A weight pocket's closed void is a shell of its own with a negative
    // volume; only the outward shells are solids.
    const parts = solid.decompose();
    const pieceCount = parts.filter((part) => part.getProperties().volume > 0).length;
    parts.forEach((part) => part.delete());
    if (pieceCount !== 1) return failed(`the rest came out as ${pieceCount} separate solids`);
    const mesh = solid.getMesh();
    return {
      state: 'built',
      positions: flatOntoHalf(mesh.vertProperties, mesh.triVerts, plan.frame, mesh.numProp),
      pivot,
      outline: plan.outline.map((p) => ontoHalf(plan.frame, p)),
      vault,
      weights,
    };
  } catch (err) {
    return failed(`the build threw (${err instanceof Error ? err.message : String(err)})${thrownAt(err)}`);
  } finally {
    owned.forEach((m) => m.delete());
  }
}
