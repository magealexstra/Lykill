/**
 * The undo history of the craft store: the open craft's file as it stood before each edit, the last 50 of them, and the
 * begin / commit / cancel of one gesture's transaction (a gizmo drag, a slider drag), so a gesture is one undo step.
 *
 * A step is the file alone, never the view: the chosen panel, the selected part, the box's view and the layers shown
 * stay out. The files are the store's own immutable values (every edit makes a new file), so a step holds the file
 * itself and nothing is copied.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSmid } from '@/types/lykillSmid';

const MAX_HISTORY_CAPACITY = 50;

/** The file's undo and redo memory, and the file a running gesture began from (null with none running). */
export interface CraftHistory {
  past: readonly LykillSmid[];
  future: readonly LykillSmid[];
  transactionBase: LykillSmid | null;
}

export const EMPTY_CRAFT_HISTORY: CraftHistory = { past: [], future: [], transactionBase: null };

/** `steps` with `file` appended, the oldest dropped past the capacity. */
function appended(steps: readonly LykillSmid[], file: LykillSmid): LykillSmid[] {
  const next = [...steps, file];
  return next.length > MAX_HISTORY_CAPACITY ? next.slice(next.length - MAX_HISTORY_CAPACITY) : next;
}

/** True when two files differ by value. */
const differ = (a: LykillSmid, b: LykillSmid): boolean => a !== b && JSON.stringify(a) !== JSON.stringify(b);

/** The history after an edit from `before`: one step pushed and the redo memory dropped, unless a gesture is running
 * (its commit pushes the step) or nothing changed. */
export function historyAfterEdit(history: CraftHistory, before: LykillSmid, after: LykillSmid): CraftHistory {
  if (history.transactionBase !== null || !differ(before, after)) return history;
  return { past: appended(history.past, before), future: [], transactionBase: null };
}

/** The history with a gesture begun from `file`; a gesture already running keeps its own start. */
export function historyBegun(history: CraftHistory, file: LykillSmid): CraftHistory {
  return history.transactionBase !== null ? history : { ...history, transactionBase: file };
}

/** The history with the running gesture ended at `file`: its start pushed as one step where the file changed. */
export function historyCommitted(history: CraftHistory, file: LykillSmid): CraftHistory {
  const base = history.transactionBase;
  if (base === null) return history;
  return differ(base, file)
    ? { past: appended(history.past, base), future: [], transactionBase: null }
    : { ...history, transactionBase: null };
}

/** One step back from `file`: the file to show and the history after it; null with nothing to undo. */
export function historyUndone(history: CraftHistory, file: LykillSmid): { file: LykillSmid; history: CraftHistory } | null {
  const previous = history.past.at(-1);
  if (previous === undefined) return null;
  return {
    file: previous,
    history: { past: history.past.slice(0, -1), future: [file, ...history.future].slice(0, MAX_HISTORY_CAPACITY), transactionBase: null },
  };
}

/** One step forward from `file`: the file to show and the history after it; null with nothing to redo. */
export function historyRedone(history: CraftHistory, file: LykillSmid): { file: LykillSmid; history: CraftHistory } | null {
  const next = history.future[0];
  if (next === undefined) return null;
  return {
    file: next,
    history: { past: appended(history.past, file), future: history.future.slice(1), transactionBase: null },
  };
}
