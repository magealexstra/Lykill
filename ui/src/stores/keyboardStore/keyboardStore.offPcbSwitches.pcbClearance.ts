/**
 * The PCB-outline rule for an add: on a flat board with a PCB rendered, a new key's
 * socket footprint must not overlap the PCB outline, so an add "beside the matrix" is never on the PCB. A seat that
 * does overlap STEPS OUTWARD along the line from its anchor through its seat (so it stays in line with its anchor), in
 * `PCB_STEP_MM` increments, as far as it needs until the footprint clears the outline (no distance limit). The
 * loop is bounded only by the outline's own extent (`stepBoundMm`), which always suffices.
 *
 * The step is the new key's placement, never a test: nothing it passes or lands near refuses the add. The cell alone
 * decides an add (`keyboardStore.offPcbSwitches.cells.ts`); what the stepped key strikes is the collisions bar's to
 * name.
 *
 * ONE function decides this (`stepSwitchesClearOfPcb`), called from the one add builder (`buildSelectionAdd`), so
 * the plus button the overlay draws and the key the store commits are the same seat. Pure; the footprint is the
 * socket body's, from the same registry the flat plate's socket holes read (`resolveSocketFootprintMm`, 18 x 18 mm
 * on every stock variant; `socketBodyFootprint` itself needs the loaded GLB body, which a store file cannot await). A
 * socket whose folder gives no footprint refuses every add by name: the seat cannot be placed off the outline.
 *
 * Applied on a PCB board only (`isPcbTierBoard`), flat, with its PCB rendered. A board with
 * no PCB and the welled / ergonomic layouts resolve no `PcbSeatClearance` and the add is unchanged.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import { resolveSocketFootprintMm } from '@/data/socketVariants';
import { isErgonomicMode } from '@/data/shapePresets';
import type { KeyboardState } from './types';
import { selectIsPcbRendered } from './keyboardStore.pcbMode';
import { isPcbTierBoard } from '@/data/boardLoader';
import type { LykillSide } from '@/types/lykillBoard.side';
import { insideLoop } from '@/components/viewport/shell/outline2d';

/** The step in the seat's own direction, mm. */
const PCB_STEP_MM = 0.25;
/** The footprint is shrunk by this so a footprint that only touches the outline is clear. */
const TOUCH_EPSILON_MM = 1e-6;

type Pt = readonly [number, number];

/** What the rule reads: each body's PCB outline in its own frame, and the socket footprint's half extents. */
interface PcbSeatRule {
  outlines: Partial<Record<LykillSide, readonly Pt[]>>;
  halfXMm: number;
  halfYMm: number;
}

/** The rule, or why it cannot be made: the socket's folder gives no footprint, and every add is refused with it. */
export type PcbSeatClearance = PcbSeatRule | { refused: string };

/** The state the rule reads. */
export type PcbSeatClearanceState = Pick<KeyboardState, 'useStandardPcb' | 'isCustomErgoUnlocked' | 'ergonomicMode' | 'socketVariant' | 'switchType'>;

/** The rule for `board` in `state`, or undefined where it does not apply (see the header). */
export function resolvePcbSeatClearance(state: PcbSeatClearanceState, board: LykillBoard): PcbSeatClearance | undefined {
  if (!isPcbTierBoard(board.id) || !selectIsPcbRendered(state) || isErgonomicMode(state.ergonomicMode)) return undefined;
  const outlines = board.geometry.contours;
  if (!outlines || Object.keys(outlines).length === 0) return undefined;
  const footprint = resolveSocketFootprintMm(state.socketVariant, state.switchType);
  if (!footprint) {
    return { refused: `the ${state.socketVariant} socket on ${state.switchType} has no footprint in its folder (no band row): an add cannot be kept off the PCB outline` };
  }
  return { outlines, halfXMm: footprint.widthXMm / 2, halfYMm: footprint.lengthYMm / 2 };
}

/** True when the open segments a-b and c-d cross at one interior point each. */
function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const cross = (o: Pt, p: Pt, q: Pt): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}

/** The footprint rectangle centred on (x, y), turned by `rotationDeg`, corners CCW. */
function footprintAt(x: number, y: number, rotationDeg: number, hx: number, hy: number): Pt[] {
  const t = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const corners: Pt[] = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
  return corners.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c] as const);
}

/** True when the footprint at the seat overlaps the outline's interior (touching is clear). */
function footprintOverlapsOutline(
  x: number, y: number, rotationDeg: number, rule: PcbSeatRule, outline: readonly Pt[],
): boolean {
  const rect = footprintAt(x, y, rotationDeg, rule.halfXMm - TOUCH_EPSILON_MM, rule.halfYMm - TOUCH_EPSILON_MM);
  if (rect.some((p) => insideLoop(outline, p))) return true;
  if (outline.some((p) => insideLoop(rect, p))) return true;
  if (insideLoop(outline, x, y)) return true;
  for (let i = 0; i < rect.length; i++) {
    for (let j = 0; j < outline.length; j++) {
      if (segmentsCross(rect[i], rect[(i + 1) % rect.length], outline[j], outline[(j + 1) % outline.length])) return true;
    }
  }
  return false;
}

/**
 * A distance that always suffices to leave `outline` from (x, y) along any direction: the seat's distance to the
 * outline's bounding-box centre, plus the box's diagonal, plus the footprint's diagonal. Only terminates the loop.
 */
function stepBoundMm(x: number, y: number, outline: readonly Pt[], rule: PcbSeatRule): number {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return Math.hypot(x - (minX + maxX) / 2, y - (minY + maxY) / 2)
    + Math.hypot(maxX - minX, maxY - minY) + 2 * Math.hypot(rule.halfXMm, rule.halfYMm);
}

/** Whether the footprint of `sw` moved `d` along (ux, uy) stands clear of its body's outline (none: clear). */
function clearAt(sw: LykillSwitch, ux: number, uy: number, d: number, rule: PcbSeatRule): boolean {
  const outline = rule.outlines[sw.side];
  return !outline || outline.length < 3 || !footprintOverlapsOutline(sw.x + ux * d, sw.y + uy * d, sw.rotationDeg, rule, outline);
}

/**
 * `switches` (the seats an add planned, `anchors[i]` the key `switches[i]` was made from) moved outward until clear of
 * the PCB outline: the placement, never a refusal. Each moves along the line from its anchor through its seat, so it
 * stays in line with its anchor; a set (a new row or column) moves by one distance, the least multiple of
 * `PCB_STEP_MM` at which every member clears, so it stays straight. The search runs out to `stepBoundMm`, past which a
 * footprint stands beyond the outline's extent, so a distance is always found. The switches unchanged when none
 * overlaps. Refused only where the rule cannot be made (the socket gives no footprint), the reason naming why.
 */
export function stepSwitchesClearOfPcb(
  switches: readonly LykillSwitch[], anchors: readonly LykillSwitch[], clearance: PcbSeatClearance,
): { ok: true; switches: LykillSwitch[] } | { ok: false; reason: string } {
  if ('refused' in clearance) return { ok: false, reason: clearance.refused };
  const rule = clearance;
  const dirs = switches.map((sw, i) => {
    const a = anchors[i];
    const len = Math.hypot(sw.x - a.x, sw.y - a.y);
    return { ux: (sw.x - a.x) / len, uy: (sw.y - a.y) / len };
  });
  const bound = Math.max(0, ...switches.map((sw) => {
    const outline = rule.outlines[sw.side];
    return outline && outline.length >= 3 ? stepBoundMm(sw.x, sw.y, outline, rule) : 0;
  }));
  let distance = 0;
  while (distance < bound && !switches.every((sw, i) => clearAt(sw, dirs[i].ux, dirs[i].uy, distance, rule))) distance += PCB_STEP_MM;
  if (distance === 0) return { ok: true, switches: [...switches] };
  return {
    ok: true,
    switches: switches.map((sw, i) => ({ ...sw, x: sw.x + dirs[i].ux * distance, y: sw.y + dirs[i].uy * distance })),
  };
}
