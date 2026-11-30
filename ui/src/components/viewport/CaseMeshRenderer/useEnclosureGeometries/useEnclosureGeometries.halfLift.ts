/**
 * useEnclosureGeometries.halfLift -- the two halves of a split board standing within `HALVES_MEET_WITHIN_MM` of each
 * other in height, so the hands sit evenly on them.
 *
 * A half's NEED is the drop its own pre-build read asks (its parts' room and its bosses' keep-out raise, `readHalf`'s
 * `raiseMm`) plus its encoders' floor drop: how far its floor stands under the floor rule's. Both are known before
 * either half is built. Each half publishes its need and the halves compare needs, never built raises. A half whose
 * need is more than `HALVES_MEET_WITHIN_MM` under the other's is met with its floor at the other's need (`meetHalf`)
 * and built once there; a half within it is built on its own read's floor. A need is the asked read's alone (each half
 * solves its own screws there), so the two never feed each other; each half's screws are solved again after the meet,
 * on its met floor.
 *
 * THE MEET AGAIN: on a lifted floor the parts are seated again and the screws solved again, so their baseplate bosses'
 * keep-out raise is read on each half's met floor (`planKeepOutRaise`). Where either half's asks more drop, the halves
 * meet once more: each half's need is then its met drop and that raise (`remeetNeedMm`), compared as before
 * (`remeetLiftMm`), and each half's screws are solved again on the new met floors. A raise still asked after that is
 * named, never met a third time.
 */

import type { PlanKeepOutRaise } from './useEnclosureGeometries.sideBuilder';

/** How far apart the halves' needs may stand before the lower half is built at the higher's, mm. */
const HALVES_MEET_WITHIN_MM = 1;

/** A half's need: the drop its own read asked and its encoders' floor drop, mm. */
export function halfNeedMm(readRaiseMm: number | undefined, encoderDropMm: number): number {
  return (readRaiseMm ?? 0) + encoderDropMm;
}

/**
 * How much lower than the floor its input carries (the floor rule's, less the encoders' drop) a half is built, so that
 * its floor stands at the other half's need; `null` when its need is within `HALVES_MEET_WITHIN_MM` of the other's or
 * above it, and the half is built on its own read.
 */
export function halfLiftMm(ownNeedMm: number, otherNeedMm: number, encoderDropMm: number): number | null {
  return otherNeedMm - ownNeedMm > HALVES_MEET_WITHIN_MM ? otherNeedMm - encoderDropMm : null;
}

/** A half's need on the meet again: its drop on the met floor (`metDropMm`, under the asked floor) and the keep-out
 * raise its screws' bosses asked there, with its encoders' floor drop, mm. */
export function remeetNeedMm(metDropMm: number, keepOutRaiseMm: number, encoderDropMm: number): number {
  return metDropMm + keepOutRaiseMm + encoderDropMm;
}

/** How far under its asked floor a half stands on the meet again: at the other half's need where that is more than
 * `HALVES_MEET_WITHIN_MM` over its own (`halfLiftMm`), else at its own need, mm. */
export function remeetLiftMm(ownNeedMm: number, otherNeedMm: number, encoderDropMm: number): number {
  return halfLiftMm(ownNeedMm, otherNeedMm, encoderDropMm) ?? ownNeedMm - encoderDropMm;
}

/** The read's line for a half on the meet again, `dropMm` under its asked floor; `raiseMm` its own bosses asked. */
export const remeetLine = (dropMm: number, raiseMm: number): string => (raiseMm > 0
  ? `met again ${dropMm.toFixed(2)} mm under the asked floor: its screws' baseplate bosses asked ${raiseMm.toFixed(2)} mm more`
  : `met again ${dropMm.toFixed(2)} mm under the asked floor, to the other half's need with its screws' keep-out raise in`);

/** One line per baseplate boss still asking a keep-out raise after the meet again: the boss and the drop it still
 * asks. The halves are not met a third time, so each is a red line in the collisions bar. */
export const remeetShortLines = (raise: PlanKeepOutRaise | undefined): string[] => (raise?.bosses ?? []).map((b) =>
  `baseplate screw at (${b.at.x.toFixed(2)}, ${b.at.y.toFixed(2)}): its boss or its web stands within the keep-out clearance `
  + `of a switch after the halves met again, ${b.raiseMm.toFixed(2)} mm short of the floor it needs; no third meet is made`);
