/**
 * useEnclosureGeometries.dragHold.ts -- what a flat half holds still while its keys are dragged.
 *
 * The selection gizmo writes the keys every frame of a drag (`geometryStore.activeDrag === 'keys'`,
 * `SelectionGizmo.dragSignal.ts`). The plate follows at its own rate (`useEnclosureGeometries.plate.ts`: one build
 * at a time, the newest positions next, each drawn when it lands). The rest of the case does not: the walls and
 * hardware (`buildSideEnclosure`), the feet, the baseplate and its drill are held as they were when the drag began,
 * and are built once for the final positions after the release, once the hold has run out. The hold is as long as the
 * sculpted half's mounting hold (`MOUNTING_HOLD_MS` in `sculptedShell.hook.ts`, 150 ms), a constant of its own. A slider
 * or a non-drag edit is not held.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useRef, useState } from 'react';
import { useGeometryStore } from '@/stores/geometryStore';

/** How long after the release of a key drag the case stays held, so the final build waits for a quiet moment; the
 * same 150 ms as `MOUNTING_HOLD_MS` (`sculptedShell.hook.ts`). */
const KEY_DRAG_HOLD_MS = 150;

/** A key drag is in progress, or ended less than `KEY_DRAG_HOLD_MS` ago. */
export function useKeyDragHold(): boolean {
  const keyDrag = useGeometryStore((st) => st.activeDrag === 'keys');
  const [holding, setHolding] = useState(false);
  useEffect(() => {
    if (keyDrag) {
      setHolding(true);
      return undefined;
    }
    const timer = setTimeout(() => setHolding(false), KEY_DRAG_HOLD_MS);
    return () => clearTimeout(timer);
  }, [keyDrag]);
  return keyDrag || holding;
}

/**
 * `value` as it stood on the last render that was not held, and `value` itself while `hold` is false. What a memo
 * is keyed on, handed through here, is not recomputed while the hold lasts (the same shape as
 * `SelectionGizmo.dragSignal.ts`'s `useHeldDuringKeyDrag`). A hold is for the same `key` only (the board the
 * case is built for): when `key` changes the current value is taken, held or not.
 */
export function useHeldWhile<T>(value: T, hold: boolean, key?: unknown): T {
  const held = useRef(value);
  const heldKey = useRef(key);
  if (!hold || heldKey.current !== key) {
    held.current = value;
    heldKey.current = key;
  }
  return held.current;
}
