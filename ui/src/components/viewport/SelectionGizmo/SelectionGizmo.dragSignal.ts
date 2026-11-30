/**
 * SelectionGizmo.dragSignal.ts -- the drag-in-progress signal: a gizmo drag
 * marks itself in `geometryStore.activeDrag` while it runs, saying WHAT it drags. A key drag (`'keys'`): the sculpted
 * half (`sculptedShell.hook.ts`) starts nothing heavy (its frames follow the drag; the mounting waits for the release
 * and its hold) and the flat plate (`useEnclosureGeometries.plate.ts`) draws its sockets over the plate. A drag of a set
 * that holds a part (`'parts'`): THE CASE IS FROZEN, neither engine rebuilds until the drop (what they build from is
 * held, `useHeldDuringPartDrag`, read by `mountToWall.hook.ts`), and the part moves alone over the case as last built.
 * The selection gizmo (`'keys'`, `'parts'`, and `'craftParts'` on a craft's panel) and the flat engine's dots gizmo
 * (`'wallDots'`, `flat/flatEdits/flatEdits.dotsGizmo.tsx`) call
 * `beginViewportDrag` when the control reports the press, and the end it returns when the control reports the release and when the gizmo unmounts.
 *
 * A stuck mark would keep the case from ever rebuilding, so the end also runs by itself on the document's last
 * pointer release (capture phase, every button up), a pointer cancel, and the window losing focus: a drag the
 * control never reports the end of (the control unmounted or disabled mid-drag, the mouse let go outside the
 * window) still clears it. The end is idempotent, and it clears the mark only while it is its own drag's.
 *
 * While a key or a part drag runs, the board's framing holds still (`useHeldDuringKeyDrag`): the halves'
 * centring transforms and the scene's lift are what they were when the drag began, so the drag reads the half's own
 * frame as it stood at the press and only the dragged members move on screen; the release re-frames the board once.
 *
 * The end also ends the stop's lines (`SelectionGizmo.stopLines.ts` `endStopLines`): the lines tied to the drag go, and a
 * held line stays on its own times, as after a nudge.
 *
 * Imports the store and the stop's lines alone (a store must never reach viewport kinematics, and nothing here does).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useRef } from 'react';
import { useGeometryStore, type ViewportDrag } from '@/stores/geometryStore';
import { endStopLines } from './SelectionGizmo.stopLines';

/**
 * `value` as it stood when the key or part drag in progress began, and `value` itself when none runs. For what is
 * derived from the posed extent of the board (the halves' centring, the scene's lift): re-derived every frame of a
 * drag it slides the members that are not dragged, and the gizmo off the pointer.
 */
export function useHeldDuringKeyDrag<T>(value: T): T {
  const selectionDrag = useGeometryStore((g) => g.activeDrag === 'keys' || g.activeDrag === 'parts');
  const held = useRef(value);
  if (!selectionDrag) held.current = value;
  return held.current;
}

/** `value` as it stood when the part drag in progress began, and `value` itself when none runs: what the engines build
 * from, so a part drag rebuilds nothing until the drop (see the header). */
export function useHeldDuringPartDrag<T>(value: T): T {
  const partDrag = useGeometryStore((g) => g.activeDrag === 'parts');
  const held = useRef(value);
  if (!partDrag) held.current = value;
  return held.current;
}

/** The drag that owns the mark now; an older drag's end leaves a newer drag's mark alone. */
let currentDrag: symbol | null = null;

/** Marks a drag of `kind` as in progress and returns its end (see the header). */
export function beginViewportDrag(kind: ViewportDrag): () => void {
  const token = Symbol(kind);
  let ended = false;
  const onPointerUp = (event: PointerEvent): void => {
    if (event.buttons === 0) end();
  };
  function end(): void {
    if (ended) return;
    ended = true;
    document.removeEventListener('pointerup', onPointerUp, true);
    document.removeEventListener('pointercancel', end, true);
    window.removeEventListener('blur', end);
    if (currentDrag !== token) return;
    currentDrag = null;
    endStopLines();
    useGeometryStore.getState().setActiveDrag(null);
  }
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', end, true);
  window.addEventListener('blur', end);
  currentDrag = token;
  useGeometryStore.getState().setActiveDrag(kind);
  return end;
}
