/**
 * logStore.ts -- the ring buffer behind the collisions bar's `[ LOG ]` tab.
 *
 * Session state only: never browser storage, never the project file, never an undo step. A reload clears it. The
 * capture (`logReadout.capture.ts`, installed once from `main.tsx`) appends here from the first moment; the last
 * `LOG_RING_SIZE` entries stay, oldest first. Nothing renders until the tab reads it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import type {
  LogEntry, LogEntryInput,
} from '@/components/viewport/validation/logReadout/logReadout.types';

/** The ring buffer's size: the oldest entry goes when a 501st arrives. */
const LOG_RING_SIZE = 500;
/** An entry's message is cut here. */
const LOG_MESSAGE_MAX = 400;
const FRAME_MAX = 200;

interface LogState {
  entries: LogEntry[];
  append: (entry: LogEntry) => void;
  clear: () => void;
}

export const useLogStore = create<LogState>((set) => ({
  entries: [],
  append: (entry) => set((s) => ({
    entries: s.entries.length >= LOG_RING_SIZE ? [...s.entries.slice(s.entries.length - LOG_RING_SIZE + 1), entry] : [...s.entries, entry],
  })),
  clear: () => set({ entries: [] }),
}));

/** A stack line that names a frame, in the V8 (`at fn (file:1:2)`) or the Gecko / WebKit (`fn@file:1:2`) form. */
const FRAME_LINE = /^\s*(at\s+\S|[^\s@]*@\S)/;

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}

function firstFrameOf(text: string): string | null {
  for (const line of text.split('\n')) {
    if (FRAME_LINE.test(line)) return oneLine(line.replace(/^\s*at\s+/, ''), FRAME_MAX);
  }
  return null;
}

let nextSeq = 1;

/**
 * Appends one entry. The message becomes one line (the first line of the text that is not a stack frame, a stack
 * pasted into a message dropped from it); the first stack frame is taken from the stack, else from the message. A line
 * that is one board's (`boardId`) is recorded with the board's name before it: the one place the log names the board,
 * as the line's own words never do.
 */
export function appendLog(input: LogEntryInput): void {
  const lines = input.message.split('\n');
  const messageLines = lines.filter((l) => !FRAME_LINE.test(l) && l.trim() !== '');
  const said = messageLines[0] ?? input.message;
  const message = oneLine(input.boardId ? `Board '${input.boardId}': ${said}` : said, LOG_MESSAGE_MAX);
  const frame = firstFrameOf(input.stack ?? '') ?? firstFrameOf(input.message) ?? (input.frame ? oneLine(input.frame, FRAME_MAX) : null);
  useLogStore.getState().append({
    seq: nextSeq++,
    timeMs: Math.round(performance.now()),
    level: input.level,
    source: input.source,
    message,
    frame,
  });
}
