/**
 * logReadout.view.tsx -- the body of the collisions bar's `[ LOG ]` tab.
 *
 * Reads the ring buffer in `useLogStore` and prints `logTextOf`'s lines in a monospace scroll box, newest first: the
 * same text Copy puts on the clipboard. Mounted only while the tab is open, so a closed tab costs nothing; the
 * capture appends either way. Reads, never solves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useLogStore } from '@/stores/logStore';
import { InfoPopover } from '../../../common/InfoPopover';
import { isSculptedEngineBoard, SCULPTED_ENGINE_VERSION } from '../../sculpted/sculptedShell/sculptedShell.engine';
import { logTextOf, logTextToString } from './logReadout.format';
import type { LogFilter, LogLevel } from './logReadout.types';

const COPIED_TAG_MS = 1500;

const LOG_INFO =
  "What the app reported since it loaded, newest first: errors from the window and from unhandled promises, console errors and warnings, the geometry workers' errors, and the notes this bar shows as board warnings. Each line is the time in ms since load, the level, the source, the message and the first stack frame. The filter shows errors, warnings and errors, or everything. Copy puts the shown lines on the clipboard as text. Clear empties the list. The last 500 are kept; a reload clears them.";

const FILTERS: ReadonlyArray<{ filter: LogFilter; label: string }> = [
  { filter: 'errors', label: 'ERRORS' },
  { filter: 'warnings', label: 'WARNINGS' },
  { filter: 'all', label: 'ALL' },
];

/** The text class of a line by its level. */
const LINE_TONE: Record<LogLevel, string> = {
  error: 'text-coral',
  warn: 'text-deficit',
  note: 'text-wool/70',
};

export const LogReadoutView: React.FC = () => {
  const boardId = useBoardStore((s) => s.activeBoardId);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const assignmentEditsByBoard = useKeyboardStore((s) => s.assignmentEditsByBoard);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const entries = useLogStore((s) => s.entries);
  const clear = useLogStore((s) => s.clear);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [copyTag, setCopyTag] = useState<'copied' | 'blocked' | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  const engine = isSculptedEngineBoard({ ergonomicMode, useStandardPcb, assignmentEditsByBoard }, activeBoard) ? String(SCULPTED_ENGINE_VERSION) : 'flat';
  const text = useMemo(
    () => logTextOf(entries, filter, { boardId: boardId ?? '', engine }),
    [entries, filter, boardId, engine],
  );

  const copy = () => {
    const done = (tag: 'copied' | 'blocked') => {
      setCopyTag(tag);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopyTag(null), COPIED_TAG_MS);
    };
    navigator.clipboard.writeText(logTextToString(text)).then(() => done('copied'), () => done('blocked'));
  };

  const buttonClass = 'flex items-center gap-1.5 px-2.5 py-1 rounded border border-glacier/25 bg-form text-wool '
    + 'hover:text-pastel hover:border-glacier/50 transition text-2xs font-bold disabled:opacity-40';

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {FILTERS.map(({ filter: f, label }) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-1.5 py-0.5 rounded font-bold text-2xs border transition ${
              filter === f
                ? 'bg-sage/20 text-sage border-sage/30'
                : 'bg-form text-wool border-glacier/25 hover:text-pastel hover:border-glacier/50'
            }`}
          >
            {label}
          </button>
        ))}
        <span className="flex-1" />
        <button type="button" onClick={copy} className={buttonClass}>
          <Copy className="w-3 h-3" />
          Copy
        </button>
        <button type="button" onClick={clear} disabled={entries.length === 0} className={buttonClass}>
          <Trash2 className="w-3 h-3" />
          Clear
        </button>
        {copyTag && (
          <span className="px-1.5 py-0.5 rounded bg-sage/20 text-sage font-bold text-2xs border border-sage/30">
            {copyTag === 'copied' ? '[ COPIED ]' : '[ COPY BLOCKED ]'}
          </span>
        )}
        <InfoPopover title="Log" content={LOG_INFO} />
      </div>

      <div className="max-h-72 overflow-auto rounded-lg bg-form border border-glacier/20 p-2 custom-scrollbar">
        <div className="w-max min-w-full text-2xs leading-snug">
          {text.header.map((line) => (
            <div key={line} className="whitespace-pre text-pastel">{line}</div>
          ))}
          {text.rows.map((row) => (
            <div key={row.seq} className={`whitespace-pre ${LINE_TONE[row.level]}`}>{row.text}</div>
          ))}
        </div>
      </div>
    </div>
  );
};
