/**
 * logReadout.format.ts -- the log tab's one text.
 *
 * `logTextOf` filters the entries (oldest first, as the store holds them) and makes the text, newest first;
 * `logTextToString` joins it for the clipboard. The box prints the lines of the same `LogText`, and the dev API's
 * `sendLog` prints it too, so the readers never drift.
 *
 * One fixed-width line per entry: the time in ms since load, the level, the source, the message, and the first
 * stack frame after ` @ ` when there is one. The header is one line: the board, the engine, how many are shown.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LogEntry, LogFilter, LogHeader, LogLevel, LogText } from './logReadout.types';

const LEVELS_SHOWN: Record<LogFilter, ReadonlyArray<LogLevel>> = {
  errors: ['error'],
  warnings: ['error', 'warn'],
  all: ['error', 'warn', 'note'],
};

/** Whether the filter lets an entry's level through. */
function logFilterShows(filter: LogFilter, level: LogLevel): boolean {
  return LEVELS_SHOWN[filter].includes(level);
}

function lineOf(entry: LogEntry): string {
  const head = `${String(entry.timeMs).padStart(9)} ${entry.level.padEnd(5)} ${entry.source.padEnd(7)} ${entry.message}`;
  return entry.frame ? `${head} @ ${entry.frame}` : head;
}

/** The one text for the entries the filter lets through, newest first. */
export function logTextOf(entries: ReadonlyArray<LogEntry>, filter: LogFilter, header: LogHeader): LogText {
  const shown = entries.filter((e) => logFilterShows(filter, e.level));
  const rows = [...shown].reverse().map((e) => ({ seq: e.seq, level: e.level, text: lineOf(e) }));
  return {
    header: [`log board ${header.boardId} engine ${header.engine} shown ${rows.length} of ${entries.length} (${filter}) newest first`],
    rows,
  };
}

/** The text as the clipboard gets it. */
export function logTextToString(text: LogText): string {
  return [...text.header, ...text.rows.map((r) => r.text)].join('\n');
}
