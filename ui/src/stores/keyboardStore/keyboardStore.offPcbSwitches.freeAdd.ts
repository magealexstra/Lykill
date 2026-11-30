/**
 * The free add: a single key that stands in no slot of its column has no slot to plan from, so its adds are seated from
 * where it is drawn. A key stands in a slot when its file place is within `SLOT_TOLERANCE_MM` of a slot of its own
 * column (`slotDeviationMm`) and its stored move in the plane is at most that; it then gets the slot adds
 * of its column. Otherwise there is no band between: it gets a free add on each side, one pitch on from it, carrying the
 * key's move (offsets and turns) so the new key is drawn one pitch from it. Nothing about the file's places blocks a
 * free add (a file slot on that side is another key's, and that key is not where this one stands); the shown layout
 * decides which sides are free (`AdjacencyOverlay.freeDirections.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from '@/types/lykillBoard';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { PitchMm } from '@/data/keyPitch.footprints';
import type { KeyboardState } from './types';
import type { SelectionAddScope } from './keyboardStore.offPcbSwitches.selectionAdd';
import { SLOT_TOLERANCE_MM, slotDeviationMm } from './keyboardStore.offPcbSwitches.placement';

/** An add made from a key off its slots: the move the new key carries, or null when the key has none. */
export interface FreeAdd {
  move: KeyOverride | null;
}

/**
 * The free add `anchor` gets, or null when it stands in a slot (or the add is not one key's: a thumb key, or a row or
 * column selection, plans from its slots as ever). `all` are the keys standing, `pitch` the board's.
 */
export function freeAddOf(
  all: readonly LykillSwitch[], anchor: LykillSwitch, scope: SelectionAddScope,
  keyOverrides: KeyboardState['keyOverrides'], pitch: PitchMm,
): FreeAdd | null {
  if (scope !== 'key' || anchor.isThumb) return null;
  const moved = keyOverrides[anchor.id];
  const movedMm = Math.hypot(
    (moved?.offsetX ?? 0) + (moved?.placeX ?? 0) + (moved?.handMove?.offsetX ?? 0),
    (moved?.offsetY ?? 0) + (moved?.placeY ?? 0) + (moved?.handMove?.offsetY ?? 0),
  );
  if (movedMm <= SLOT_TOLERANCE_MM && slotDeviationMm(all, anchor, pitch) <= SLOT_TOLERANCE_MM) return null;
  if (!moved) return { move: null };
  const { offsetX, offsetY, offsetZ, rotX, rotY, rotZ, placeX, placeY, placeDeg, handMove } = moved;
  const move = { offsetX, offsetY, offsetZ, rotX, rotY, rotZ, placeX, placeY, placeDeg, handMove };
  return { move: Object.values(move).some((v) => v) ? move : null };
}
