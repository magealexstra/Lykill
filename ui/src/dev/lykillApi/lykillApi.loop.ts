/**
 * lykillApi.loop.ts -- the app's long-poll: one `GET /poll` held open; a command is run, its outcome posted to
 * `/result`, and the next poll opened. Nothing on an interval while the channel is up.
 *
 * Stops while the document is hidden (the held poll is aborted) and resumes when it is visible again. A network
 * error or a bad reply is an outage, not a death: the dev server restarts, a phone's network blinks. The loop waits
 * (one second, doubling to a cap) and polls again until the channel answers, and the app runs on meanwhile. One
 * `console.warn` opens an outage and one line closes it; the `[ LOG ]` tab's capture keeps both.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useGeometryStore } from '@/stores/geometryStore';
import { runCommand } from './lykillApi.commands';
import { pollCommand, postResult } from './lykillApi.post';

/** The HUD's channel light. */
function channelUp(up: boolean): void {
  if (useGeometryStore.getState().devChannelUp !== up) useGeometryStore.setState({ devChannelUp: up });
}

const RETRY_FIRST_MS = 1000;
const RETRY_CAP_MS = 30000;

/** This page's stamp: a random id and the time it loaded, so the shell can tell which tab answered. */
const PAGE_STAMP = { id: Math.random().toString(36).slice(2, 8), loadedAt: new Date().toISOString().slice(11, 19) };

let running = false;
let held: AbortController | null = null;
let outage = false;

function isVisible(): boolean {
  return document.visibilityState === 'visible';
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

async function loop(): Promise<void> {
  running = true;
  let retryMs = RETRY_FIRST_MS;
  try {
    while (isVisible()) {
      held = new AbortController();
      try {
        const command = await pollCommand(held.signal);
        held = null;
        channelUp(true);
        if (outage) {
          outage = false;
          console.warn('[lykillApi] the dev channel is back');
        }
        retryMs = RETRY_FIRST_MS;
        // Every answer names the page it came from: more than one open tab polls the same queue, and a command is
        // answered by whichever polled first.
        if (command) await postResult(command.id, { ...await runCommand(command), page: PAGE_STAMP });
      } catch (err) {
        held = null;
        // An abort is the page hiding itself, not an outage.
        if (err instanceof DOMException && err.name === 'AbortError') break;
        channelUp(false);
        if (!outage) {
          outage = true;
          console.warn(`[lykillApi] the dev channel is down, retrying: ${err instanceof Error ? err.message : String(err)}`);
        }
        await wait(retryMs);
        retryMs = Math.min(retryMs * 2, RETRY_CAP_MS);
      }
    }
  } finally {
    held = null;
    running = false;
    channelUp(false);
  }
  // Hidden and shown again before the aborted poll settled: the visibility handler found the loop still running.
  if (isVisible()) void loop();
}

function onVisibility(): void {
  if (!isVisible()) held?.abort();
  else if (!running) void loop();
}

/** Starts the loop and its visibility rule; a second call does nothing. */
export function startCommandLoop(): void {
  if (running) return;
  document.addEventListener('visibilitychange', onVisibility);
  if (isVisible()) void loop();
}
