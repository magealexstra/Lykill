/**
 * flatEdits.screwBumps.ts -- Bump at Screws: the wall's round bump at each screw.
 *
 * The screw mode is a case shape, not a layout. Both modes choose the screws on the same line: Grow Outline's, the
 * derived outline grown for the bosses (`flatEdits.outlineGrowth.ts`), so a mode switch never moves a screw. Grow
 * Outline then builds the whole case on that grown outline; Bump at Screws keeps the case on the outline the PCB
 * Margin makes, and where a screw stands out of that wall's reach the wall takes a round bump centred on the hole,
 * the hole's own distance from the grown line in radius, so the boss stands in the bump at exactly the inset it
 * would have in Grow's wall. A placed hole (on the same line) is bumped the same way.
 *
 * The bumps are wall steps (`flatEdits.wallSteps.ts`): the same record, applied, keyed and mirrored to the other
 * half the same way, written in the step's own frame (the hole's foot on the step-free outline, moved out by the
 * step's amount along that wall's outward normal), so a PCB step still owed for the same boss adds to it.
 *
 * Plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LoopPoint } from '../../shell/shellEdits';
import { closestOnLoop, distanceToLoop } from './flatEdits.fasteners';
import { insideLoop } from '../../shell/outline2d';
import { WALL_STEP_TOL_MM } from './flatEdits.bossCheck';
import type { WallStep } from './flatEdits.wallSteps';

/** The holes a half bumps the wall for: the faceplate's and the baseplate's, as the steps name them. */
export interface ScrewBumpHoles {
  face: readonly LoopPoint[];
  base: readonly LoopPoint[];
}

/** `p`'s distance from `loop`, positive inside it, negative outside. */
const signedDepthMm = (loop: readonly LoopPoint[], p: LoopPoint): number =>
  (insideLoop(loop, p) ? 1 : -1) * distanceToLoop(loop, p);

/**
 * The bump one hole needs, or null: the hole stands `radiusMm` in from the screw line (`screwOuter`), and the wall the
 * half is built on now (`wallOuter`, its steps applied) holds it less deep than that by more than `WALL_STEP_TOL_MM`.
 * The step is written on the step-free outline (`stepOutline`): its foot there, the outward normal, an amount that
 * brings the bump's centre onto the hole.
 */
function bumpFor(id: string, hole: LoopPoint, screwOuter: readonly LoopPoint[], wallOuter: readonly LoopPoint[], stepOutline: readonly LoopPoint[]): WallStep | null {
  const radiusMm = distanceToLoop(screwOuter, hole);
  if (radiusMm - signedDepthMm(wallOuter, hole) <= WALL_STEP_TOL_MM) return null;
  const foot = closestOnLoop(stepOutline, hole);
  if (foot.d <= 1e-9) return null;
  const inside = insideLoop(stepOutline, hole);
  const sign = inside ? 1 : -1;
  const dirX = (sign * (foot.x - hole.x)) / foot.d;
  const dirY = (sign * (foot.y - hole.y)) / foot.d;
  const amountMm = radiusMm - sign * foot.d;
  if (amountMm <= WALL_STEP_TOL_MM) return null;
  return { id, x: foot.x - dirX * radiusMm, y: foot.y - dirY * radiusMm, dirX, dirY, amountMm, radiusMm };
}

/**
 * The bumps the half still owes its screws: one per hole of `holes` that the wall `wallOuter` does not hold as deep as
 * the screw line `screwOuter` does, none for a hole whose step (`known`, by id) the half already carries.
 */
export function screwBumpSteps(
  holes: ScrewBumpHoles,
  screwOuter: readonly LoopPoint[],
  wallOuter: readonly LoopPoint[],
  stepOutline: readonly LoopPoint[],
  known: readonly WallStep[],
): WallStep[] {
  if (screwOuter.length < 3 || wallOuter.length < 3 || stepOutline.length < 3) return [];
  const ids = new Set(known.map((s) => s.id));
  const ask = (kind: 'face' | 'base', set: readonly LoopPoint[]): WallStep[] => set.flatMap((hole, i) => {
    const id = `${kind}:${i}`;
    if (ids.has(id)) return [];
    const step = bumpFor(id, hole, screwOuter, wallOuter, stepOutline);
    return step ? [step] : [];
  });
  return [...ask('face', holes.face), ...ask('base', holes.base)];
}
