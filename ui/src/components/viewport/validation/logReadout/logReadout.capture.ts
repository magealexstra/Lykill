/**
 * logReadout.capture.ts -- the log's capture, always on and shipped.
 *
 * `installLogCapture` runs once from `main.tsx` before the app mounts: the window's error event, unhandled
 * rejections, and `console.error` / `console.warn` (wrapped, the original still called). The geometry worker's error
 * messages call `appendLog` themselves; the engine's banner notes come through `noteBoardWarnings`, and the faults that
 * belong to no board through `logReadout.appFaults.ts`. Each only appends to `logStore` (a ring of 500); no work is done
 * for the tab until it opens.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { appendLog } from '@/stores/logStore';
import type { LogEntryInput } from './logReadout.types';

let installed = false;
/** True while a capture is appending, so a log call made by the capture's own path cannot loop. */
let capturing = false;

function safely(input: LogEntryInput): void {
  if (capturing) return;
  capturing = true;
  try {
    appendLog(input);
  } catch (err) {
    // The log must never break the app, and its own failure is not lost: it goes to the browser's console (the wrapped
    // `console.error` skips the capture while `capturing` holds, so this cannot loop).
    console.error('The log could not append an entry:', input.message, err);
  } finally {
    capturing = false;
  }
}

function plainOrArray(value: object): boolean {
  return Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype;
}

/** One console argument as text: a string as is, an Error by its message, a plain object or array as JSON. */
function argText(arg: unknown): string {
  if (typeof arg === 'string') return arg;
  if (arg instanceof Error) return arg.message;
  if (typeof arg === 'object' && arg !== null && plainOrArray(arg)) {
    try {
      return JSON.stringify(arg) ?? String(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

function consoleEntry(level: 'error' | 'warn', args: unknown[]): LogEntryInput {
  const error = args.find((a): a is Error => a instanceof Error);
  return { level, source: 'console', message: args.map(argText).join(' '), stack: error?.stack ?? null };
}

function reasonEntry(reason: unknown): LogEntryInput {
  if (reason instanceof Error) {
    return { level: 'error', source: 'promise', message: reason.message || reason.name, stack: reason.stack ?? null };
  }
  return { level: 'error', source: 'promise', message: argText(reason) };
}

export function installLogCapture(): void {
  if (installed) return;
  installed = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    const where = event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : null;
    safely({
      level: 'error', source: 'window', message: event.message || event.error?.message || 'error event',
      stack: event.error instanceof Error ? event.error.stack ?? null : null, frame: where,
    });
  });
  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    safely(reasonEntry(event.reason));
  });

  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = (...args: unknown[]) => {
    safely(consoleEntry('error', args));
    originalError.apply(console, args);
  };
  console.warn = (...args: unknown[]) => {
    safely(consoleEntry('warn', args));
    originalWarn.apply(console, args);
  };
}

let lastBoardWarnings = new Set<string>();
let lastWarnedBoardId: string | null = null;

/** The engine's banner notes: each board warning the bar shows for board `boardId` (the one shown; null: none) is logged
 * once when it appears, again if it clears and returns or the board changes, the recorder naming the board. */
export function noteBoardWarnings(warnings: ReadonlyArray<string>, boardId: string | null): void {
  const now = new Set(warnings);
  const known = boardId === lastWarnedBoardId ? lastBoardWarnings : new Set<string>();
  for (const w of now) {
    if (!known.has(w)) safely({ level: 'note', source: 'engine', message: w, boardId });
  }
  lastBoardWarnings = now;
  lastWarnedBoardId = boardId;
}
