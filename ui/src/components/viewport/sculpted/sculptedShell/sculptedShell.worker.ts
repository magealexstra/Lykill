/**
 * sculptedShell.worker.ts -- the sculpted build's worker: a module worker, made only by
 * `sculptedShell.workerClient.ts` (`new Worker(new URL(...), { type: 'module' })`); nothing imports it.
 *
 * A thin shell over `sculptedShell.workerJobs.ts`: it loads its own Manifold module (`getManifold`, one per
 * worker, so a recycled worker starts on a fresh heap), takes the messages in order, one at a time (a template
 * waits for the job before it), and posts each answer with its typed arrays transferred
 * (`sculptedShell.workerProtocol.ts`). A job or a template that throws posts its error; the worker stays up.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { getManifold } from '../../manifold/manifoldInit';
import { createSculptedWorkerState, runSculptedJob, setSculptedTemplate, type SculptedWorkerState } from './sculptedShell.workerJobs';
import { errorOnWire, transferableCopy, type SculptedFromWorker, type SculptedToWorker } from './sculptedShell.workerProtocol';

/** The corner of the worker's global scope this file uses (the project's typings are the DOM's). */
interface WorkerScope {
  onmessage: ((event: MessageEvent<SculptedToWorker>) => void) | null;
  postMessage(message: SculptedFromWorker, transfer: ArrayBuffer[]): void;
}

const scope = self as unknown as WorkerScope;
let state: Promise<SculptedWorkerState> | null = null;

/** The worker's state on its Manifold module, made on first use and kept; a load that failed is not kept, so the next
 * job or template asks again (one load per ask, none by itself). */
function stateOf(): Promise<SculptedWorkerState> {
  if (state) return state;
  const made: Promise<SculptedWorkerState> = getManifold().then(createSculptedWorkerState).catch((err: unknown) => {
    if (state === made) state = null;
    throw err;
  });
  state = made;
  return made;
}
// Loads at start, as before; a failure is answered by the first job or template that needs the state.
stateOf().catch(() => undefined);
let queue: Promise<void> = Promise.resolve();

async function handle(message: SculptedToWorker): Promise<void> {
  if (message.kind === 'template') {
    const { side, spec } = message;
    try {
      const made = setSculptedTemplate(await stateOf(), side, spec, message.glbs);
      scope.postMessage({ kind: 'template', side, key: spec.key, made, error: null }, []);
    } catch (err) {
      scope.postMessage({ kind: 'template', side, key: spec.key, made: null, error: errorOnWire(err) }, []);
    }
    return;
  }
  const { id, side } = message.envelope;
  try {
    const { value, transfer } = transferableCopy(runSculptedJob(await stateOf(), message.envelope));
    scope.postMessage({ kind: 'job', id, side, result: value, error: null, fatal: false }, transfer);
  } catch (err) {
    scope.postMessage({ kind: 'job', id, side, result: null, error: errorOnWire(err), fatal: moduleAborted(err) }, []);
  }
}

/** An error the module cannot come back from (an Emscripten abort, out of memory among them): every later call
 * would fail too, so the client recreates the worker. */
function moduleAborted(err: unknown): boolean {
  return err instanceof WebAssembly.RuntimeError || /\bAborted\(/.test(String(err));
}

scope.onmessage = (event) => {
  queue = queue.then(() => handle(event.data));
};
