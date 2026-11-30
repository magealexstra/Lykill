/**
 * sculptedShell.workerClient.ts -- the main thread's side of the sculpted build's workers: one client for both
 * halves (`sculptedShellWorker()`), so no sculpted-half Manifold call runs on the main thread and the interface
 * never waits on a build.
 *
 *   - One worker per half: each half has its own lane, a worker with its own Manifold heap, so a key move on both
 *     halves builds them in parallel and the right half's frame does not queue behind the left's. A half's every job
 *     (its frame, mounting and the export's solid) runs on its lane; the worker holds that half's template and stage
 *     cache (`sculptedShell.workerJobs.ts`).
 *   - Queue depth one, latest wins, per lane: a worker runs one job at a time. The client holds at most one pending
 *     job per half; a newer request for the half takes its place (the older one does not answer), and it is sent when
 *     the half's worker answers the current one. A running job is not cancelled: its answer is handed over and the
 *     caller drops it if its stamp has moved on.
 *   - Queued jobs (`requestQueued`, the faceplate test fit an export asks for): kept apart from the latest-wins slot, in
 *     the order asked, never displaced and displacing nothing; each is sent ahead of the waiting job when the worker is
 *     free, and each is answered. A recycle fails them (the board they were asked on is gone); a death keeps them for
 *     the next worker.
 *   - Templates: a half's socket GLBs and variant (`setTemplate`) go to its worker at once, ahead of any job after
 *     them; the bytes are copied and transferred, and only when that worker does not hold that asset set.
 *   - Recycling: `attach(side, boardId)` on a board other than the client's terminates both workers, so the old WASM
 *     heaps go with them (nothing in them needs deleting); a half's fresh worker is started at once and gets its GLB
 *     bytes again and rebuilds its template and cache. A half's worker is also terminated once that half is not
 *     attached (a view of one half, a flat board).
 *   - Parts not sent again: a shell's case parts cross as a numbered set, a part the worker did not build again as
 *     `'kept'`. The client holds the last set it received from each worker, names it on every job it sends, and
 *     hands each shell on with its parts whole, a kept part being the very arrays of the set held; so the caller
 *     knows an unchanged part by its arrays. A worker dropped takes its set with it, and its replacement is told
 *     none is held, so the first shell it answers carries every part.
 *   - Discarded: a job the client lets go with no answer (a recycle takes the waiting job and a running one; `forget`
 *     takes the same) is told so (`discarded`), so the caller does not keep it as an outstanding ask.
 *   - Errors: a job that throws answers with its error.
 *   - Death: a worker that dies (an error event, a message it could not read) or whose module aborted is terminated, with
 *     everything it held.
 *     The half's template is reported unmade with the death as its error, so the caller names the failure; the
 *     running job fails with the same error; a waiting job is an ask already made, and goes to a new worker at once.
 *     Without one, no worker starts until the half's next ask (`wake`, or a job), which sends the template first.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ShellMeshArrays } from './sculptedShell.geometry';
import type {
  SculptedFromWorker,
  SculptedJob,
  SculptedJobEnvelope,
  SculptedJobResults,
  SculptedJobResultsOnWire,
  SculptedPartOnWire,
  SculptedShellOnScreen,
  SculptedShellOnWire,
  SculptedSide,
  SculptedTemplateGlbs,
  SculptedTemplateMade,
  SculptedTemplateSpec,
  SculptedToWorker,
} from './sculptedShell.workerProtocol';
import { errorFromWire } from './sculptedShell.workerProtocol';
import { appendLog } from '@/stores/logStore';
import type { SculptedCaseParts } from './sculptedShell.buildTypes';

/** A worker that was lost (it died, its module aborted, a message could not be read), not a job that threw: the cause is
 * the worker's, never told to be the board's geometry, so the bar withholds the stage rather than count an error. */
export class SculptedWorkerLostError extends Error {}

/** What a request is told: the result (`null`: the worker held no template for it), or the error; or that the client
 * let it go without an answer (`discarded`: a recycle or the half leaving took it), so the caller holds nothing
 * for it any more. */
export interface SculptedJobHandlers<K extends SculptedJob['kind']> {
  done: (result: SculptedJobResults[K] | null) => void;
  fail: (err: Error) => void;
  discarded?: () => void;
}

interface Request {
  envelope: SculptedJobEnvelope;
  done: (result: unknown) => void;
  fail: (err: Error) => void;
  /** Told when the client lets the job go with no answer (`drop`, `forget`). */
  discarded?: () => void;
  /** A queued job (`requestQueued`): always answered, never silenced by `forget`. */
  queued?: boolean;
}

interface HalfTemplate {
  spec: SculptedTemplateSpec;
  glbs: SculptedTemplateGlbs;
  onMade: (made: SculptedTemplateMade | null, err: Error | null) => void;
}

/** A half's worker and its queue. */
interface Lane {
  worker: Worker | null;
  /** The halves attached on the client's board (a remount attaches before its release has run). */
  users: number;
  running: Request | null;
  pending: Request | null;
  /** The queued jobs (`requestQueued`), in the order asked. */
  queued: Request[];
  template: HalfTemplate | null;
  /** The asset set this worker holds (its bytes were sent and not refused). */
  held: string | null;
  /** The case parts of the last shell this worker answered with, whole, and their set's number: a part the worker
   * marks kept is taken from here. */
  parts: { id: number; parts: SculptedCaseParts } | null;
}

const SIDES: SculptedSide[] = ['left', 'right'];

const newLane = (): Lane => ({ worker: null, users: 0, running: null, pending: null, queued: [], template: null, held: null, parts: null });

const copyGlbs = (glbs: SculptedTemplateGlbs): { glbs: SculptedTemplateGlbs; transfer: ArrayBuffer[] } => {
  const transfer: ArrayBuffer[] = [];
  const copy = (g: SculptedTemplateGlbs['bodies'][number]) => {
    const buffer = g.buffer.slice(0);
    transfer.push(buffer);
    return { url: g.url, buffer };
  };
  return { glbs: { bodies: glbs.bodies.map(copy) }, transfer };
};

export class SculptedShellWorkerClient {
  private boardId: string | null = null;
  private nextId = 1;
  private lanes: Record<SculptedSide, Lane> = { left: newLane(), right: newLane() };

  constructor(private readonly makeWorker: () => Worker) {}

  /** The half on `boardId` uses its worker; another board than the client's recycles both. Returns the release. */
  attach(side: SculptedSide, boardId: string): () => void {
    if (this.boardId !== boardId) {
      SIDES.forEach((s) => this.drop(s));
      this.boardId = boardId;
    }
    const lane = this.lanes[side];
    lane.users++;
    // The fresh worker loads its module while the board's first render settles.
    this.ensureWorker(side);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      lane.users--;
      // A release followed at once by an attach (a remount) keeps the worker.
      setTimeout(() => {
        if (lane.users > 0) return;
        this.drop(side);
        lane.template = null;
        if (SIDES.every((s) => this.lanes[s].users === 0)) this.boardId = null;
      }, 0);
    };
  }

  /** The half's template from these assets; `onMade` hears the worker's answer for it (again after a recycle). */
  setTemplate(side: SculptedSide, spec: SculptedTemplateSpec, glbs: SculptedTemplateGlbs, onMade: HalfTemplate['onMade']): void {
    const lane = this.lanes[side];
    lane.template = { spec, glbs, onMade };
    if (lane.worker) this.postTemplate(side);
    else this.ensureWorker(side);
  }

  /** Whether a job of the half waits to be sent. */
  hasPending(side: SculptedSide): boolean {
    return this.lanes[side].pending !== null;
  }

  /** The half is asked for something: it gets a worker if it has none (a dead one gets its successor here, not
   * at the death), and the worker is sent the half's template. */
  wake(side: SculptedSide): void {
    this.ensureWorker(side);
  }

  /** Asks for a job; it takes the place of any of the half's that waits. Returns the withdrawal: a job not yet
   * sent is cancelled (true), one already sent still answers (false). */
  request<K extends SculptedJob['kind']>(
    side: SculptedSide,
    templateKey: string,
    job: Extract<SculptedJob, { kind: K }>,
    handlers: SculptedJobHandlers<K>,
  ): () => boolean {
    const req: Request = {
      envelope: { id: this.nextId++, side, templateKey, partsHeld: null, job },
      done: (r) => handlers.done(r as SculptedJobResults[K] | null),
      fail: handlers.fail,
      discarded: handlers.discarded,
    };
    const lane = this.lanes[side];
    lane.pending = req;
    this.pump(side);
    return () => {
      if (lane.pending !== req) return false;
      lane.pending = null;
      return true;
    };
  }

  /** Asks for a queued job (see the header): it waits behind the running job only, never takes the waiting job's place
   * and is never displaced by one, and is always answered (its result, or why not). */
  requestQueued<K extends SculptedJob['kind']>(
    side: SculptedSide,
    templateKey: string,
    job: Extract<SculptedJob, { kind: K }>,
    handlers: SculptedJobHandlers<K>,
  ): void {
    const lane = this.lanes[side];
    lane.queued.push({
      envelope: { id: this.nextId++, side, templateKey, partsHeld: null, job },
      done: (r) => handlers.done(r as SculptedJobResults[K] | null),
      fail: handlers.fail,
      queued: true,
    });
    this.pump(side);
  }

  /** The half has left: its waiting job is cancelled and a running one's answer is not handed over (a queued job's is);
   * each is told it was discarded. */
  forget(side: SculptedSide): void {
    const lane = this.lanes[side];
    const waiting = lane.pending;
    lane.pending = null;
    waiting?.discarded?.();
    if (lane.running && !lane.running.queued) {
      const { discarded } = lane.running;
      lane.running = { ...lane.running, done: () => {}, fail: () => {}, discarded: undefined };
      discarded?.();
    }
  }

  private pump(side: SculptedSide): void {
    const lane = this.lanes[side];
    if (lane.running) return;
    const req = lane.queued.shift() ?? lane.pending;
    if (!req) return;
    if (req === lane.pending) lane.pending = null;
    const worker = this.ensureWorker(side);
    lane.running = req;
    // The parts held are named as the job leaves: every answer before it has arrived (one job runs at a time); a new
    // worker holds none, and is told so.
    worker.postMessage({ kind: 'job', envelope: { ...req.envelope, partsHeld: lane.parts?.id ?? null } } satisfies SculptedToWorker);
  }

  /** A shell as the worker posted it, with its parts whole: each kept part taken from the set held, which this
   * shell's parts then replace. Throws if a part is marked kept that is not held. */
  private whole(side: SculptedSide, shell: SculptedShellOnWire): SculptedShellOnScreen {
    const lane = this.lanes[side];
    const held = lane.parts?.parts ?? null;
    const take = (part: SculptedPartOnWire, kept: ShellMeshArrays | null | undefined): ShellMeshArrays => {
      if (part !== 'kept') return part;
      if (!kept) throw new Error(`sculpted worker (${side}): a case part was marked kept that the main thread does not hold`);
      return kept;
    };
    const { id, plate, walls, bosses, baseplate } = shell.parts;
    const parts: SculptedCaseParts = {
      plate: take(plate, held?.plate),
      walls: walls ? take(walls, held?.walls) : null,
      bosses: bosses.map((boss, i) => take(boss, held?.bosses[i])),
      baseplate: baseplate ? take(baseplate, held?.baseplate) : null,
    };
    lane.parts = { id, parts };
    return { ...shell, parts };
  }

  /** A job's answer as the caller is handed it: a shell's parts whole (`whole`). */
  private answer(side: SculptedSide, kind: SculptedJob['kind'], result: unknown): unknown {
    if (result === null) return null;
    if (kind === 'build') return this.whole(side, result as SculptedJobResultsOnWire['build']);
    if (kind === 'faceplate') return result;
    const exported = result as SculptedJobResultsOnWire['export'];
    return { ...exported, shell: this.whole(side, exported.shell) };
  }

  private ensureWorker(side: SculptedSide): Worker {
    const lane = this.lanes[side];
    if (lane.worker) return lane.worker;
    const worker = this.makeWorker();
    worker.onmessage = (event: MessageEvent<SculptedFromWorker>) => this.receive(side, worker, event.data);
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      this.died(side, worker, new SculptedWorkerLostError(`sculpted worker (${side}) died: ${event.message || 'no message'}`));
    };
    worker.onmessageerror = () => this.died(side, worker, new SculptedWorkerLostError(`sculpted worker (${side}): a message could not be read`));
    lane.worker = worker;
    lane.held = null;
    if (lane.template) this.postTemplate(side);
    return worker;
  }

  private postTemplate(side: SculptedSide): void {
    const lane = this.lanes[side];
    const t = lane.template;
    if (!t || !lane.worker) return;
    const send = lane.held !== t.spec.assetKey;
    const copied = send ? copyGlbs(t.glbs) : null;
    lane.held = t.spec.assetKey;
    const message: SculptedToWorker = { kind: 'template', side, spec: t.spec, glbs: copied?.glbs ?? null };
    lane.worker.postMessage(message, copied?.transfer ?? []);
  }

  private receive(side: SculptedSide, worker: Worker, message: SculptedFromWorker): void {
    const lane = this.lanes[side];
    if (worker !== lane.worker) return;
    if (message.error) appendLog({ level: 'error', source: 'worker', message: `${side}: ${message.error.error}` });
    if (message.kind === 'template') {
      const t = lane.template;
      if (message.error) lane.held = null;
      if (!t || t.spec.key !== message.key) return;
      t.onMade(message.made, message.error ? errorFromWire(message.error) : null);
      return;
    }
    const req = lane.running;
    if (!req || req.envelope.id !== message.id) return;
    lane.running = null;
    if (message.fatal) {
      const template = lane.template;
      this.drop(side, true);
      template?.onMade(null, new SculptedWorkerLostError(`sculpted worker (${side}) aborted`));
    }
    if (message.error) {
      req.fail(errorFromWire(message.error));
    } else {
      let result: unknown;
      let failed: Error | null = null;
      try {
        result = this.answer(side, req.envelope.job.kind, message.result);
      } catch (err) {
        failed = err instanceof Error ? err : new Error(String(err));
      }
      if (failed) req.fail(failed);
      else req.done(result);
    }
    this.pump(side);
  }

  private died(side: SculptedSide, worker: Worker, err: Error): void {
    const lane = this.lanes[side];
    if (worker !== lane.worker) return;
    appendLog({ level: 'error', source: 'worker', message: err.message });
    const req = lane.running;
    const template = lane.template;
    this.drop(side, true);
    // The new worker holds no template: the half's builder is unmade until the next ask makes it again.
    template?.onMade(null, err);
    req?.fail(err);
    this.pump(side);
  }

  /** Terminates the half's worker; a running job is not answered (a queued one fails on a recycle; after a death the
   * caller fails it). On a recycle the waiting job goes too (it is of the old board) and the queued jobs fail; after a
   * death they go to the next worker. */
  private drop(side: SculptedSide, keepPending = false): void {
    const lane = this.lanes[side];
    lane.worker?.terminate();
    lane.worker = null;
    const running = lane.running;
    lane.running = null;
    if (!keepPending) {
      const waiting = lane.pending;
      lane.pending = null;
      const queued = running?.queued ? [running, ...lane.queued] : lane.queued;
      lane.queued = [];
      queued.forEach((req) => req.fail(new Error(`sculpted worker (${side}): the board or the half changed before the job ran`)));
      // The waiting job and a running screen job never answer: their callers are told, or each would stay an
      // outstanding ask that no later ask for the same stamp could replace.
      waiting?.discarded?.();
      if (running && !running.queued) running.discarded?.();
    }
    lane.held = null;
    lane.parts = null;
  }
}

let shared: SculptedShellWorkerClient | null = null;

/** The one worker client both halves share. */
export function sculptedShellWorker(): SculptedShellWorkerClient {
  if (!shared) {
    shared = new SculptedShellWorkerClient(() => new Worker(new URL('./sculptedShell.worker.ts', import.meta.url), { type: 'module' }));
  }
  return shared;
}
