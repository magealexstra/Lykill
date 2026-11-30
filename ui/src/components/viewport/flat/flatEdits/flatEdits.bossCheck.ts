/**
 * flatEdits.bossCheck.ts -- the bosses a half does not build, and the wall steps still owed.
 *
 * `checkHalfBosses` reads a half's placed bosses against the two rules that remove a boss: the wall
 * (`flatEdits.bossFit.ts`) and the PCB's clearance (`flatEdits.pcbClearance.ts`), and asks the wall for a
 * step (`flatEdits.wallSteps.ts`) where a boss is short of the PCB's clearance and the last step brought it closer.
 * The side builder's pre-build read applies the steps to the outline in plan and reads the bosses again, before any
 * wall is built.
 *
 * With a rendered PCB every boss's own disc (the boss's outer radius round its axis) keeps
 * `BOSS_BOX_MM.side` off the PCB's outline in plan, at any height, so a baseplate boss standing wholly
 * under the PCB does not sit under its edge.
 *   - Bump at Screws: the steps answer it, a round bump of the plate outline at each boss that needs it.
 *   - Grow Outline: no step at all. The PCB's need is part of the outline's one even growth
 *     (`flatEdits.outlineGrowth.ts`, `outlineGrowthNeedFor`), so the wall stays one smooth loop; what the capped
 *     growth leaves short is named (plan) or skipped (in the slab).
 *
 * Plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LoopPoint } from '../../shell/shellEdits';
import { readBossOnWall, readHiddenRunOnWall, type BossColumnSpec, type BossWallModel } from './flatEdits.bossFit';
import type { HiddenScrewRun } from './flatEdits.hiddenScrews';
import { OUTLINE_GROWTH_MAX_MM } from './flatEdits.outlineGrowth';
import { clearanceReadsShort } from '../../validation/clearanceReading';
import { BOSS_BOX_MM } from '../../shell/shellScrews';
import { bossPcbReachMm, bossPlanPcbReachMm, bossWebRing, isClearOfPcb, type PcbKeepOut } from './flatEdits.pcbClearance';
import { wallStepFor, type WallStep } from './flatEdits.wallSteps';

/** The wall steps' tolerance, mm: a boss within it of `BOSS_BOX_MM.side` asks no step, and a reading that brings no
 * boss closer to the clearance by more than it ends the steps. Far under a 0.4 mm nozzle. */
export const WALL_STEP_TOL_MM = 0.01;

/** One half's bosses as built so far, and what the checks read them against. */
export interface HalfBossCheckInput {
  faceplate: readonly LoopPoint[];
  baseplate: readonly LoopPoint[];
  /** The baseplate holes the fit found no place for. */
  baseplateUnfit: readonly number[];
  wall: BossWallModel;
  faceColumn: BossColumnSpec;
  baseColumn: BossColumnSpec;
  pcb: PcbKeepOut | null;
  /** The PCB outlines every boss's plan disc (`bossRadiusMm`) keeps `BOSS_BOX_MM.side` off, at any
   * height (the outlines the flat outline is derived around). Given only where a PCB is rendered: a hand-wired
   * board's outline is made up, and no boss can reach into a PCB that is not there. Never a skip. In Bump at
   * Screws it steps the wall; in Grow Outline (`growOutline`) the outline already grew for it
   * (`flatEdits.outlineGrowth.ts`) and nothing steps, so a boss still short is one the capped growth could not
   * clear, and it is named. */
  planPcb: { outlines: ReadonlyArray<readonly LoopPoint[]>; bossRadiusMm: number; growOutline: boolean } | null;
  /** The outline the steps are applied to: the plate outline before any step. */
  stepOutline: readonly LoopPoint[];
  /** With hidden screws, each faceplate screw's run (`readHiddenRunOnWall`) is what the wall is read for, in
   * place of the faceplate boss's column. */
  faceRun: HiddenScrewRun | null;
  /** False with no way to step (no WASM module, or Grow Outline): a boss in the PCB is then skipped. */
  mayStep: boolean;
  /** Each stepped boss's least shortfall of the clearance on the readings so far (by step id); empty on a first. */
  shortMm: Readonly<Record<string, number>>;
}

/** What the checks decide: the steps still owed and the shortfalls with them (no steps when `mayStep` is false or
 * the last reading gained nothing), the bosses not built (with their holes), and a line for each of them and for each boss
 * built short of the clearance because no step or growth brought it closer. The lines name the screw and its place,
 * not the half, for the collisions bar. */
export interface HalfBossCheck {
  steps: WallStep[];
  shortMm: Record<string, number>;
  skipFaceplate: number[];
  skipBaseplate: number[];
  /** One line per boss not built. */
  skipped: string[];
  /** One line per boss built short of the PCB's clearance. */
  stuck: string[];
}

const placeLabel = (p: LoopPoint): string => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`;

/**
 * The half's bosses against the two rules that remove a boss:
 *   - a boss with no place that keeps the wall (a stored edit, or a re-derived outline under it, can still
 *     ask for one) is skipped with its hole and named, never built floating or through
 *     the wall;
 *   - a boss more than `WALL_STEP_TOL_MM` short of the PCB's clearance gets a wall step (`wallStepFor`, a
 *     user-placed hole as a default one) on its first short reading and on every reading its last step brought it
 *     closer by more than that. A reading where no short boss gained ends the steps (a step pushes along the wall's
 *     normal, not away from the PCB, so a boss can stall): one still in the PCB's outline is skipped and named, so
 *     the PCB is never notched; one off it is built and named with its clearance (`stuck`).
 * Steps come first: a step moves the wall and its bosses, so nothing is skipped on a reading that still
 * steps; the skips are read on the wall the half is built with.
 */
export function checkHalfBosses(input: HalfBossCheckInput): HalfBossCheck {
  const asked: WallStep[] = [];
  const skipFaceplate: number[] = [];
  const skipBaseplate: number[] = [];
  const skipped: string[] = [];
  const stuck: string[] = [];
  const pcb = input.pcb;
  const webRing = pcb && input.baseColumn.flare ? bossWebRing(input.wall) : null;
  const faceReach = input.faceplate.map((f) => (pcb ? bossPcbReachMm(f, input.faceColumn, pcb) : -Infinity));
  const baseReach = input.baseplate.map((b) => (pcb ? bossPcbReachMm(b, input.baseColumn, pcb, webRing) : -Infinity));
  // A step answers the larger of the two reaches, the slab's (3D) and the plan disc's.
  const plan = input.planPcb;
  const planReach = (p: LoopPoint): number => (plan ? bossPlanPcbReachMm(p, plan.bossRadiusMm, plan.outlines) : -Infinity);
  const stepReach = (p: LoopPoint, reach3d: number): number => (plan && !plan.growOutline ? Math.max(reach3d, planReach(p)) : reach3d);
  // A step's amount is the boss's shortfall: its reach and the clearance.
  const prior = input.shortMm;
  if (input.mayStep) {
    input.faceplate.forEach((f, i) => {
      const reach = stepReach(f, faceReach[i]);
      if (!isClearOfPcb(reach - WALL_STEP_TOL_MM)) asked.push(wallStepFor(`face:${i}`, f, input.stepOutline, reach));
    });
    input.baseplate.forEach((b, i) => {
      const reach = stepReach(b, baseReach[i]);
      if (!isClearOfPcb(reach - WALL_STEP_TOL_MM)) asked.push(wallStepFor(`base:${i}`, b, input.stepOutline, reach));
    });
    const steps = asked.filter((s) => !(s.id in prior) || prior[s.id] - s.amountMm > WALL_STEP_TOL_MM);
    if (steps.length > 0) {
      const shortMm = { ...prior };
      for (const s of steps) shortMm[s.id] = s.amountMm;
      return { steps, shortMm, skipFaceplate, skipBaseplate, skipped, stuck };
    }
  }
  input.faceplate.forEach((f, i) => {
    // A hidden screw's stadium reaches the wall by construction; what it needs of the wall is its run, straight
    // up from the open bottom.
    const run = input.faceRun ? readHiddenRunOnWall(f, input.wall, input.faceRun) : null;
    if (run && !run.ok) {
      skipFaceplate.push(i);
      skipped.push(`faceplate screw ${i + 1} at ${placeLabel(f)} skipped -- the wall stands ${(-run.clearanceMm).toFixed(2)} mm into its screw's run from the open bottom`);
    } else if (!run && !readBossOnWall(f, input.wall, input.faceColumn).ok) {
      skipFaceplate.push(i);
      skipped.push(`faceplate screw ${i + 1} at ${placeLabel(f)} skipped -- no place keeps its boss in the wall`);
    } else if (faceReach[i] > 1e-6) {
      skipFaceplate.push(i);
      skipped.push(`faceplate screw ${i + 1} at ${placeLabel(f)} skipped -- its boss would cut ${faceReach[i].toFixed(2)} mm into the PCB`);
    }
  });
  input.baseplate.forEach((b, i) => {
    if (input.baseplateUnfit.includes(i)) {
      skipBaseplate.push(i);
      skipped.push(`baseplate screw ${i + 1} at ${placeLabel(b)} skipped -- no place keeps its boss in the wall`);
    } else if (baseReach[i] > 1e-6) {
      skipBaseplate.push(i);
      skipped.push(`baseplate screw ${i + 1} at ${placeLabel(b)} skipped -- its boss would cut ${baseReach[i].toFixed(2)} mm into the PCB`);
    }
  });
  // Grow Outline: a boss the capped growth left short of the PCB's clearance in plan is built and named.
  if (plan?.growOutline) {
    const short = (kind: string, holes: readonly LoopPoint[], omitted: readonly number[]) => holes.forEach((p, i) => {
      const reach = planReach(p);
      // Named by the reading: the boss's gap off the PCB read to 0.1 mm against the box side (the growth itself steers exact).
      if (!omitted.includes(i) && clearanceReadsShort(-reach, BOSS_BOX_MM.side)) {
        stuck.push(`${kind} screw ${i + 1} at ${placeLabel(p)} stands ${(-reach).toFixed(2)} mm off the PCB -- no outline growth up to ${OUTLINE_GROWTH_MAX_MM} mm clears it`);
      }
    });
    short('faceplate', input.faceplate, skipFaceplate);
    short('baseplate', input.baseplate, skipBaseplate);
  }
  // The bosses the steps could bring no closer, built short of the clearance.
  for (const s of asked) {
    const [kind, n] = s.id.split(':');
    const i = Number(n);
    if ((kind === 'face' ? skipFaceplate : skipBaseplate).includes(i)) continue;
    const hole = kind === 'face' ? input.faceplate[i] : input.baseplate[i];
    const clearMm = BOSS_BOX_MM.side - s.amountMm;
    const stands = clearMm >= 0 ? `stands ${clearMm.toFixed(2)} mm off the PCB` : `reaches ${(-clearMm).toFixed(2)} mm into the PCB's outline`;
    stuck.push(`${kind === 'face' ? 'faceplate' : 'baseplate'} screw ${i + 1} at ${placeLabel(hole)} ${stands}, short of ${BOSS_BOX_MM.side.toFixed(1)} mm: no wall step brings it closer`);
  }
  return { steps: [], shortMm: { ...prior }, skipFaceplate, skipBaseplate, skipped, stuck };
}
