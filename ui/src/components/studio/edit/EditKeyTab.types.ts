/**
 * EditKeyTab.types -- the edit module's shape of a member on a plane, read by the selection's group and the fingertip
 * dot's source without either reading the other.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HalfSide } from '@/types/keyboardTypes.flatEdits';
import type { SmidBoxFace } from '@/types/lykillSmid';
import type { TipOffsetMm } from '@/types/lykillSkra';

/** The selected member on a plane as the edit module acts on it: a bumpon (or a mount leg) on the baseplate's plane, or
 * a hole on its surface's (a keyboard's, or a craft panel's); its half (null on a craft) or its panel (`face`, on a
 * craft), where it stands on that plane, its name, why it takes no step along Z and no turn, and the step that moves it
 * by (dx, dy) on the plane, one undo step. */
export interface PlaneEditSource {
  side: HalfSide | null;
  face?: SmidBoxFace;
  at: { x: number; y: number };
  name: string;
  reason: string;
  /** The step; `dz` is read only where the member takes Z (`takesZ`). */
  step: (dx: number, dy: number, dz: number) => void;
  /** A fingertip dot (`EditKeyTab.tipDot.ts`): it steps along Z too. */
  takesZ?: true;
  /** A fingertip dot's offset, mm, its Reset per axis, and an extended column's link to its finger. */
  tip?: {
    offset: TipOffsetMm;
    resetAxis: (axis: 0 | 1 | 2) => void;
    link?: { finger: string; linked: boolean; set: (linked: boolean) => void };
  };
}
