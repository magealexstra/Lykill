/**
 * sculptedEdits.maps.ts -- the notch map: the user's hand toggles over the plate's rule (the rule decides
 * every build).
 *
 * The plate's notch walk (`sculptedPlate.map.ts`) gives a verdict per notch on every build, from the current
 * sockets: a key move re-runs it and may flip a mode, and the plate at a given pose builds the same whatever
 * built before it. The store keeps, per half and tied to its board (`SculptedModeMap`), only what the user
 * toggled by hand; the plate build lays those entries over the verdicts, the way key edits sit on top of the
 * pose. A build never writes the store.
 *
 * Pure: no store state, no three.js, no WASM.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SculptedModeMap } from '@/types/keyboardTypes.sculptedEdits';

/** The toggles a stored map gives the plate build on `boardId`: its modes, or none when it was written
 * on another board (or not at all). */
export function modesForBoard<M extends string>(stored: SculptedModeMap<M> | null | undefined, boardId: string): Record<string, M> {
  return stored && stored.boardId === boardId ? stored.modes : {};
}

/** A stable string of the entries that apply on `boardId`, for the stamp. */
export function sculptedModeMapSignature<M extends string>(stored: SculptedModeMap<M> | null | undefined, boardId: string): string {
  const modes = modesForBoard(stored, boardId);
  const keys = Object.keys(modes).sort();
  return keys.length ? keys.map((k) => `${k}=${modes[k]}`).join(',') : 'rule';
}
