/**
 * outline2d.dispose.ts -- the WASM handle-disposal helper every `CrossSection` and `Manifold`
 * caller in this codebase is to use.
 *
 * `manifold-3d` handles (`CrossSection`, `Manifold`, `Mesh`) hold WASM memory that is never
 * garbage-collected; every intermediate one a caller constructs must have `.delete()` called on it
 * exactly once. `outline2d.clipper.ts`'s `offsetRound` uses this so a caller never has to remember
 * the pattern by hand.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The subset of `CrossSection`/`Manifold`/`Mesh` every disposal call here needs. */
export interface DisposableHandle {
  delete(): void;
}

/** Deletes every handle passed, skipping `null`/`undefined` (a branch that built nothing, or a
 * handle already consumed and nulled out). Never throws on a handle whose `.delete()` itself
 * throws mid-list -- every remaining handle in the list is still deleted, and the first error is
 * re-thrown once the sweep finishes, so one bad handle never leaks the rest. */
export function disposeAll(...handles: Array<DisposableHandle | null | undefined>): void {
  let firstError: unknown;
  for (const handle of handles) {
    if (!handle) continue;
    try {
      handle.delete();
    } catch (err) {
      if (firstError === undefined) firstError = err;
    }
  }
  if (firstError !== undefined) throw firstError;
}
