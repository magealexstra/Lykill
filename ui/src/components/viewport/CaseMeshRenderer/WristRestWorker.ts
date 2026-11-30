/**
 * WristRestWorker.ts -- a half's rest worker: a module worker, made only by `WristRestWorker.client.ts`
 * (`new Worker(new URL(...), { type: 'module' })`); nothing imports it.
 *
 * It builds each job with `buildWristRestSolid` (`BodyLane.host.ts` runs the jobs). A build that throws is answered
 * as a failed one with the error's words, where it was thrown and no surface, so the half's rest is still named.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { serveBodyJobs } from './BodyLane.host';
import { buildWristRestSolid, thrownAt, type WristRestBuild } from './WristRestSolid';
import type { WristRestJobInput } from './WristRestWorker.protocol';

serveBodyJobs<WristRestJobInput, WristRestBuild>(
  (input, manifold) => buildWristRestSolid(input.contour, input.floorZ, input.caseFrontHeightMm, input.params, input.pose, manifold, input.startShift),
  (err) => ({ state: 'failed', positions: new Float32Array(0), pivot: null, reason: `the build threw (${err instanceof Error ? err.message : String(err)})${thrownAt(err)}` }),
);
