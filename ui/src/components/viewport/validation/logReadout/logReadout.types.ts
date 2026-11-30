/**
 * logReadout.types.ts -- the data the collisions bar's `[ LOG ]` tab captures, holds and prints.
 *
 * The capture is always on and shipped: an entry is one line of what the app said went wrong (or worth noting), with
 * the time it happened. Nothing here is solved or recomputed.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** An error, a warning, or an engine note (a banner board warning). */
export type LogLevel = 'error' | 'warn' | 'note';

/** Where an entry came from: the window's error event, an unhandled rejection, `console.error` / `console.warn`, a
 * geometry worker, the engine's banner notes, a fault of the app's that belongs to no board (`logReadout.appFaults.ts`). */
type LogSource = 'window' | 'promise' | 'console' | 'worker' | 'engine' | 'app';

export interface LogEntry {
  /** Counts up for the session; the list key. */
  seq: number;
  /** Milliseconds since the page loaded. */
  timeMs: number;
  level: LogLevel;
  source: LogSource;
  /** One line, whitespace collapsed, cut at `LOG_MESSAGE_MAX`. */
  message: string;
  /** The first stack frame, trimmed, or null. */
  frame: string | null;
}

/** What a capture hands the store: the message may run to several lines (a worker's error text carries its stack). */
export interface LogEntryInput {
  level: LogLevel;
  source: LogSource;
  message: string;
  /** An Error's stack, when the source has one apart from the message. */
  stack?: string | null;
  /** A frame the source already knows (the window event's file and line), used when no stack gives one. */
  frame?: string | null;
  /** The board the line is about, when it is one board's: the recorder names it in the entry (`appendLog`), since the
   * log lists many boards over a session while the line itself, as the bar shows it, names none. */
  boardId?: string | null;
}

/** The tab's level filter: errors only, warnings and errors, everything. */
export type LogFilter = 'errors' | 'warnings' | 'all';

/** The text's header inputs: the board and the engine number (or `flat`), as the pose entry names them. */
export interface LogHeader {
  boardId: string;
  engine: string;
}

interface LogTextRow {
  seq: number;
  level: LogLevel;
  text: string;
}

/** The one text: a header line, one fixed-width line per entry, newest first. The box, Copy and the dev API's `sendLog` print this. */
export interface LogText {
  header: string[];
  rows: LogTextRow[];
}
