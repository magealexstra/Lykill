/**
 * vite.lykillApi -- types: the channel's records and its timings.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type Json = Record<string, unknown>;

/** One queued command, as the app's poll receives it. */
export interface LykillCommand {
  id: number;
  name: string;
  args: string[];
}

/** How long `POST /command` waits for the app's result before it answers `{ timeout: true }`, ms. */
export const RESULT_WAIT_MS = 10_000;

/** How long `GET /poll` is held open with no command before it answers `{}`, ms. */
export const POLL_HOLD_MS = 30_000;

/** The largest body the channel reads (a pose block or a log), bytes. */
export const MAX_BODY_BYTES = 4 * 1024 * 1024;

export class LykillApiError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
