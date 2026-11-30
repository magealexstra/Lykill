/**
 * WristRestVault.ts -- the wrist rest's underside vault: a cutter subtracted from the body from below, a half-ellipse
 * in cross-section across the depth, its floor at the desk, extruded straight along the width.
 *
 * THE WALL round the vault is derived, the same at the sides and the ends: the bump-on pocket's inset from the edges,
 * plus the bump-on cut's width, plus `VAULT_WALL_OVER_POCKET_MM`, so the pockets stand in the wall.
 *
 * THE RUN stops a wall short of each end of the rest. THE WIDTH across the depth is a percentage of its maximum, the
 * shortest depth of the rest less twice the wall; the depth is read over the run and the walls at its ends, the whole
 * width, so the back edge stands a wall off the vault's corners too and the pockets stay in the wall. The arc is
 * centred on the middle of that shortest depth, measured from the user's straight edge, so at 100% it stands a wall
 * off the user's edge and off the back edge where the rest is shallowest. THE HEIGHT is a percentage of its maximum, the lowest point of the rest's
 * finished top over the arc's footprint (the profiles and the edge treatment as the body has them) less
 * `VAULT_SKIN_MIN_MM`, less the facet sag the built top may stand under its height by. Both maxima are read from the
 * rest as it stands, so the vault follows every change of it; where the two percentages give a cutter, it is cut.
 *
 * The figures are published per half (`publishWristRestVaultFigures`) for the card's sliders to read, through
 * `createFiguresChannel`, which the weight pockets' figures use too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';
import type { Manifold, Vec2, Vec3 } from 'manifold-3d';
import type { ManifoldModule } from '../manifold';
import { distanceToLoop } from '../shell/outline2d';
import { FACET_SAG_MM, wristRestEdgeDropMm, wristRestTopMm, type WristRestEdge, type WristRestTop } from './WristRestGeometry';
import type { WristRestPlan } from './WristRestPlan';

/** The thinnest skin the vault leaves under the rest's top, mm. */
export const VAULT_SKIN_MIN_MM = 4;

/** The wall over the bump-on pocket's inset and the bump-on cut's width, mm. */
const VAULT_WALL_OVER_POCKET_MM = 1;

/** How far the cutter reaches under the floor, so it opens the underside cleanly, mm. */
const UNDERCUT_MM = 0.1;

/** The steps the top is read at over the arc's footprint, along the run and across it, mm. */
const X_STEP_MM = 1;
const Y_STEP_MM = 0.5;

/** The wall round the vault from the bump-on pocket's inset from the edges and the bump-on cut's width, mm. */
export const vaultWallMmOf = (pocketInsetMm: number, pocketWidthMm: number): number =>
  pocketInsetMm + pocketWidthMm + VAULT_WALL_OVER_POCKET_MM;

/** The vault as set: its two percentages and the derived wall. */
export interface WristRestVaultSetting {
  widthPct: number;
  heightPct: number;
  wallMm: number;
}

/** The vault's derived figures, mm: the wall, each slider's maximum and its current figure, and where the cutter
 * stands in the plan's frame (its run along X and its centre across the depth, Y). */
export interface WristRestVaultFigures {
  wallMm: number;
  widthMaxMm: number;
  widthMm: number;
  heightMaxMm: number;
  heightMm: number;
  runX0: number;
  runX1: number;
  centreY: number;
}

/** The back edge's lowest Y over `xa`..`xb`: its points inside the span and where its segments cross the span's ends. */
function backEdgeLowestY(backEdge: readonly Vec2[], xa: number, xb: number): number {
  let lowest = Infinity;
  for (const [x, y] of backEdge) if (x >= xa && x <= xb) lowest = Math.min(lowest, y);
  for (let i = 0; i + 1 < backEdge.length; i++) {
    const [px, py] = backEdge[i], [qx, qy] = backEdge[i + 1];
    for (const x of [xa, xb]) {
      if (x > Math.min(px, qx) && x < Math.max(px, qx)) lowest = Math.min(lowest, py + ((qy - py) * (x - px)) / (qx - px));
    }
  }
  return lowest;
}

/** The rest's finished top at its lowest over the plan rectangle `xa`..`xb` by `ya`..`yb`, over the floor, mm: read on
 * a grid with the rectangle's edges and the Cup's middle on it, only at the grid's points `within` accepts (all of
 * them without it). */
export function lowestTopMm(
  plan: WristRestPlan, top: WristRestTop, edge: WristRestEdge, xa: number, xb: number, ya: number, yb: number, within?: (x: number, y: number) => boolean,
): number {
  const steps = (a: number, b: number, step: number): number[] => {
    const n = Math.max(1, Math.ceil((b - a) / step));
    return Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
  };
  const xs = steps(xa, xb, X_STEP_MM);
  const cupX = top.cup ? plan.centreX + top.cup.offsetMm : null;
  if (cupX !== null && cupX > xa && cupX < xb) xs.push(cupX);
  const ys = steps(ya, yb, Y_STEP_MM);
  let lowest = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      if (within && !within(x, y)) continue;
      lowest = Math.min(lowest, wristRestTopMm(top, plan, x, y) - wristRestEdgeDropMm(edge, distanceToLoop(plan.outline, x, y)));
    }
  }
  return lowest;
}

/** The vault's figures on the rest over `plan`, its top `top` less the edge treatment `edge`, at `setting`. */
export function wristRestVaultFiguresOf(plan: WristRestPlan, top: WristRestTop, edge: WristRestEdge, setting: WristRestVaultSetting): WristRestVaultFigures {
  const { wallMm } = setting;
  const runX0 = plan.outline[0][0] + wallMm;
  const runX1 = plan.outline[1][0] - wallMm;
  const shortestDepth = runX1 > runX0 ? backEdgeLowestY(plan.backEdge, runX0 - wallMm, runX1 + wallMm) - plan.userEdgeY : 0;
  const centreY = plan.userEdgeY + shortestDepth / 2;
  const widthMaxMm = Math.max(0, shortestDepth - 2 * wallMm);
  const widthMm = (widthMaxMm * setting.widthPct) / 100;
  const heightMaxMm = runX1 > runX0
    ? Math.max(0, lowestTopMm(plan, top, edge, runX0, runX1, centreY - widthMm / 2, centreY + widthMm / 2) - VAULT_SKIN_MIN_MM - FACET_SAG_MM)
    : 0;
  const heightMm = (heightMaxMm * setting.heightPct) / 100;
  return { wallMm, widthMaxMm, widthMm, heightMaxMm, heightMm, runX0, runX1, centreY };
}

/**
 * The vault's cutter for a rest standing on `floorZ`, in the plan's frame, a Manifold the caller owns; `null` where
 * the figures give no cutter (no width, no height or no run). The half-ellipse is set at as many points as hold its
 * chords within the facet sag.
 */
export function buildWristRestVaultCutter(mf: ManifoldModule, floorZ: number, figures: WristRestVaultFigures): Manifold | null {
  const { widthMm, heightMm, runX0, runX1, centreY } = figures;
  if (!(widthMm > 0) || !(heightMm > 0) || !(runX1 > runX0)) return null;
  const a = widthMm / 2;
  const halfStep = Math.acos(Math.max(-1, 1 - FACET_SAG_MM / Math.max(a, heightMm)));
  const n = Math.max(2, Math.ceil(Math.PI / (2 * halfStep)));
  const section: Vec2[] = [[centreY - a, floorZ - UNDERCUT_MM]];
  for (let k = 0; k <= n; k++) {
    const t = Math.PI - (Math.PI * k) / n;
    section.push([centreY + a * Math.cos(t), floorZ + heightMm * Math.sin(t)]);
  }
  section.push([centreY + a, floorZ - UNDERCUT_MM]);
  const points: Vec3[] = [runX0, runX1].flatMap((x) => section.map(([y, z]): Vec3 => [x, y, z]));
  const cutter = mf.Manifold.hull(points);
  if (cutter.isEmpty()) {
    cutter.delete();
    return null;
  }
  return cutter;
}

/** A per-half store of figures a rest published, for a component to follow. */
export function createFiguresChannel<T>(): {
  publish: (side: 'left' | 'right', figures: T | null) => void;
  read: (side: 'left' | 'right') => T | null;
  use: (side: 'left' | 'right') => T | null;
} {
  const published = new Map<'left' | 'right', T>();
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const read = (side: 'left' | 'right'): T | null => published.get(side) ?? null;
  return {
    publish: (side, figures) => {
      if (figures === null && !published.has(side)) return;
      if (figures === null) published.delete(side); else published.set(side, figures);
      listeners.forEach((l) => l());
    },
    read,
    use: (side) => useSyncExternalStore(subscribe, () => read(side)),
  };
}

const vaultChannel = createFiguresChannel<WristRestVaultFigures>();

/** Publishes a half's vault figures for the card, or clears them. */
export const publishWristRestVaultFigures = vaultChannel.publish;

/** A half's vault figures as last published, for a component: `null` while that half's rest has no vault built. */
export const useWristRestVaultFigures = vaultChannel.use;
