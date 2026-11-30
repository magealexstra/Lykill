/**
 * The schema's welled layout (`lykillBoard.ts` re-exports it): the board's hand-free welled block (the well's seats
 * and the thumb cluster's shape), the finger moves' block a hand set carries, and the stored height record a hand set
 * caches.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbClusterShape } from './thumbCluster.shape';
import type { LykillStampedKeyMove } from './lykillBoard.stamp';
import type { LykillPartPlanSeat } from './lykillBoard.partSeat';
import type { LykillHand } from './lykillBoard';

/**
 * One hand's own WELLED thumb cluster -- part of the board file's welled layout (`LykillWelledLayout`, beside its
 * seats; the flat positions in `switches` are apart). Every thumb key's full pose (position on three axes, rotation,
 * both tilts) in the primary key's frame, as a cluster file holds it (`ThumbClusterShape`, with its lean), plus the
 * primary's in-plane heading on the board: the welled cluster is placed from these alone, so a flat thumb edit does
 * not change it. The board's, the same under every hand: the cluster's orientation lives here, never in a hand set.
 * Seeded once from the flat arrangement; re-seeded only on demand. Every key is one of the hand's assigned thumb keys;
 * the primary is among them, at the identity pose.
 */
export interface LykillThumbShape extends ThumbClusterShape {
  /** The primary's in-plane heading on the board, degrees (seeded as the pose reads a key's rotation, -90..90). */
  primaryRotationDeg: number;
}

/** The welled thumb cluster shape per hand. */
export type LykillThumbShapes = Partial<Record<LykillHand, LykillThumbShape>>;

/**
 * A hand set's finger moves (`LykillHandSet.adjustments`): exactly what the app records when the user moves or turns
 * a key in the curved view under that hand. They sit ON TOP of the solved pose (never an absolute position). Each
 * carries the default it was measured from (`stamp`, `lykillBoard.stamp.ts`), so a change of the computation under it
 * is solved away at load. In the app they are the board's starting adjustments under the hand (the user's own edits go
 * on top, and Reset returns to these, not to zero). Every key id is a switch of the board.
 */
export interface LykillBoardAdjustments {
  /** The `keyOverrides` entries of this board's switches (the six transform fields and the stamp), by switch id. */
  keyOverrides?: Record<string, LykillStampedKeyMove>;
}

/** One switch's own flat position as a save carries it: the board's `x`, `y` (mm) and `rotationDeg`. */
export interface LykillSwitchPlacement {
  x: number;
  y: number;
  rotationDeg: number;
}

/** The switches a save moved or turned, by switch id. */
export type LykillPlacements = Record<string, LykillSwitchPlacement>;

/**
 * The board's WELLED layout, apart from the flat one: hand-free, the same under every hand. `seats`: the well's own
 * seat list, one flat seat per switch (`x`, `y`, `rotationDeg`, the flat frame), copied from the flat switches at the
 * first build and never changed by a flat edit after it: the pose reads a switch's seat here, not in `switches`.
 * `thumbShape`: the welled thumb cluster shape per hand. Everything posed under a hand (the moves, the neither places,
 * the parts' welled seats, the heights) is in that hand's set (`LykillBoard.handSets`). Absent on a board never saved
 * welled: it is posed from flat (the first build) until a save writes it.
 */
export interface LykillWelledLayout {
  seats: Record<string, LykillSwitchPlacement>;
  thumbShape?: LykillThumbShapes;
}

/**
 * THE STORED HEIGHT of a welled board (`sculptedShell.storedHeight.ts`): the floor depth its bosses and its parts' rooms
 * were solved to, with what each was solved against, per half. `engine` is the sculpted engine's version it was solved
 * by (`SCULPTED_ENGINE_VERSION`); a record of another version is never read. Written by the build, kept in the project
 * for the open board, and into the board file's hand set (`LykillHandSet.height`) by a studio save under that hand.
 */
export interface LykillWelledHeight {
  engine: number;
  halves: Partial<Record<'left' | 'right', LykillWelledHalfHeight>>;
}

/**
 * One half's solved height. Every place is in the half's BUILD frame (a right half's own reflected in x), but a part's
 * seat, which is the half's own as the parts report it. Heights are mm against the plate's lowest vertex (`low`).
 * - `basis`: what the places were found from besides the outline (the walls' sliders, the joint, the parts); another
 *   basis is another solve.
 * - `outline`: the plate's perimeter as solved, each point `[x, y, top z - low, bottom z - low]`: the outline the
 *   walls, and so the bosses and the seats, are placed from.
 * - `floorDepthMm`: the solved floor depth under `low` (the Cavity Depth plus the board height) that clears every
 *   boss and every part's room.
 * - `bosses`: each boss's place and web in plan, its column's top over the floor, and its ceiling: the lowest key
 *   keep-out bottom over its plan less `low` (`null`: none).
 * - `parts`: each part's seat by its instance id, and its ceiling: the lowest key keep-out bottom or plate underside
 *   over its box less `low` (`null`: none).
 */
export interface LykillWelledHalfHeight {
  basis: string;
  outline: [number, number, number, number][];
  floorDepthMm: number;
  bosses: { x: number; y: number; radiusMm: number; dirRad: number; toWallMm: number; topOverFloorMm: number; ceilingMm: number | null }[];
  parts: { id: string; seat: LykillPartPlanSeat; ceilingMm: number | null }[];
}
