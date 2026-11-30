/**
 * sculptedEdits.rebuild.ts -- the incremental rebuild of a sculpted half.
 *
 * The coarse shell is a chain of stages, each a pure function of the one before and its own inputs:
 *   plate    <- the socket poses, the socket body, the thumb and notch maps;
 *   walls    <- the plate, the thickness, the mounting mode: the rim, the two skins, the feet,
 *               the floor or the lip, the one constructor call (`sculptedWalls.build.ts`);
 *   mounting <- the walls, the screw and baseplate inputs: the bosses placed, the baseplate.
 * The sculpted build's worker keeps one `SculptedStageCache` per half (`sculptedShell.workerJobs.ts`), one value a
 * stage. The values are plain data, so nothing held here owns a WASM handle.
 *
 * A stage is kept in one of two ways.
 *   - EXACTLY: its key string and the stage before it (the object itself) are those of its last run. The value is then
 *     the one a run on these inputs would make. Every build keeps a stage this way, and the build of the real solid
 *     (the finish pass, the checks, the export) keeps one in no other.
 *   - BY WHAT IT READS, the screen's build only: the stage tells how far what it reads now stands from what its kept
 *     value was built for (`StageRead.movedMm`), and under `SCREEN_KEEP_MM` the value is kept, whatever object carries
 *     what it reads. The measure is taken against what the kept value was BUILT FOR, which a kept stage never
 *     writes over, so small moves do not add up: the value on screen is never further than the tolerance from its own
 *     inputs. A value kept this way is the screen's alone (`StageRun.exact` false).
 * A stage that is built records what it was built for (`StageRead.reads`), in either kind of build.
 *
 * The mounting stage is not run in a live frame: while anything moves the half shows the walls alone, and the mounting
 * stage runs when that frame lands and nothing newer waits for the half (`sculptedShell.hook.ts`); a live frame takes
 * it only when the cache already holds it (`holds`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';

/** The printer's resolution, mm: on screen a part is kept while what it reads stands nearer than this to what it was
 * built for. Nothing that moves less shows on a printed board. */
export const SCREEN_KEEP_MM = BUILD_TOLERANCE_MM;

/** One cached stage: the key it was run under, the upstream objects it read, what it was built for, and its value. */
interface StageEntry {
  key: string;
  deps: readonly unknown[];
  reads: unknown;
  value: unknown;
}

/** What a stage reads, for the screen's keep (see the header). */
export interface StageRead<T, R> {
  /** What this build's stage reads: recorded with the value when the stage is built. */
  reads: R;
  /** The screen's build only: how far `reads` stands from what the kept `value` was built for, mm; `Infinity` where
   * the two cannot be compared. Absent: the stage is kept exactly or built. */
  movedMm?: (builtFor: R, value: T) => number;
}

/** A stage's value and how the build came by it. */
export interface StageRun<T> {
  value: T;
  /** Not built by this call. */
  reused: boolean;
  /** Built by this call, or kept exactly: the value a run on these very inputs makes. False for a value the screen
   * kept by what it reads. */
  exact: boolean;
  /** How far what the stage reads stands from what the value was built for, mm: 0 for a value built or kept exactly. */
  movedMm: number;
}

export interface SculptedStageCache {
  /**
   * The stage's value: the cached one when `key` and `deps` match its last run (the deps by identity), or, with
   * `read.movedMm`, when what it reads moved less than `SCREEN_KEEP_MM` from what the cached value was built for; else
   * `compute()`, which is then kept in its place.
   */
  stage<T, R = undefined>(name: string, key: string, deps: readonly unknown[], compute: () => T, read?: StageRead<T, R>): StageRun<T>;
  /** Whether `stage(name, key, deps, ..., read)` would hand its cached value back (a live frame asks before it runs
   * the mounting stage, and runs it only when it costs nothing). */
  holds<T, R = undefined>(name: string, key: string, deps: readonly unknown[], read?: StageRead<T, R>): boolean;
  /** The value a stage last produced, whatever its key (the plate stage reads its last plate to test
   * whether a map change moves anything). */
  last<T>(name: string): T | null;
  /** Every stage dropped: the next build runs each one. */
  clear(): void;
}

export function createSculptedStageCache(): SculptedStageCache {
  const entries = new Map<string, StageEntry>();
  const exactly = (hit: StageEntry, key: string, deps: readonly unknown[]): boolean =>
    hit.key === key && hit.deps.length === deps.length && hit.deps.every((d, i) => d === deps[i]);
  /** How far the stage's reads stand from the entry's, mm; `null` where the screen's keep does not apply. */
  const movedOf = <T, R>(hit: StageEntry, read: StageRead<T, R> | undefined): number | null =>
    (read?.movedMm ? read.movedMm(hit.reads as R, hit.value as T) : null);
  return {
    stage<T, R = undefined>(name: string, key: string, deps: readonly unknown[], compute: () => T, read?: StageRead<T, R>): StageRun<T> {
      const hit = entries.get(name);
      if (hit) {
        if (exactly(hit, key, deps)) return { value: hit.value as T, reused: true, exact: true, movedMm: 0 };
        const movedMm = movedOf(hit, read);
        if (movedMm !== null && movedMm < SCREEN_KEEP_MM) return { value: hit.value as T, reused: true, exact: false, movedMm };
      }
      const value = compute();
      entries.set(name, { key, deps, reads: read?.reads, value });
      return { value, reused: false, exact: true, movedMm: 0 };
    },
    holds<T, R = undefined>(name: string, key: string, deps: readonly unknown[], read?: StageRead<T, R>) {
      const hit = entries.get(name);
      if (!hit) return false;
      if (exactly(hit, key, deps)) return true;
      const movedMm = movedOf(hit, read);
      return movedMm !== null && movedMm < SCREEN_KEEP_MM;
    },
    last<T>(name: string) {
      const hit = entries.get(name);
      return hit ? (hit.value as T) : null;
    },
    clear() {
      entries.clear();
    },
  };
}

/** 1e-4 mm (and 1e-4 of a unit rotation entry), as the stamp rounds. */
const q = (value: number): string => (Math.round(value * 10000) / 10000).toFixed(4);

/** The socket poses as one string (the stamp's rounding), a part's own socket with its GLB and its hole's size and corner, each key's own switch and
 * cap (the plate's lean and web clip read them). */
export function socketPosesKey(sockets: readonly SocketCriticalPoints3D[]): string {
  return sockets.map((s) => `${s.keyId}${s.ownBand ? `@${s.ownBand.path}:${q(s.ownBand.widthXMm)}x${q(s.ownBand.lengthYMm)}r${q(s.ownBand.cornerMm)}` : ''}#${s.switchType}/${s.keycapProfile ?? ''}:${s.worldMatrix.elements.map(q).join(',')}`).join(';');
}

/** A map's entries as one string, sorted by key. */
export function modesKey(modes: Record<string, string>): string {
  return Object.keys(modes).sort().map((k) => `${k}=${modes[k]}`).join(',');
}

/**
 * The entries of `stored` that name something the plate has (`present`: the notch names its walk found); an
 * entry for a notch that is not there does nothing.
 */
function presentModes<M extends string>(stored: Record<string, M>, present: Iterable<string>): Record<string, M> {
  const out: Record<string, M> = {};
  for (const k of present) if (k in stored) out[k] = stored[k];
  return out;
}

/** The map a build on `verdict` would use with `stored` applied. */
export function usedModes<M extends string>(verdict: Record<string, M>, stored: Record<string, M>): Record<string, M> {
  return { ...verdict, ...presentModes(stored, Object.keys(verdict)) };
}
