/**
 * keyboardTypes.holes.ts -- THE CUTTER's holes: a hole the user places on one surface of a half, cut clean through that
 * surface's own body (the plate, a wall, the base) and nothing else; a boss, a socket, a leg or a part standing in it is
 * left whole.
 *
 * A HOLE (`HoleRecord`): its surface, its half, its centre, its shape (a circle or a square) and its size (the circle's
 * diameter, the square's side, mm: the hole cut, exactly; nothing is added to it).
 *   - the plate and the base: the centre in the half's plan, the hole cut straight down through the surface;
 *   - a wall: the plan point the centre stands at, read at the nearest point of the wall's outer face, and its height
 *     over the case's floor; the hole is cut through the wall along the wall's outward normal there.
 * A hole of the same id on the other half is its mirror while the edit scope is both halves, as a placed foot's is.
 *
 * THE STORE'S HOLES (`HolesState`): the project's holes, the chip's settings for the next one, and the selected hole.
 *
 * Plan coordinates in the half's own frame, mm (`types/lykillBoard.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HalfSide } from './keyboardTypes.flatEdits';

/** The surface a hole is cut through. */
export type HoleSurface = 'plate' | 'wall' | 'base';

export type HoleShape = 'circle' | 'square';

/** The size slider's range, mm, in whole steps. */
export const HOLE_SIZE_RANGE_MM = { min: 1, max: 30, step: 1 } as const;

/** One hole of the project (see the header). */
export interface HoleRecord {
  id: string;
  surface: HoleSurface;
  side: HalfSide;
  x: number;
  y: number;
  /** A wall hole's centre over the case's floor, mm; unset on the plate and the base. */
  heightMm?: number;
  shape: HoleShape;
  /** The circle's diameter or the square's side, mm. */
  sizeMm: number;
}

/** A hole's place on its surface: the plan point, and on a wall the height. */
export interface HolePlace {
  x: number;
  y: number;
  heightMm?: number;
}

/** What the chip places next: the shape, the size and the surface the dot starts on. */
export interface HoleDraft {
  shape: HoleShape;
  sizeMm: number;
  surface: HoleSurface;
}

/** The hole the viewport and the edit module act on. */
export interface SelectedHole {
  side: HalfSide;
  id: string;
}

export interface HolesState {
  /** The project's holes, both halves. */
  holes: HoleRecord[];
  /** The chip's settings for the next hole (session). */
  holeDraft: HoleDraft;
  /** The hole selected in the viewport (session). */
  selectedHole: SelectedHole | null;
  /** Selects a hole (letting the keys', parts', zones' and feet's selection go), or none. */
  selectHole: (hole: SelectedHole | null) => void;
  /** Sets the chip's settings; with a hole selected, its shape and size too (and its mirror's), one undo step. */
  setHoleDraft: (draft: Partial<HoleDraft>) => void;
  /** Adds a hole of the draft on each half the edit scope names, at that half's `at` (the halves without one are
   * skipped); one undo step. Selects it. */
  addHole: (at: Partial<Record<HalfSide, HolePlace>>) => void;
  /** Removes the selected hole, and its mirror while the scope is both halves; one undo step. */
  removeSelectedHole: () => void;
  /** Sets `hole`'s place to `to` on its half, and its mirror on the other half while the scope is both halves; one undo
   * step. */
  moveHole: (hole: SelectedHole, to: HolePlace) => void;
}
