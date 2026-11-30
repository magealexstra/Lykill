/**
 * THE `neither` PLUS's geometry: a key in a hand's `neither` group adds another `neither` key one key from it in the
 * BOARD'S FRAME (its body's X and Y, never the key's own turn), and never toward the hand's table.
 *
 * THE TABLE is the box round the hand's finger and thumb keys as they stand (`tableBoxOf`): every key's footprint, its
 * size at the pitch turned by its own turn, taken whole. A `neither` key whose centre stands inside the box offers no
 * plus. One outside it offers every direction but those that face the box: above the box, left, above and right; to its
 * right, above, right and below; off a corner, the two away from it (`neitherDirectionRefusal`).
 *
 * THE SEAT (`neitherSeatOf`): the new key steps along the board axis by half of each key's size along it (the parent's
 * footprint and the new key's, a 1u key at the parent's turn), so two 1u keys stand one pitch apart; it takes the
 * parent's height and turn. Nothing poses a `neither` key in plan, so the seat is where it lands; what stands there is
 * measured in the layout shown (`AdjacencyOverlay.freeDirections.ts`), not here.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillAssignment, LykillHand, LykillSwitch } from '@/types/lykillBoard';
import type { PitchMm } from '@/data/keyPitch.footprints';
import { ASSIGN_HANDS } from '@/components/studio/edit/EditAssign.work';

/** An axis-aligned box in the board's plane, mm. */
export interface PlanBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The hand whose `neither` group lists `id` in `assignment`; undefined for a key in no hand's `neither`. */
export function neitherHandOf(assignment: LykillAssignment | undefined, id: string): LykillHand | undefined {
  return ASSIGN_HANDS.find((hand) => assignment?.hands[hand]?.neither.includes(id));
}

/** The box in the board's plane round `sw`'s footprint: its size at `pitch` (`unitWidth` by `unitHeight`, 1u where
 * unset) turned by its own turn. */
export function footprintBoxOf(sw: LykillSwitch, pitch: PitchMm): PlanBox {
  const rad = (sw.rotationDeg * Math.PI) / 180;
  const hw = ((sw.unitWidth ?? 1) * pitch.x) / 2;
  const hh = ((sw.unitHeight ?? 1) * pitch.y) / 2;
  const ex = Math.abs(Math.cos(rad)) * hw + Math.abs(Math.sin(rad)) * hh;
  const ey = Math.abs(Math.sin(rad)) * hw + Math.abs(Math.cos(rad)) * hh;
  return { minX: sw.x - ex, maxX: sw.x + ex, minY: sw.y - ey, maxY: sw.y + ey };
}

/** The table of `hand` among `switches` (see the file's head): the box round the footprints of its finger and thumb keys
 * standing there; undefined for a hand with none. */
export function tableBoxOf(
  assignment: LykillAssignment | undefined, hand: LykillHand, switches: readonly LykillSwitch[], pitch: PitchMm,
): PlanBox | undefined {
  const h = assignment?.hands[hand];
  if (!h) return undefined;
  const table = new Set([...Object.values(h.columns).flatMap((ids) => ids ?? []), ...h.thumbs]);
  return boxRoundOf(switches.filter((sw) => table.has(sw.id)), pitch);
}

/** The box round the footprints of `switches` (`footprintBoxOf`); undefined for none. */
export function boxRoundOf(switches: readonly LykillSwitch[], pitch: PitchMm): PlanBox | undefined {
  const boxes = switches.map((sw) => footprintBoxOf(sw, pitch));
  if (boxes.length === 0) return undefined;
  return {
    minX: Math.min(...boxes.map((b) => b.minX)), maxX: Math.max(...boxes.map((b) => b.maxX)),
    minY: Math.min(...boxes.map((b) => b.minY)), maxY: Math.max(...boxes.map((b) => b.maxY)),
  };
}

/** A board-frame step's words (+X is the screen's right on either body): `sx` along X, `sy` along Y, one of them zero. */
const stepWords = (sx: number, sy: number): string => (sy > 0 ? 'above' : sy < 0 ? 'below' : sx > 0 ? 'right of' : 'left of');

/**
 * Why the `neither` key `parent` offers no plus one step (`sx`, `sy`) along the board's axes beside the table `box`
 * (see the file's head), or null where it offers it; `inBar` where the screen does not show why (a key inside its
 * table). A key with no table beside it offers every direction.
 */
export function neitherDirectionRefusal(
  parent: LykillSwitch, box: PlanBox | undefined, sx: number, sy: number,
): { reason: string; inBar: boolean } | null {
  if (sx !== 0 && sy !== 0) return { reason: `${parent.id} is a neither key: its add goes beside, above or below it, not diagonally`, inBar: false };
  if (!box) return null;
  const left = parent.x < box.minX;
  const right = parent.x > box.maxX;
  const above = parent.y > box.maxY;
  const below = parent.y < box.minY;
  if (!left && !right && !above && !below) {
    return {
      reason: `${parent.id} offers no plus: it is a neither key standing inside its hand's table (the box round the hand's finger and thumb keys); move it out of the table`,
      inBar: true,
    };
  }
  const faces = (left && sx > 0) || (right && sx < 0) || (above && sy < 0) || (below && sy > 0);
  return faces ? { reason: `the add ${stepWords(sx, sy)} ${parent.id} faces its hand's table: a neither key never grows toward it`, inBar: false } : null;
}

/** The place of the new `neither` key one step (`sx`, `sy`) along the board's axes from `parent` (see the file's head):
 * x, y and the parent's z. */
export function neitherSeatOf(parent: LykillSwitch, sx: number, sy: number, pitch: PitchMm): [number, number, number] {
  const own = footprintBoxOf(parent, pitch);
  const made = footprintBoxOf({ ...parent, unitWidth: 1, unitHeight: 1 }, pitch);
  const stepX = (own.maxX - own.minX) / 2 + (made.maxX - made.minX) / 2;
  const stepY = (own.maxY - own.minY) / 2 + (made.maxY - made.minY) / 2;
  return [parent.x + sx * stepX, parent.y + sy * stepY, parent.z];
}
