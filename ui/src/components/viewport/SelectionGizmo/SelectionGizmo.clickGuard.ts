/**
 * SelectionGizmo.clickGuard.ts -- a gizmo interaction never changes the selection.
 *
 * A press on a gizmo handle, the drag and the release all end in a browser `click`, and the ray through a handle also
 * hits the keys behind it: Fiber fires such a key's `onClick` (it was among the hits at pointer-down, and the handler
 * path has no distance check), or the canvas's `onPointerMissed`, and either would select or clear. The gizmo holds
 * this guard from the handle press (`beginGizmoClickGuard`, drei's `onMouseDown`, before any movement) until ONE TASK
 * after the release (`endGizmoClickGuard`): the click follows the pointer-up inside the same input sequence, so the
 * guard still holds when it arrives. The key click handler (`keyModels.keyPointer.ts`) and the scene's miss handler
 * (`KeyboardCanvas.scene.tsx`) return early while `isGizmoClickGuarded()` is true.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** Counts the presses, so a release timer left over from an older drag never lifts a newer drag's guard. */
let presses = 0;
let held = false;

/** The gizmo handle was pressed: hold the guard. */
export function beginGizmoClickGuard(): void {
  presses += 1;
  held = true;
}

/** The drag ended (or the gizmo unmounted mid-drag): lift the guard one task later, after the trailing click. */
export function endGizmoClickGuard(): void {
  const press = presses;
  setTimeout(() => {
    if (press === presses) held = false;
  }, 0);
}

/** True from a gizmo handle press until one task after its release. */
export function isGizmoClickGuarded(): boolean {
  return held;
}
