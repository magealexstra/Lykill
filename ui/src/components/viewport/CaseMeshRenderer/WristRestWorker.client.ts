/**
 * WristRestWorker.client.ts -- the main thread's side of the rest workers: the rest's lanes, one for each half
 * (`BodyLane.client.ts` says how a lane runs).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { bodyLanesOf } from './BodyLane.client';
import type { WristRestBuild } from './WristRestSolid';
import type { WristRestJobInput } from './WristRestWorker.protocol';

/** Asks the half's rest worker for a build of `input`; `answer` is called once with it unless the returned release
 * is called first (a newer request, an unmount). */
export const requestWristRest = bodyLanesOf<WristRestJobInput, WristRestBuild>({
  startWorker: () => new Worker(new URL('./WristRestWorker.ts', import.meta.url), { type: 'module' }),
  workerName: "the rest's worker",
  failed: (reason) => ({ state: 'failed', positions: new Float32Array(0), pivot: null, reason }),
});
