/**
 * The undo history of the Keyboard State Store: the last 50 snapshots, the begin / commit /
 * cancel of one gesture's transaction, and the name of the step an undo would take back (`undoStepName`).
 *
 * A snapshot is the user's design, not the whole store: the fields in the three key lists of
 * `keyboardTypes.snapshotKeys.ts`, and nothing else (view toggles, selection scope, the hand kinematics solution,
 * the history itself stay out). The three
 * lists are how a field is held, not what it is: the list is the one place a field joins the history, and
 * `KeyboardSnapshot`, the capture, the restore, the compare and `updateParams`'s gate (`GEOMETRIC_PARAM_KEYS`)
 * all read it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardSnapshot } from '@/types/keyboardTypes';
import type { LykillBoard } from '@/types/lykillBoard';
import type { KeyboardState } from './keyboardStore/types';
import { assignmentStepName } from './keyboardStore/keyboardStore.assignmentEdits';
import { type KeyboardSnapshotKey, SNAPSHOT_VALUE_KEYS, SNAPSHOT_COPIED_KEYS, SNAPSHOT_SHARED_KEYS } from '@/types/keyboardTypes.snapshotKeys';

export const MAX_HISTORY_CAPACITY = 100;

/**
 * The snapshot fields `updateParams` leaves out of its history gate: a field with an action of its own that
 * pushes its step there (a dot drag, a screw-hole move, a sculpted map edit, a key delete), the selection, and
 * the one written by a view action (`showTentingWedge`).
 */
const SNAPSHOT_KEYS_OUTSIDE_PARAM_GATE: ReadonlySet<KeyboardSnapshotKey> = new Set<KeyboardSnapshotKey>([
  'selectedKeyId',
  'showTentingWedge',
  'plateLoopEditsLeft',
  'plateLoopEditsRight',
  'wallBottomEditsLeft',
  'wallBottomEditsRight',
  'fastenerPositions',
  'baseplateFastenerPositionsLeft',
  'baseplateFastenerPositionsRight',
  'sculptedNotchMapLeft',
  'sculptedNotchMapRight',
  'offPcbSwitchesByBoard',
  'removedNativeSwitchIdsByBoard',
  'partSeatsByBoard',
  'unbuiltHolesByBoard',
  'addedHolesByBoard',
  'markNamesByBoard',
  'markEditsByBoard',
  'assignmentEditsByBoard',
  'keymapEditsByBoard',
  'welledHeightsByBoard',
]);

/**
 * The snapshot fields a build writes, not the user: they ride in every snapshot so an undo gives them back with the
 * design they were solved for, but a gesture that changed only these is no edit (`matchesSnapshot` leaves them out),
 * and their write pushes no step of its own.
 */
const BUILD_WRITTEN_KEYS: ReadonlySet<KeyboardSnapshotKey> = new Set<KeyboardSnapshotKey>(['welledHeightsByBoard']);

/**
 * The store fields whose change through `updateParams` pushes a history step and recomputes the topological
 * graph: the snapshot's three lists less `SNAPSHOT_KEYS_OUTSIDE_PARAM_GATE`.
 */
export const GEOMETRIC_PARAM_KEYS: readonly (keyof KeyboardState)[] = [
  ...SNAPSHOT_VALUE_KEYS,
  ...SNAPSHOT_COPIED_KEYS,
  ...SNAPSHOT_SHARED_KEYS,
].filter((key) => !SNAPSHOT_KEYS_OUTSIDE_PARAM_GATE.has(key));

/** True when two JSON-shaped values differ; an absent value and `null` count as the same. */
export function differByValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
}

/**
 * The JSON text of each copied value a snapshot holds. A snapshot's copy is never changed and never handed to the
 * store, so its text is written once and read by every compare after.
 */
const snapshotCopyJson = new WeakMap<object, string>();

/** The JSON text of a value a snapshot holds (`null` for an absent value). */
function jsonOfCopy(copy: unknown): string {
  if (copy === null || typeof copy !== 'object') return JSON.stringify(copy ?? null);
  const known = snapshotCopyJson.get(copy);
  if (known !== undefined) return known;
  const json = JSON.stringify(copy);
  snapshotCopyJson.set(copy, json);
  return json;
}

/**
 * The snapshot's copy of the store's `live` value: `prior`'s copy (the neighbouring snapshot's) when the value is
 * the same by value, so an unchanged field is compared and never cloned; a new copy only when it changed.
 */
function captureCopy(live: unknown, prior: unknown): unknown {
  if (live === null || typeof live !== 'object') return live;
  const json = JSON.stringify(live);
  if (prior !== null && typeof prior === 'object' && jsonOfCopy(prior) === json) return prior;
  const copy = JSON.parse(json) as object;
  snapshotCopyJson.set(copy, json);
  return copy;
}

/**
 * The store's value of a field a snapshot gives back: the store's own `live` value when it is the same by value
 * (nothing to restore), a new copy of the snapshot's otherwise, so the store never holds a snapshot's copy.
 */
function restoreCopy(copy: unknown, live: unknown): unknown {
  if (copy === null || typeof copy !== 'object') return copy;
  const json = jsonOfCopy(copy);
  if (live !== null && typeof live === 'object' && JSON.stringify(live) === json) return live;
  return JSON.parse(json);
}

/**
 * The snapshot of the store's state `s`. `prior` is the snapshot it will sit beside in the history: its copies are
 * shared for every field unchanged since.
 */
export function extractSnapshot(s: KeyboardState, prior: KeyboardSnapshot | undefined): KeyboardSnapshot {
  const from = s as unknown as Record<string, unknown>;
  const before = prior as unknown as Record<string, unknown> | undefined;
  const snapshot: Record<string, unknown> = {};
  for (const key of SNAPSHOT_VALUE_KEYS) snapshot[key] = from[key];
  for (const key of SNAPSHOT_COPIED_KEYS) snapshot[key] = captureCopy(from[key], before?.[key]);
  for (const key of SNAPSHOT_SHARED_KEYS) snapshot[key] = from[key];
  return snapshot as unknown as KeyboardSnapshot;
}

/** The store fields that put snapshot `snap` back over the store's state `live`. */
export function snapshotToState(snap: KeyboardSnapshot, live: KeyboardState): Partial<KeyboardState> {
  const from = snap as unknown as Record<string, unknown>;
  const current = live as unknown as Record<string, unknown>;
  const state: Record<string, unknown> = {};
  for (const key of SNAPSHOT_VALUE_KEYS) state[key] = from[key];
  for (const key of SNAPSHOT_COPIED_KEYS) state[key] = restoreCopy(from[key], current[key]);
  for (const key of SNAPSHOT_SHARED_KEYS) state[key] = from[key];
  return state as Partial<KeyboardState>;
}

/** Whether the store's state `live` holds what snapshot `snap` holds; nothing is copied to tell. */
function matchesSnapshot(snap: KeyboardSnapshot, live: KeyboardState): boolean {
  if (SNAPSHOT_VALUE_KEYS.some((key) => snap[key] !== live[key])) return false;
  if (SNAPSHOT_COPIED_KEYS.some((key) => jsonOfCopy(snap[key]) !== JSON.stringify(live[key] ?? null))) return false;
  // An add or a delete is a change; the same reference when nothing was written.
  return !SNAPSHOT_SHARED_KEYS.some((key) => !BUILD_WRITTEN_KEYS.has(key) && snap[key] !== live[key] && differByValue(snap[key], live[key]));
}

/** `past` with one snapshot appended, the oldest dropped past `MAX_HISTORY_CAPACITY`. */
function appendToPast(past: KeyboardSnapshot[], snapshot: KeyboardSnapshot): KeyboardSnapshot[] {
  const newPast = [...past, snapshot];
  return newPast.length > MAX_HISTORY_CAPACITY ? newPast.slice(newPast.length - MAX_HISTORY_CAPACITY) : newPast;
}

export function pushCurrentToPast(current: KeyboardState): KeyboardSnapshot[] {
  return appendToPast(current.past, extractSnapshot(current, current.past[current.past.length - 1]));
}

interface HistoryTransactionResult {
  past: KeyboardSnapshot[];
  committed: boolean;
}

export function beginHistoryTransaction(
  current: KeyboardState,
  existingSnapshot: KeyboardSnapshot | null
): KeyboardSnapshot {
  if (existingSnapshot) {
    return existingSnapshot;
  }
  return extractSnapshot(current, current.past[current.past.length - 1]);
}

export function commitHistoryTransaction(
  current: KeyboardState,
  baseSnapshot: KeyboardSnapshot | null
): HistoryTransactionResult {
  if (!baseSnapshot) {
    return { past: current.past, committed: false };
  }
  if (matchesSnapshot(baseSnapshot, current)) {
    return { past: current.past, committed: false };
  }
  return { past: appendToPast(current.past, baseSnapshot), committed: true };
}

export function cancelHistoryTransaction(
  current: KeyboardState,
  baseSnapshot: KeyboardSnapshot | null
): Partial<KeyboardState> | null {
  if (!baseSnapshot) {
    return null;
  }
  return snapshotToState(baseSnapshot, current);
}

/** The name of the step an undo of `state` takes back, for a line that offers it: the edit in progress while a gesture
 * is open (the undo cancels it), the assignment's own step name where the last step changed `board`'s assignment
 * (`assignmentStepName`), else "the last edit"; null with nothing to undo. */
export function undoStepName(state: KeyboardState, board: LykillBoard | null): string | null {
  if (state.isTransactionActive) return 'the edit in progress';
  const prev = state.past[state.past.length - 1];
  if (!prev) return null;
  return (board && assignmentStepName(prev.assignmentEditsByBoard, state.assignmentEditsByBoard, board)) || 'the last edit';
}
