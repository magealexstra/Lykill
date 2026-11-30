/**
 * flatEdits.wallSteps.ts -- the wall's local step outward where a boss has no room off the PCB.
 *
 * In Bump at Screws a boss that no slide along its line clears of the PCB (`flatEdits.pcbClearance.ts`) steps the
 * wall: the plate outline (which the plate and the walls are built from) takes a round bump centred on the hole's
 * place moved out by what it lacks, the hole's own inset in radius, so the hole follows the wall out to exactly
 * its inset; the bump is filleted into the outline. The PCB outline is never notched and a boss never shrinks, so
 * an off-the-shelf PCB fits. The steps are the half's own, worked out round its own holes. Bump at Screws' round bump at each screw is a step of the same record (`flatEdits.screwBumps.ts`).
 *
 * Plan-space geometry; the 2D booleans are manifold's (`CrossSection`), every handle deleted here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LoopPoint } from '../../shell/shellEdits';
import type { CrossSection, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { disposeAll, normalizeCcw, signedArea, toPolygons } from '../../shell/outline2d';
import { BOSS_BOX_MM } from '../../shell/shellScrews';
import { closestOnLoop } from './flatEdits.fasteners';

/** The radius of the concave fillet where a step's bump meets the outline, mm: over the draft's
 * widening of the wall's bottom loop (under 1 mm), so that loop's offset never folds there. */
const WALL_STEP_FILLET_MM = 3;

/** Segments per 360 degrees of a step's bump and its fillets. */
const WALL_STEP_SEGMENTS = 96;

/**
 * One local step of the wall outward, for one hole (`id`: `face:i` / `base:i`): the hole at `(x, y)`
 * moves `amountMm` along the unit direction `(dirX, dirY)` (toward its nearest point of the outline),
 * and the outline takes a bump of `radiusMm` round that new place (the hole's distance from the outline,
 * so the hole keeps it). A later reading that finds the hole still short adds to the same step.
 */
export interface WallStep {
  id: string;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  amountMm: number;
  radiusMm: number;
}

/** The step a hole reaching `reachMm` into the PCB needs: out by the reach and the clearance, toward
 * its nearest point of `outline`, the bump its distance from that outline in radius. */
export function wallStepFor(id: string, hole: LoopPoint, outline: readonly LoopPoint[], reachMm: number): WallStep {
  const foot = closestOnLoop(outline, hole);
  const d = foot.d > 1e-9 ? foot.d : 1;
  return {
    id,
    x: hole.x,
    y: hole.y,
    dirX: (foot.x - hole.x) / d,
    dirY: (foot.y - hole.y) / d,
    amountMm: reachMm + BOSS_BOX_MM.side,
    radiusMm: foot.d,
  };
}

/** `next` added to `prev`: a step for a hole already stepped adds its amount along the first reading's
 * direction; a new hole's step is appended. */
export function mergeWallSteps(prev: readonly WallStep[], next: readonly WallStep[]): WallStep[] {
  const out = prev.map((s) => ({ ...s }));
  for (const s of next) {
    const same = out.find((q) => q.id === s.id);
    if (same) same.amountMm += s.amountMm;
    else out.push({ ...s });
  }
  return out;
}

/** A string that changes when any step does: part of the stepped outline's derivation key. */
export const wallStepsSignature = (steps: readonly WallStep[]): string =>
  steps.map((s) => `${s.id}@${s.x.toFixed(3)},${s.y.toFixed(3)}>${s.dirX.toFixed(4)},${s.dirY.toFixed(4)}+${s.amountMm.toFixed(3)}r${s.radiusMm.toFixed(2)}`).join(';');

/** The outline with its steps applied, and why they were not when the union gave no polygon (`null` otherwise). */
export interface SteppedOutline {
  loop: LoopPoint[];
  failure: string | null;
}

/**
 * The outline with its steps: the outline united with each step's bump (a disc of the step's radius
 * round the hole's new place), and the concave corners where a bump meets the outline filleted at
 * `WALL_STEP_FILLET_MM` (a closing, kept only within reach of the bumps, so the outline's own corners
 * elsewhere are untouched). The loop comes back CCW, starting at its point nearest the outline's first,
 * so edits measured round the loop keep their places. No steps: the same array. When the union gives no polygon the
 * steps are not applied: the outline comes back as given with a `failure` line for the collisions bar.
 */
export function applyWallSteps(mf: ManifoldToplevel, outer: readonly LoopPoint[], steps: readonly WallStep[]): SteppedOutline {
  const live = steps.filter((s) => s.amountMm > 1e-9);
  if (live.length === 0 || outer.length < 3) return { loop: outer as LoopPoint[], failure: null };
  const handles: CrossSection[] = [];
  const keep = <T extends CrossSection>(cs: T): T => {
    handles.push(cs);
    return cs;
  };
  try {
    const base = keep(new mf.CrossSection([normalizeCcw(outer.map((p) => [p.x, p.y] as Vec2))], 'Positive'));
    const discs = live.map((s) => keep(keep(mf.CrossSection.circle(s.radiusMm, WALL_STEP_SEGMENTS)).translate([s.x + s.dirX * s.amountMm, s.y + s.dirY * s.amountMm])));
    const bumps = discs.reduce((all, disc) => keep(all.add(disc)));
    const joined = keep(base.add(bumps));
    const closed = keep(keep(joined.offset(WALL_STEP_FILLET_MM, 'Round', 2, WALL_STEP_SEGMENTS)).offset(-WALL_STEP_FILLET_MM, 'Round', 2, WALL_STEP_SEGMENTS));
    const near = keep(bumps.offset(2 * WALL_STEP_FILLET_MM, 'Round', 2, WALL_STEP_SEGMENTS));
    const stepped = keep(keep(joined.add(keep(closed.intersect(near)))).simplify(0.005));
    const loops = toPolygons(stepped);
    if (loops.length === 0) {
      return {
        loop: outer as LoopPoint[],
        failure: `the wall steps are not applied: the outline united with their bumps gave no polygon; the wall builds on the outline without them`,
      };
    }
    const loop = normalizeCcw(loops.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a)));
    const first = outer[0];
    let start = 0;
    loop.forEach((p, i) => {
      if (Math.hypot(p[0] - first.x, p[1] - first.y) < Math.hypot(loop[start][0] - first.x, loop[start][1] - first.y)) start = i;
    });
    return { loop: [...loop.slice(start), ...loop.slice(0, start)].map(([x, y]) => ({ x, y })), failure: null };
  } finally {
    disposeAll(...handles);
  }
}
