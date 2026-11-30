/**
 * BodyLane.client.ts -- the main thread's side of a body's workers (the wrist rest's and the wedge's): one worker for
 * each half, so no body's Manifold call runs on the main thread or in the case's own workers, and a body's rebuild
 * never waits on the case.
 *
 *   - One lane per half, started at its first job: a worker with its own Manifold heap.
 *   - Queue depth one, latest wins: a lane runs one job at a time and holds at most one waiting; a newer job takes
 *     the waiting one's place, and the job whose place it takes gets no answer. A running job is not cancelled; its
 *     answer goes unread when its asker has released it.
 *   - A worker that fails (it cannot load, it dies, or a reply of its cannot be read) answers its running job as a
 *     failed build naming that, and the lane starts a fresh worker for the next job.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { BodyBuild, BodyFromWorker, BodyToWorker } from './BodyLane.protocol';

/** What a body gives its lane: how to start its worker (the `new Worker(new URL(...))` stays in the body's own file so
 * the bundler finds the worker's module), its name in a failure's words, and a failed build made from those words. */
export interface BodyLaneSpec<B extends BodyBuild> {
  startWorker: () => Worker;
  /** The worker's name in a failure's words, e.g. "the rest's worker". */
  workerName: string;
  failed: (reason: string) => B;
}

interface Job<I, B> {
  id: number;
  input: I;
  answer: ((build: B) => void) | null;
}

class BodyLane<I, B extends BodyBuild> {
  private worker: Worker | null = null;
  private running: Job<I, B> | null = null;
  private waiting: Job<I, B> | null = null;
  private nextId = 1;

  constructor(private readonly spec: BodyLaneSpec<B>) {}

  /** Asks for a build of `input`; `answer` is called once with it unless the returned release is called first. */
  request(input: I, answer: (build: B) => void): () => void {
    const job: Job<I, B> = { id: this.nextId++, input, answer };
    this.waiting = job;
    this.pump();
    return () => { job.answer = null; };
  }

  private pump(): void {
    if (this.running || !this.waiting) return;
    this.running = this.waiting;
    this.waiting = null;
    const message: BodyToWorker<I> = { id: this.running.id, input: this.running.input };
    this.workerOf().postMessage(message);
  }

  /** The worker died or sent a reply that cannot be read: it is terminated, the running job is answered as failed, and
   * the next job starts a fresh worker. */
  private lost(worker: Worker, why: string): void {
    worker.terminate();
    if (this.worker !== worker) return;
    this.worker = null;
    const job = this.running;
    this.running = null;
    job?.answer?.(this.spec.failed(`${this.spec.workerName} ${why}`));
    this.pump();
  }

  private workerOf(): Worker {
    if (this.worker) return this.worker;
    const worker = this.spec.startWorker();
    worker.onmessage = (event: MessageEvent<BodyFromWorker<B>>) => {
      if (this.worker !== worker) return;
      const job = this.running;
      if (!job || job.id !== event.data.id) return;
      this.running = null;
      job.answer?.(event.data.build);
      this.pump();
    };
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      this.lost(worker, `stopped (${event.message || 'no message'})`);
    };
    worker.onmessageerror = () => this.lost(worker, 'answered with a reply that could not be read');
    this.worker = worker;
    return worker;
  }
}

/** The lanes of one kind of body, a half's on its own, made at the half's first request: asks the half's worker for a
 * build of `input`; `answer` is called once with it unless the returned release is called first (a newer request, an
 * unmount). */
export function bodyLanesOf<I, B extends BodyBuild>(spec: BodyLaneSpec<B>): (side: 'left' | 'right', input: I, answer: (build: B) => void) => () => void {
  const lanes = new Map<'left' | 'right', BodyLane<I, B>>();
  return (side, input, answer) => {
    const lane = lanes.get(side) ?? lanes.set(side, new BodyLane<I, B>(spec)).get(side)!;
    return lane.request(input, answer);
  };
}
