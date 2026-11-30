/**
 * BodyLane.host.ts -- a body's worker, the part every body shares: it loads its own Manifold module, builds each job it
 * is sent with the body's own build, in the order sent, and posts the build with its positions transferred. A build
 * that throws is answered as the body's failed one. Called once by the body's worker module
 * (`WristRestWorker.ts`, `TentBodyWorker.ts`), which only the body's client makes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { getManifold, type ManifoldModule } from '../manifold/manifoldInit';
import type { BodyBuild, BodyFromWorker, BodyToWorker } from './BodyLane.protocol';

/** The corner of the worker's global scope this file uses (the project's typings are the DOM's). */
interface WorkerScope<I, B extends BodyBuild> {
  onmessage: ((event: MessageEvent<BodyToWorker<I>>) => void) | null;
  postMessage(message: BodyFromWorker<B>, transfer: ArrayBuffer[]): void;
}

/** Serves the worker's jobs: `build` makes a body from a job's input on the worker's Manifold module, `thrown` makes
 * the failed build of an error it threw. */
export function serveBodyJobs<I, B extends BodyBuild>(build: (input: I, manifold: ManifoldModule) => B, thrown: (err: unknown) => B): void {
  const scope = self as unknown as WorkerScope<I, B>;
  // Loads at start; a failure is answered by the first job, which asks again (`getManifold` keeps no failed load).
  getManifold().catch(() => undefined);
  let queue: Promise<void> = Promise.resolve();
  scope.onmessage = (event) => {
    queue = queue.then(async () => {
      const { id, input } = event.data;
      let built: B;
      try {
        built = build(input, await getManifold());
      } catch (err) {
        built = thrown(err);
      }
      scope.postMessage({ id, build: built }, [built.positions.buffer as ArrayBuffer]);
    });
  };
}
