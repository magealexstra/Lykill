/**
 * flatEdits.pcbClearance.ts -- how far a flat wall boss reaches into the PCB's outline, and the slide along
 * its line that clears it.
 *
 * The rule: a boss (faceplate or baseplate) whose silhouette, at the heights of the PCB's slab, would reach
 * into the PCB's outline in plan first slides along its own line (the line its holes sit on) to the
 * nearest place its box's side (`BOSS_BOX_MM.side`) clear of it, within `PCB_SLIDE_MAX_MM`, keeping every other
 * rule of that line (sockets, the screw spacing, its twin). Where no such place is within reach, in Bump at Screws
 * the wall steps outward (`flatEdits.wallSteps.ts`, decided by `flatEdits.bossCheck.ts`); in Grow Outline the
 * outline's one even growth answers it (`flatEdits.outlineGrowth.ts`). The PCB outline is never notched and a boss
 * never shrinks, so an off-the-shelf PCB fits.
 *
 * The silhouette is the boss as the builder makes it, not its column alone (a boss can stand 1.0 mm clear on
 * its column while its cap stands against the PCB's edge): column, 45-degree cap, and over the ledge the web
 * (`bossPartsAt`); the ridge is plain round a boss, no pad stands about it. The plan reach (`bossPlanPcbReachMm`)
 * is the boss's own disc round its axis at any height: a baseplate boss standing wholly under the PCB
 * must not sit under its edge.
 *
 * Plan-space geometry only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LoopPoint } from '../../shell/shellEdits';
import { offsetRingUnfolded } from '../../enclosure/baseplatePolygonUtils';
import type { BossColumnSpec, BossWallModel } from './flatEdits.bossFit';
import { distanceToLoop, type LoopArcs } from './flatEdits.fasteners';
import { insideLoop } from '../../shell/outline2d';
import { nearestOnLoop } from './flatEdits.outlineGrowth';
import { BOSS_BOX_MM } from '../../shell/shellScrews';

/** How far along its line a boss slides looking for a place clear of the PCB, each way, mm (the reach
 * of the baseplate fit's own walk, `flatEdits.baseplateFit.ts`). */
const PCB_SLIDE_MAX_MM = 8;

/** The step a slide walks, mm. */
const PCB_SLIDE_STEP_MM = 0.1;

/** The PCB a boss keeps clear of: its outlines in plan (the half's own, and on a split board the other
 * half's mirrored, so the left's slides and steps suit the right and the halves stay mirrors) and its
 * slab's faces. */
export interface PcbKeepOut {
  outlines: ReadonlyArray<readonly LoopPoint[]>;
  topZ: number;
  undersideZ: number;
}

/** What of a boss, in plan, stands at one height. `alongMm` null: a disc on the boss's axis; a number: what is swept
 * from that far along the straight line to the wall (the nearest point of the wall's inner face at the foot)
 * out to the wall, `radiusMm` either side of the line. */
interface BossPart {
  radiusMm: number;
  alongMm: number | null;
}

/** The sizes the silhouette is read from: a column and what it carries. */
export type BossSilhouetteSpec = Pick<BossColumnSpec, 'openZ' | 'dir' | 'heightMm' | 'radiusMm' | 'tanDraft' | 'flare'>;

const SILHOUETTE_EPS_MM = 1e-9;

/** The column's top radius: the boss's widest, where the cap starts and the web is as wide as. */
const topRadiusMm = (c: BossSilhouetteSpec): number => c.radiusMm + c.heightMm * c.tanDraft;

/**
 * The parts of a boss standing at height `z`, each as the builder makes it (`enclosure/wallBossGenerator/` and
 * `sculpted/sculptedWalls/sculptedWalls.ridge.ts` are the source of every number):
 *   - the drafted column, `radiusMm` widening by `tanDraft` per mm from its opening face, over its `heightMm`;
 *   - a baseplate boss (`dir` +1), over the column's top: the 45-degree cap to a point on its axis, from the top
 *     radius (`buildWallBossGeometry`), clipped flat at `flare.capCeilingZ`;
 *   - with a flare, the web over the alignment ledge: as wide as the column's top, from the ridge to the column's
 *     top, then, over it, the 45-degree face out from the top edge to the wall, so at `z` over the top it stands
 *     from `top + (z - top)` along the line on (`baseplateBossWebs`).
 * A faceplate boss (`dir` -1) is its column: its support runs to the wall, away from the PCB.
 */
function bossPartsAt(c: BossSilhouetteSpec, z: number): BossPart[] {
  const parts: BossPart[] = [];
  const h = (z - c.openZ) * c.dir;
  const top = topRadiusMm(c);
  if (h >= -SILHOUETTE_EPS_MM && h <= c.heightMm + SILHOUETTE_EPS_MM) parts.push({ radiusMm: c.radiusMm + Math.max(0, h) * c.tanDraft, alongMm: null });
  if (c.dir !== 1) return parts;
  const flare = c.flare;
  const over = h - c.heightMm;
  if (over >= -SILHOUETTE_EPS_MM && over <= top + SILHOUETTE_EPS_MM && (!flare || z <= flare.capCeilingZ + SILHOUETTE_EPS_MM)) {
    parts.push({ radiusMm: top - Math.max(0, over), alongMm: null });
  }
  if (!flare) return parts;
  if (h >= -SILHOUETTE_EPS_MM && h <= c.heightMm + SILHOUETTE_EPS_MM) parts.push({ radiusMm: top, alongMm: 0 });
  else if (over > 0) parts.push({ radiusMm: top, alongMm: top + over });
  return parts;
}

/** The heights where a boss's parts change their slope or start or stop: the silhouette's widest over a band is at
 * one of these or at the band's own edges. */
function bossPartBreaksZ(c: BossSilhouetteSpec): number[] {
  const zs = [c.openZ, c.openZ + c.dir * c.heightMm];
  if (c.dir === 1) {
    zs.push(c.openZ + c.heightMm + topRadiusMm(c));
    if (c.flare) zs.push(c.flare.capCeilingZ);
  }
  return zs;
}

/** The heights to read a boss at over the band `lo` to `hi`: its edges and every break between them. */
const bandHeights = (c: BossSilhouetteSpec, lo: number, hi: number): number[] =>
  [lo, hi, ...bossPartBreaksZ(c).filter((z) => z > lo && z < hi)];

/**
 * The widest disc round a boss's axis anywhere over the band `lo` to `hi` (mm; `-Infinity` when no part of the boss
 * stands in it): what the PCB Margin's analytic floor reads (`flatEdits.caseStack.ts`), the same parts the reach
 * measures. What is swept toward the wall from its own start further along the line is left out: it stands on the
 * wall's side of the boss, away from the PCB, on a straight wall.
 */
export function bossWidestDiscMm(c: BossSilhouetteSpec, lo: number, hi: number): number {
  let widest = -Infinity;
  for (const z of bandHeights(c, lo, hi)) {
    for (const part of bossPartsAt(c, z)) {
      if (part.alongMm === null || part.alongMm === 0) widest = Math.max(widest, part.radiusMm);
    }
  }
  return widest;
}

/** A wall's inner face at its foot, in plan: the bottom loop inset by the wall, as the loft builds it
 * (`useEnclosureGeometries.sidewallLoft.ts` `flatInnerFootRing`); where the web finds its wall. */
export function bossWebRing(wall: BossWallModel): LoopPoint[] {
  return offsetRingUnfolded(wall.bottom.map((p) => new THREE.Vector2(p.x, p.y)), -wall.wallThicknessMm).map((v) => ({ x: v.x, y: v.y }));
}

/** Samples along a swept part's line, mm apart at most. */
const REACH_SAMPLE_MM = 0.25;

/** Signed distance from `p` to the PCB region of `outline`: positive outside, negative inside. */
const signedDistanceMm = (outline: readonly LoopPoint[], p: LoopPoint): number =>
  (insideLoop(outline, p) ? -1 : 1) * distanceToLoop(outline, p);

/**
 * How far a boss reaches past the PCB outlines' edges, mm (positive: into one), over the PCB slab's heights
 * (`PcbKeepOut.undersideZ` to `topZ`): the widest of everything the builder stands there (`bossPartsAt`: column, cap,
 * web), not the column alone. A disc round the axis reaches `radius - distance from the axis to the outline`
 * (signed); a part swept toward the wall (the web, the boss's width across, as the outline growth's
 * capsule reads it, `flatEdits.outlineGrowth.ts`) reaches `radius` less the least signed distance from its line, sampled
 * every `REACH_SAMPLE_MM`, to the outline. The line runs from the axis (or from where the part starts along it) to the
 * nearest point of `webRing`, the wall's inner face at the foot (`bossWebRing`); with no ring a swept part is read as
 * its disc. `-Infinity` when no part of the boss stands at the slab's heights (a baseplate boss whose top and cap
 * stand under the PCB's underside).
 */
export function bossPcbReachMm(c: LoopPoint, column: BossSilhouetteSpec, pcb: PcbKeepOut, webRing?: readonly LoopPoint[] | null): number {
  const lo = pcb.undersideZ;
  const hi = pcb.topZ;
  if (hi < lo - 1e-9) return -Infinity;
  const parts = bandHeights(column, lo, hi).flatMap((z) => (z >= lo - 1e-9 && z <= hi + 1e-9 ? bossPartsAt(column, z) : []));
  if (parts.length === 0) return -Infinity;
  const end = webRing && webRing.length >= 3 && parts.some((p) => p.alongMm !== null) ? nearestOnLoop(webRing, c) : null;
  const toWall = end ? Math.hypot(end.x - c.x, end.y - c.y) : 0;
  let reach = -Infinity;
  for (const outline of pcb.outlines) {
    if (outline.length < 3) continue;
    const distanceAtAxis = signedDistanceMm(outline, c);
    for (const part of parts) {
      if (part.alongMm === null || !end || toWall < 1e-9) {
        reach = Math.max(reach, part.radiusMm - distanceAtAxis);
        continue;
      }
      if (part.alongMm >= toWall) continue;
      const ux = (end.x - c.x) / toWall;
      const uy = (end.y - c.y) / toWall;
      const length = toWall - part.alongMm;
      const n = Math.max(1, Math.ceil(length / REACH_SAMPLE_MM));
      let least = Infinity;
      for (let k = 0; k <= n; k++) {
        const along = part.alongMm + (length * k) / n;
        least = Math.min(least, signedDistanceMm(outline, { x: c.x + ux * along, y: c.y + uy * along }));
      }
      reach = Math.max(reach, part.radiusMm - least);
    }
  }
  return reach;
}

/**
 * How far a boss's plan disc (`radiusMm` round its axis, the boss's own outer radius) reaches past the PCB outlines'
 * edges, mm (positive: into one), at any height (a wall boss never reaches into the PCB's
 * outline in plan, whether or not it stands at the slab's heights). `-Infinity` with no outline.
 */
export function bossPlanPcbReachMm(c: LoopPoint, radiusMm: number, outlines: ReadonlyArray<readonly LoopPoint[]>): number {
  let reach = -Infinity;
  for (const outline of outlines) {
    if (outline.length >= 3) reach = Math.max(reach, radiusMm - signedDistanceMm(outline, c));
  }
  return reach;
}

/** Whether a reach keeps the boss's box clear of the PCB's outline (float noise aside). */
export const isClearOfPcb = (reachMm: number): boolean => reachMm <= -BOSS_BOX_MM.side + 1e-6;

/**
 * The nearest place along a line (both ways, nearest first, `PCB_SLIDE_STEP_MM` apart, up to
 * `PCB_SLIDE_MAX_MM`) where `ok` holds; `null` when none is within reach.
 */
export function slideAlongLine(
  hole: LoopPoint,
  arcs: LoopArcs,
  ok: (p: LoopPoint) => boolean,
): { position: LoopPoint; slidMm: number } | null {
  const s0 = arcs.arcOf(hole);
  for (let step = 1; step * PCB_SLIDE_STEP_MM <= PCB_SLIDE_MAX_MM + 1e-9; step++) {
    for (const sign of [1, -1]) {
      const p = arcs.at(s0 + sign * step * PCB_SLIDE_STEP_MM);
      if (ok(p)) return { position: p, slidMm: step * PCB_SLIDE_STEP_MM };
    }
  }
  return null;
}
