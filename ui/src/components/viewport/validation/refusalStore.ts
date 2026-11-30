/**
 * refusalStore.ts -- a small external store of why a file act of the board was refused or failed, for the collisions
 * bar: the lines of the last refusal and the board it was for. An act publishes its lines and clears them when an act
 * of that board goes through; the bar lists each line while that board is shown (`useViewportValidation`). Nothing
 * was written when a line stands. One store per kind of act (`saveRefusal.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';

/** The board an act was for and the reasons it was refused. */
export interface Refusal {
  boardId: string;
  lines: readonly string[];
}

/** One store: `publish` sets the reasons (`null`, or a refusal with no lines, clears them), `useRefusal` follows them. */
export function createRefusalStore(): { publish: (next: Refusal | null) => void; useRefusal: () => Refusal | null } {
  let current: Refusal | null = null;
  const listeners = new Set<() => void>();
  return {
    publish: (next) => {
      const incoming = next && next.lines.length > 0 ? next : null;
      if (incoming === current) return;
      current = incoming;
      listeners.forEach((listener) => listener());
    },
    useRefusal: () => useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
      () => current,
      () => null,
    ),
  };
}
