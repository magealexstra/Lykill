/**
 * mountToWall.wallSeat.frame -- the walls' frames (`WALLS`, `turned`), the half read as a left half (`leftOf`,
 * `asLeft`), and what the welled reading (`.ring`) and the flat reading (`.outline`) both give the seat: a wall's
 * corners in its frame (`FrameCorners`), a place read (`PlaceRead`) and a pose read back (`PlaceReadBack`). See
 * `index.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { MountHand } from '../mountToWall.types';
import type { PartWall } from '@/data/peripheralCatalog.part';

export type P2 = [number, number];

export type WallName = PartWall;

/** A corner is looked for in this share of the depth from the wall (the wall's frame): the keys' on the welled engine,
 * the outline's on the flat. */
export const CORNER_BAND_SHARE = 1 / 3;

/** The samples of the wall across the mount's width. */
export const WIDTH_SAMPLES = 12;

/** A wall's face steeper than this off its own axis is not that wall's, degrees. */
export const MAX_SLANT_DEG = 60;

/** A wall's frame: the quarter turns (counter-clockwise) that bring it to face +y, and which end it starts at there
 * (+1: its +x end, -1: its -x end). */
export interface WallSpec {
  wall: WallName;
  quarterTurns: number;
  startSign: 1 | -1;
}

/** Each wall's frame, in the order a tie between walls is settled. */
export const WALLS: readonly WallSpec[] = [
  { wall: 'back', quarterTurns: 0, startSign: 1 },
  { wall: 'innerSide', quarterTurns: 1, startSign: -1 },
  { wall: 'outerSide', quarterTurns: -1, startSign: 1 },
  { wall: 'front', quarterTurns: 2, startSign: -1 },
];

/** A point turned by `quarterTurns` quarter turns counter-clockwise. */
export function turned(p: P2, quarterTurns: number): P2 {
  switch (((quarterTurns % 4) + 4) % 4) {
    case 1: return [-p[1], p[0]];
    case 2: return [-p[0], -p[1]];
    case 3: return [p[1], -p[0]];
    default: return [p[0], p[1]];
  }
}

/** A point of a half read as a left half's (see the header): a right half's reflected in x. Its own inverse. */
export const leftOf = (p: readonly [number, number], hand: MountHand): P2 => (hand === 'right' ? [-p[0], p[1]] : [p[0], p[1]]);

/** A wall's two corners in its own frame: its start corner and its far corner, the one its other end turns at. */
export interface FrameCorners {
  corner: P2;
  far: P2;
}

/** A seat's place on its wall as the region's engine reads it (see the header): the end's point (the wall's frame,
 * `gapMm` off the face), the face's slant off the frame's x axis (radians) and how far the wall strays from it across
 * the part's width; or the test that refused it with its numbers. */
export type PlaceRead = { end: P2; slantRad: number; strayMm: number } | { refused: string };

/** The half's outline as a left half's: a right half's reflected in x. */
export const asLeft = (outline: readonly P2[], hand: MountHand): P2[] => outline.map((p) => leftOf(p, hand));

/** A wall-facing end's point read back on its wall (the wall's frame): the place's frame x, the face's slant (radians)
 * and the end's gap off the face (negative: into the wall). */
export interface PlaceReadBack {
  x: number;
  slantRad: number;
  gapMm: number;
}
