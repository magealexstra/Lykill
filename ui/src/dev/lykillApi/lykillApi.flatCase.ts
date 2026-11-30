/**
 * lykillApi.flatCase -- the flat case's solids as the viewport holds them, per half, in the half's own frame (mm).
 * Reads only.
 *
 *   flatCase [left|right]   per half: the engine and stage shown; each body the export is bound to (the switch plate,
 *                           the walls, the baseplate) with its vertex count and its bounds, and the bounds of its top
 *                           and bottom 0.5 mm bands (a body never bound says so); the published loops (the plate's
 *                           outer, the plate built round the bosses, the wall's bottom outer, each edited and derived)
 *                           with their plan bounds; how far the wall's bottom loop stands from the plate's outer loop
 *                           (least, most, and where the most is); each faceplate and baseplate screw with its
 *                           distance to the plate's outer edge and to the wall's bottom edge; the raise, the lowest z,
 *                           the case failures; and the case fields of the keyboard store that the flat build reads
 *
 * The bodies are the exact geometries the renderer draws (`shellExport.gate`'s bindings), so a body missing here is a
 * body the half did not build or bind.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { getDisplayedCaseComponent, getPlateBinding, wallsAreCurrent } from '@/components/viewport/shell/shellExport/shellExport.gate';
import type { LoopPoint } from '@/components/viewport/shell/shellEdits/shellEdits.types';
import type { CommandOutcome } from './lykillApi.types';

type Side = 'left' | 'right';

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** The case fields the flat build reads, as the keyboard store holds them; a field the store does not hold is left out. */
const CASE_FIELDS = [
  'underPcbClearanceMm', 'minCavityHeightMm', 'pcbToleranceMarginMm', 'plateRimMm', 'wallThicknessMm',
  'baseplateThicknessMm', 'draftAngle', 'draftAngleDeg', 'plateZDelta', 'flangeEnabled',
] as const;

type Vec3 = [number, number, number];

interface Box { min: Vec3; max: Vec3; size: Vec3 }

function boxOf(points: Iterable<Vec3>): Box | null {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let any = false;
  for (const p of points) {
    any = true;
    for (let i = 0; i < 3; i += 1) {
      if (p[i] < min[i]) min[i] = p[i];
      if (p[i] > max[i]) max[i] = p[i];
    }
  }
  if (!any) return null;
  return {
    min: [r2(min[0]), r2(min[1]), r2(min[2])],
    max: [r2(max[0]), r2(max[1]), r2(max[2])],
    size: [r2(max[0] - min[0]), r2(max[1] - min[1]), r2(max[2] - min[2])],
  };
}

function verticesOf(geometry: THREE.BufferGeometry): Vec3[] {
  const pos = geometry.getAttribute('position');
  if (!pos) return [];
  const out: Vec3[] = [];
  for (let i = 0; i < pos.count; i += 1) out.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
  return out;
}

/** A body's vertex count, its bounds, and the bounds of its top and bottom 0.5 mm bands. */
function bodyOf(geometry: THREE.BufferGeometry | undefined | null): Record<string, unknown> {
  if (!geometry) return { bound: false };
  const vertices = verticesOf(geometry);
  const all = boxOf(vertices);
  if (!all) return { bound: true, vertices: 0 };
  const topZ = all.max[2] - 0.5;
  const botZ = all.min[2] + 0.5;
  return {
    bound: true, vertices: vertices.length, bounds: all,
    topBand: boxOf(vertices.filter((p) => p[2] >= topZ)),
    bottomBand: boxOf(vertices.filter((p) => p[2] <= botZ)),
  };
}

function planBox(loop: readonly LoopPoint[] | null | undefined): object | null {
  if (!loop || loop.length === 0) return null;
  const b = boxOf(loop.map((p): Vec3 => [p.x, p.y, 0]));
  return b ? { points: loop.length, min: [b.min[0], b.min[1]], max: [b.max[0], b.max[1]], size: [b.size[0], b.size[1]] } : null;
}

/** The distance from a point to a closed loop's edges. */
function toLoopMm(p: LoopPoint, loop: readonly LoopPoint[]): number {
  let best = Infinity;
  for (let i = 0; i < loop.length; i += 1) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}

/** How far each point of one loop stands from another: least, most, and the point at the most. */
function loopApart(from: readonly LoopPoint[] | null | undefined, to: readonly LoopPoint[] | null | undefined): object | null {
  if (!from || !to || from.length === 0 || to.length < 2) return null;
  let least = Infinity;
  let most = -Infinity;
  let at: LoopPoint = from[0];
  for (const p of from) {
    const d = toLoopMm(p, to);
    if (d < least) least = d;
    if (d > most) {
      most = d;
      at = p;
    }
  }
  return { leastMm: r2(least), mostMm: r2(most), mostAt: [r2(at.x), r2(at.y)] };
}

function halfNow(side: Side): object {
  const g = useGeometryStore.getState();
  const left = side === 'left';
  const plateOutline = left ? g.plateOutlineLeft : g.plateOutlineRight;
  const plateBuilt = left ? g.plateBuiltOuterLeft : g.plateBuiltOuterRight;
  const wallBottom = left ? g.wallBottomOutlineLeft : g.wallBottomOutlineRight;
  const layout = left ? g.fastenerLayoutLeft : g.fastenerLayoutRight;
  const shown = left ? g.caseShownLeft : g.caseShownRight;
  const plateEdge = plateOutline?.outer ?? null;
  const wallEdge = wallBottom?.outer ?? null;
  const screw = (h: LoopPoint) => ({
    x: r2(h.x), y: r2(h.y),
    toPlateEdgeMm: plateEdge && plateEdge.length > 1 ? r2(toLoopMm(h, plateEdge)) : null,
    toWallBottomEdgeMm: wallEdge && wallEdge.length > 1 ? r2(toLoopMm(h, wallEdge)) : null,
  });
  const faceplateHoles: readonly LoopPoint[] = layout?.anchors ?? [];
  return {
    engine: left ? g.halfEngineLeft : g.halfEngineRight,
    shown: shown ? { engine: shown.engine, stage: shown.stage, building: shown.building, failed: shown.failed } : null,
    bodies: {
      plate: bodyOf(getPlateBinding(side)?.geometry),
      walls: { ...bodyOf(getDisplayedCaseComponent(side, 'case_walls')), current: wallsAreCurrent(side) },
      baseplate: bodyOf(getDisplayedCaseComponent(side, 'bottom_plate')),
    },
    loops: {
      plateOuter: planBox(plateOutline?.outer), plateDerived: planBox(plateOutline?.derived),
      plateBuiltRoundBosses: planBox(plateBuilt),
      wallBottomOuter: planBox(wallBottom?.outer), wallBottomDerived: planBox(wallBottom?.derived),
    },
    wallBottomFromPlate: loopApart(wallEdge, plateEdge),
    plateFromWallBottom: loopApart(plateEdge, wallEdge),
    screws: {
      insetMm: layout ? r2(layout.insetMm) : null,
      baseplateInsetMm: layout ? r2(layout.baseplateInsetMm) : null,
      bossDiameterMm: layout ? r2(layout.bossDiameterMm) : null,
      faceplate: faceplateHoles.map(screw),
      baseplate: (layout?.baseplate ?? []).map(screw),
    },
    wallRaiseMm: r2(left ? g.wallRaiseMmLeft : g.wallRaiseMmRight),
    wallRaiseNeedMm: r2(left ? g.wallRaiseNeedMmLeft : g.wallRaiseNeedMmRight),
    caseLowestZ: left ? g.caseLowestZLeft : g.caseLowestZRight,
    caseFailures: (left ? g.caseFailuresLeft : g.caseFailuresRight).map((f) => ({ kind: f.kind, message: f.message })),
  };
}

function flatCaseNow(args: string[]): CommandOutcome {
  if (args.length > 1 || (args.length === 1 && args[0] !== 'left' && args[0] !== 'right')) {
    return { error: 'flatCase takes nothing, left or right' };
  }
  const k = useKeyboardStore.getState() as unknown as Record<string, unknown>;
  const fields: Record<string, unknown> = {};
  for (const f of CASE_FIELDS) if (f in k) fields[f] = k[f];
  const sides: Side[] = args.length === 1 ? [args[0] as Side] : ['left', 'right'];
  return { fields, ...Object.fromEntries(sides.map((s) => [s, halfNow(s)])) };
}

export const FLAT_CASE_COMMANDS: Record<string, (args: string[]) => CommandOutcome> = {
  flatCase: (args) => flatCaseNow(args),
};
