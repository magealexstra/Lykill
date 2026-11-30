/**
 * The scope of keyboard store writes that are not the user's edits. A project is unsaved when the user changed
 * something; a write the app makes to settle itself is not that: a load or a reset writing the project in, a board
 * file's facts landing once the file has loaded, a flag that mirrors another store's state. Each such write is made
 * inside `settling`, and `projectStore` does not mark the project dirty for a write made inside it. The scope covers
 * the one synchronous write it wraps and nothing after it.
 *
 * A leaf of its own so the keyboard store and the components can use it without importing `projectStore`, which
 * imports the keyboard store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

let depth = 0;

/** Runs `write` (a keyboard store write of the app settling itself); the project is not marked dirty by it. */
export function settling(write: () => void): void {
  depth += 1;
  try {
    write();
  } finally {
    depth -= 1;
  }
}

/** Whether a keyboard store write being made now is inside `settling`. */
export function isSettling(): boolean {
  return depth > 0;
}
