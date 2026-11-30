/**
 * hardwareGauge.misses.ts -- the measured clearances the last written gauge misses. A Create clears them as it starts
 * and, when it writes a gauge, sets the misses that gauge was written with. The gauge belongs to no board, so they stand
 * in no half's lines of the bar: each is written to the log as an error (`logReadout.appFaults.ts`, from
 * `useViewportValidation`) on each gauge written and each board load, until the next Create.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useSyncExternalStore } from 'react';

/** The gauge file written and each measured clearance in it that misses its rule. */
export interface GaugeMisses {
  fileName: string;
  misses: readonly string[];
}

let current: GaugeMisses | null = null;
const listeners = new Set<() => void>();

/** The written gauge's misses; `null`, or a gauge with none, clears them. */
export function publishGaugeMisses(next: GaugeMisses | null): void {
  const incoming = next && next.misses.length > 0 ? next : null;
  if (incoming === current) return;
  current = incoming;
  listeners.forEach((listener) => listener());
}

/** The last written gauge's misses, following them as they change. */
export function useGaugeMisses(): GaugeMisses | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    () => current,
    () => null,
  );
}
