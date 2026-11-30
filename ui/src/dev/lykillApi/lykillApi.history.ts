/**
 * lykillApi.history.ts -- the `history` read: the undo and redo stacks of the keyboard's history and of the open craft's,
 * each step in words, oldest to newest, so a reader sees what was done in what order. Reads only; nothing here moves
 * the app.
 *
 * WHAT A STACK HOLDS. Neither history names its steps. The keyboard's (`keyboardHistory.ts`) holds snapshots of the
 * design fields (the three lists of `keyboardTypes.snapshotKeys.ts`): `past[i]` is the design as it stood before an edit,
 * the live state the design after the newest; `future` the states an undo stepped back from. The craft's holds the open
 * file as it stood before each edit. A step here is therefore DERIVED: the difference between two neighbouring states,
 * every changed field by path with its value before and after. The one name a history gives is the assignment step's
 * (`assignmentStepName`); every other step is reported as unnamed, with the slices it changed.
 *
 * What the stacks do NOT hold: a step's name (but the assignment's), the half selector at the time (`boardHalves` is not a
 * snapshot field; `halvesNow` is the selector as it is now), the selection but the key's (`selectedKeyId`), the part the
 * gizmo had selected, the control or command that made the step, a time, and anything older than the 100 states the
 * stack keeps or made before a board switch or a Reset Board (both clear the stacks). A drag or a slider gesture is one
 * step; while one runs its change is the newest undo step, marked `inProgress`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useCraftStore } from '@/stores/craftStore';
import { useBoardStore } from '@/stores/boardStore';
import { differByValue, extractSnapshot, MAX_HISTORY_CAPACITY } from '@/stores/keyboardHistory';
import { assignmentStepName } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import type { LykillBoard } from '@/types/lykillBoard';
import type { CommandOutcome } from './lykillApi.types';

/** One changed field: its path in the state, and the value before and after (`undefined` reads as absent). */
interface Change {
  path: string;
  before: unknown;
  after: unknown;
}

/** The changes collected for one step, at most; the count past it is reported. */
const MAX_COLLECTED = 200;
/** The changes one step lists. */
const MAX_LISTED = 12;
/** The JSON text a listed value may take before it is cut. */
const MAX_VALUE_CHARS = 400;

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A list whose every item is an object with an id (a part list, a craft's parts and holes): compared by id. */
const identified = (v: unknown): v is { id: string }[] =>
  Array.isArray(v) && v.every((item) => isPlain(item) && typeof item.id === 'string');

/** The changes from `before` to `after` under `path`, into `out`: objects field by field, identified lists by id, any
 * other value whole. */
function collect(before: unknown, after: unknown, path: string, out: Change[]): void {
  if (out.length >= MAX_COLLECTED || !differByValue(before, after)) return;
  if (isPlain(before) && isPlain(after)) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) collect(before[key], after[key], path ? `${path}.${key}` : key, out);
    return;
  }
  if (identified(before) && identified(after)) {
    const was = new Map(before.map((item) => [item.id, item]));
    const is = new Map(after.map((item) => [item.id, item]));
    for (const id of new Set([...was.keys(), ...is.keys()])) collect(was.get(id), is.get(id), `${path}[${id}]`, out);
    return;
  }
  out.push({ path, before, after });
}

/** A value for the answer: itself when short, else its JSON cut with the length said. */
function shown(value: unknown): unknown {
  if (value === undefined) return 'absent';
  const text = JSON.stringify(value);
  return text.length <= MAX_VALUE_CHARS ? value : `${text.slice(0, MAX_VALUE_CHARS)} ... (${text.length} chars)`;
}

/** The first segment of a change path: the slice of the state it sits in. */
const sliceOf = (path: string): string => path.split(/[.[]/)[0];

/** The part ids and key ids a step's changes name, where the path says: a part's seat (`partSeatsByBoard.<board>.<engine>.<id>`),
 * a part in the list (`parts[<id>]`), a key's override (`keyOverrides.<id>`) and the selected key. */
function touchedOf(changes: readonly Change[]): { parts: string[]; keys: string[] } {
  const parts = new Set<string>();
  const keys = new Set<string>();
  for (const { path, before, after } of changes) {
    const seat = /^partSeatsByBoard\.[^.]+\.[^.]+\.([^.]+)/.exec(path);
    const listed = /^parts\[([^\]]+)\]/.exec(path);
    const override = /^keyOverrides\.([^.]+)/.exec(path);
    if (seat) parts.add(seat[1]);
    if (listed) parts.add(listed[1]);
    if (override) keys.add(override[1]);
    if (path === 'selectedKeyId') [before, after].forEach((id) => { if (typeof id === 'string') keys.add(id); });
  }
  return { parts: [...parts], keys: [...keys] };
}

/** One step from `before` to `after`, in words: the name its history gives it (null: none), the slices and fields it
 * changed (the first `MAX_LISTED`, the rest counted), and the parts and keys the paths name. */
function stepOf(n: number, before: unknown, after: unknown, name: string | null, inProgress: boolean): Record<string, unknown> {
  const changes: Change[] = [];
  collect(before, after, '', changes);
  const slices = [...new Set(changes.map((c) => sliceOf(c.path)))];
  const touched = touchedOf(changes);
  return {
    n,
    act: name ?? (slices.length ? `unnamed edit of ${slices.join(', ')}` : 'unnamed edit with no field difference'),
    named: name !== null,
    inProgress,
    slices,
    touchedParts: touched.parts,
    touchedKeys: touched.keys,
    changes: changes.slice(0, MAX_LISTED).map((c) => ({ path: c.path, before: shown(c.before), after: shown(c.after) })),
    changesNotListed: Math.max(0, changes.length - MAX_LISTED),
  };
}

/** The steps between neighbouring `states`, numbered from `first`: `states[i]` to `states[i + 1]`. */
function stepsBetween(
  states: readonly unknown[], first: number, nameOf: (before: unknown, after: unknown) => string | null, lastInProgress: boolean,
): Record<string, unknown>[] {
  const steps: Record<string, unknown>[] = [];
  for (let i = 0; i + 1 < states.length; i += 1) {
    steps.push(stepOf(first + i, states[i], states[i + 1], nameOf(states[i], states[i + 1]), lastInProgress && i + 2 === states.length));
  }
  return steps;
}

/** The keyboard's history: its undo steps (design before an edit to design after), its redo steps in the order redo
 * takes them, and whether a gesture is open. */
function keyboardHistoryNow(board: LykillBoard | null): Record<string, unknown> {
  const k = useKeyboardStore.getState();
  const live = extractSnapshot(k, k.past[k.past.length - 1]);
  const nameOf = (before: unknown, after: unknown): string | null => {
    const a = before as typeof live;
    const b = after as typeof live;
    return board ? assignmentStepName(a.assignmentEditsByBoard, b.assignmentEditsByBoard, board) : null;
  };
  const undo = stepsBetween([...k.past, live], 1, nameOf, k.isTransactionActive);
  const redo = stepsBetween([live, ...k.future], 1, nameOf, false);
  return {
    boardId: board?.id ?? null,
    halvesNow: k.boardHalves,
    transactionActive: k.isTransactionActive,
    undoStates: k.past.length, redoStates: k.future.length,
    undoSteps: undo.slice(-MAX_HISTORY_CAPACITY), undoStepsDropped: Math.max(0, undo.length - MAX_HISTORY_CAPACITY),
    redoSteps: redo.slice(0, MAX_HISTORY_CAPACITY), redoStepsDropped: Math.max(0, redo.length - MAX_HISTORY_CAPACITY),
  };
}

/** The open craft's history, the same way; null with no craft open. */
function craftHistoryNow(): Record<string, unknown> | null {
  const c = useCraftStore.getState();
  const file = c.open?.file;
  if (!file) return null;
  const never = (): null => null;
  const undo = stepsBetween([...c.history.past, file], 1, never, c.history.transactionBase !== null);
  const redo = stepsBetween([file, ...c.history.future], 1, never, false);
  return {
    craftId: c.open?.id ?? null,
    transactionActive: c.history.transactionBase !== null,
    undoStates: c.history.past.length, redoStates: c.history.future.length,
    undoSteps: undo.slice(-MAX_HISTORY_CAPACITY), undoStepsDropped: Math.max(0, undo.length - MAX_HISTORY_CAPACITY),
    redoSteps: redo.slice(0, MAX_HISTORY_CAPACITY), redoStepsDropped: Math.max(0, redo.length - MAX_HISTORY_CAPACITY),
  };
}

/** `history`: the keyboard's and the open craft's undo and redo stacks in words. `undoActsOn` names the one the header's
 * Undo takes (the craft's while one is open); `cap` the bound; `holds` and `doesNotHold` say what a step can and cannot
 * tell. Undo steps run oldest to newest; redo steps in the order redo takes them (the nearest first). */
export function historyNow(): CommandOutcome {
  const board = useBoardStore.getState().activeBoard;
  const craft = craftHistoryNow();
  return {
    ok: true,
    cap: `each stack keeps ${MAX_HISTORY_CAPACITY} states; at most the last ${MAX_HISTORY_CAPACITY} steps of each are listed`,
    undoActsOn: craft ? 'craft' : 'keyboard',
    holds: 'the design fields before and after each step (a step is the difference of two neighbouring states, read here by path)',
    doesNotHold: 'a step name (but the assignment edit), the half selector at the time, the control or command, the selected part, a time, anything cleared by a board switch or Reset Board',
    keyboard: keyboardHistoryNow(board),
    craft,
  };
}
