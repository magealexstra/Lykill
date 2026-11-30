/**
 * TentBodyWorker.client.ts -- the main thread's side of the wedge workers: the wedge's lanes, one for each half
 * (`BodyLane.client.ts` says how a lane runs).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { bodyLanesOf } from './BodyLane.client';
import type { TentBodyBuild, TentBodyJobInput } from './TentBodyWorker.protocol';

/** Asks the half's wedge worker for a build of `input`; `answer` is called once with it unless the returned release
 * is called first (a newer request, an unmount). */
export const requestTentBody = bodyLanesOf<TentBodyJobInput, TentBodyBuild>({
  startWorker: () => new Worker(new URL('./TentBodyWorker.ts', import.meta.url), { type: 'module' }),
  workerName: "the wedge's worker",
  failed: (reason) => ({ state: 'failed', positions: new Float32Array(0), reason }),
});
