/**
 * TentBodyWorker.ts -- a half's wedge worker: a module worker, made only by `TentBodyWorker.client.ts`
 * (`new Worker(new URL(...), { type: 'module' })`); nothing imports it.
 *
 * It builds each job with `buildTentBody` (`BodyLane.host.ts` runs the jobs) and answers it as plain triangles. A build
 * that throws is answered as a failed one with the error's words and no triangles, so the half's wedge is still named.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { serveBodyJobs } from './BodyLane.host';
import { buildTentBody } from '../enclosure/tentBody';
import type { TentBodyBuild, TentBodyJobInput } from './TentBodyWorker.protocol';

serveBodyJobs<TentBodyJobInput, TentBodyBuild>(
  (input, manifold) => {
    const { solid } = buildTentBody(input, manifold);
    try {
      const mesh = solid.getMesh();
      const positions = new Float32Array(mesh.triVerts.length * 3);
      mesh.triVerts.forEach((vertex, i) => {
        for (let k = 0; k < 3; k++) positions[i * 3 + k] = mesh.vertProperties[vertex * mesh.numProp + k];
      });
      return { state: 'built', positions, deskZ: solid.boundingBox().min[2] };
    } finally {
      solid.delete();
    }
  },
  (err) => ({ state: 'failed', positions: new Float32Array(0), reason: err instanceof Error ? err.message : String(err) }),
);
