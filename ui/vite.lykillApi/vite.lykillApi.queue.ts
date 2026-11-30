/**
 * vite.lykillApi -- queue: the commands waiting for the app, the polls waiting for a command, the results waiting
 * for their caller. Nothing runs on an interval: every timer belongs to one held request.
 *
 * A command goes to the first held poll, or waits in the queue for the next one. Its caller waits up to
 * `RESULT_WAIT_MS` for the app's result; past that it gets `{ timeout: true }` and a command still in the queue is
 * dropped, so it never runs after its caller gave up. A poll whose connection closes leaves the waiting list.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ServerResponse } from 'http';
import { POLL_HOLD_MS, RESULT_WAIT_MS, type Json, type LykillCommand } from './vite.lykillApi.types';

interface Waiter {
  deliver: (command: LykillCommand | null) => void;
}

export interface CommandQueue {
  /** Queues a command; resolves with the app's result, or `{ timeout: true }`. */
  run(name: string, args: string[]): Promise<Json>;
  /** The app's long-poll: resolves with the next command, or null after `POLL_HOLD_MS`. */
  poll(res: ServerResponse): Promise<LykillCommand | null>;
  /** The app's result for command `id`; false when nobody waits for it any more. */
  settle(id: number, result: Json): boolean;
}

export function createCommandQueue(): CommandQueue {
  let nextId = 1;
  const queued: LykillCommand[] = [];
  const waiters: Waiter[] = [];
  const callers = new Map<number, (result: Json) => void>();

  return {
    run(name, args) {
      const command: LykillCommand = { id: nextId++, name, args };
      return new Promise<Json>((resolve) => {
        const timer = setTimeout(() => {
          callers.delete(command.id);
          const at = queued.indexOf(command);
          if (at >= 0) queued.splice(at, 1);
          resolve({ timeout: true });
        }, RESULT_WAIT_MS);
        callers.set(command.id, (result) => {
          clearTimeout(timer);
          callers.delete(command.id);
          resolve(result);
        });
        const waiter = waiters.shift();
        if (waiter) waiter.deliver(command);
        else queued.push(command);
      });
    },

    poll(res) {
      const ready = queued.shift();
      if (ready) return Promise.resolve(ready);
      return new Promise<LykillCommand | null>((resolve) => {
        const waiter: Waiter = {
          deliver: (command) => {
            clearTimeout(timer);
            const at = waiters.indexOf(waiter);
            if (at >= 0) waiters.splice(at, 1);
            resolve(command);
          },
        };
        const timer = setTimeout(() => waiter.deliver(null), POLL_HOLD_MS);
        // The page reloaded or hid itself: this poll can take no command.
        res.on('close', () => { if (!res.writableEnded) waiter.deliver(null); });
        waiters.push(waiter);
      });
    },

    settle(id, result) {
      const caller = callers.get(id);
      if (!caller) return false;
      caller(result);
      return true;
    },
  };
}
