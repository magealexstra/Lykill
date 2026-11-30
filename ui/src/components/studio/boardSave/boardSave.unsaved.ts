/**
 * boardSave.unsaved -- THE READER of a board against its file. The save request a Save would send now
 * (`shownSaveRequest`, the one request builder) is compared, block by block, with the request as it stood at the
 * baseline: when the board had settled after its open, and after every save that worked (`onBoardSaved`). A block is a
 * key of the request, so the request builder is the list of what a board's file takes and nothing is listed twice;
 * `BLOCK_LABELS` only names a block for the title ("case", "pose", "parts"). This reading answers "did the user change
 * anything?" (the leave guard's question); "would a Save change the file?" is the dev API's other reading
 * (`unsavedFileNow`).
 *
 * THE BASELINE IS THE BOARD SETTLED. A welled board opens before its plate is built, and its load stays open until each
 * half's build has reported its key well's reach (`sculptedShell.reach.ts`); each report may re-solve the raise
 * (`welledRaiseOnReport`). The baseline is taken once that load has closed and the writes after it are quiet, so
 * nothing the open's build writes lands after it. While the load is open the board reads as even. A board not on the
 * sculpted engine (the flat engine, a flat-only board) builds no plate that reports: its open writes everything at the
 * load itself, and its baseline is taken at the first readable moment. A user act during the load (a write of a field
 * the request reads made outside `settling`) keeps the baseline where the board first became readable, so the act is
 * read, and with it whatever the build wrote after that moment; the reading names the act (`loadTouchedBy`).
 *
 * WHAT COUNTS. A change of a field the request reads (the project's fields and the board file's working copies) is read
 * after a quiet spell (`QUIET_MS`), never per render, and a change of anything else is not read at all. A block that
 * differs from the baseline is unsaved, whoever wrote it after the baseline. Two exceptions are named: the stored
 * height in the active hand's set (`handSet.set.height`) is the build's own record of its last solve, rewritten by
 * every build, and the set's hand stamp is the hand it is recorded under; both are left out of the comparison
 * (`blocksOfRequest`). The request is the active hand's: the leave guard also holds a board change while any other
 * hand's session copy is unsaved (`unsavedHeldHandSetsOf`, read beside the blocks, `boardSave.seam`).
 *
 * THE BASELINE IS OF ONE HAND. A hand change swaps the board's working copies, so the baseline is taken anew for the
 * arriving hand (settled as at an open). Unsaved means what the store's edited marks mean (`editedHandSets`): edited by
 * the user since the open or the last Save under that hand. A Save under a hand clears its mark and takes the baseline
 * anew; another hand's mark stands. A hand arriving with its mark set brings edits the new baseline already holds, so
 * the baseline carries the mark (`Baseline.carried`) and the hand set reads as unsaved until a Save under it.
 *
 * A request that cannot be built while the board is read against a baseline is named in the reading (`unreadable`),
 * never read as even.
 * The reading is a store (`useUnsavedBlocks`): the Save button reads it, and the leave points ask the fresh one
 * (`boardSave.seam`). The tab's close asks it through the browser's own prompt.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { projectFieldsDiffer } from '@/stores/projectStore.fields';
import { isSettling } from '@/stores/projectStore.settling';
import type { KeyboardState } from '@/stores/keyboardStore/types';
import { readBoardFileOf } from '@/data/boardLoader';
import { useAcceptedCautionsStore } from '@/components/viewport/validation/acceptedCautions.store';
import { openLoadOf, useKeyWellReachStore } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { buildShownBoardFile, shownSaveRequest } from './boardSave.file';
import type { BoardSaveRequest } from './boardSave.request';
import { onBoardSaved, registerBlocksReader, registerHandCopiesReader, unsavedNow } from './boardSave.seam';
import { handSetIdOf } from '@/stores/keyboardStore/keyboardStore.handSets';
import { unsavedHeldHandSetsOf } from '@/stores/keyboardStore/keyboardStore.handSetCopies';
import type { LykillHandSetId } from '@/types/lykillBoard.handSets';

/** How long the stores stay quiet before the request is read again (ms). */
const QUIET_MS = 400;

/** The name of a block in the title; a block the table lacks is named by its key in the request. */
const BLOCK_LABELS: Partial<Record<keyof BoardSaveRequest, string>> = {
  work: 'assignment',
  welled: 'welled',
  handSet: 'hand',
  added: 'keys',
  removed: 'keys',
  renamed: 'keys',
  boardParts: 'parts',
  parts: 'parts',
  pickedParts: 'parts',
  poseDefaults: 'pose',
  caseBlock: 'case',
  keymap: 'keymap',
  textures: 'textures',
  flatOnly: 'flat only',
  placements: 'placements',
  switchCompatibility: 'placements',
  pcb: 'marks',
  acceptedCautions: 'accepted cautions',
};

/** The request, block by block: each key of the request to its value as text, objects with their keys in order. */
type RequestBlocks = Readonly<Record<string, string>>;

/** A value as JSON text with the keys of every object sorted, so the same value is the same text however it was built. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  });
}

/**
 * The request as blocks; a key the request leaves out or holds undefined has no block. The hand set is read without
 * its stored height (the build's own record, not a change of the board) and without its hand's stamp (the hand the set
 * is recorded under, not an edit of the board).
 */
function blocksOfRequest(request: BoardSaveRequest): RequestBlocks {
  const set = request.handSet.set;
  const handSet = set ? { ...request.handSet, set: Object.fromEntries(Object.entries(set).filter(([key]) => key !== 'height' && key !== 'stamp')) } : request.handSet;
  return Object.fromEntries(
    Object.entries({ ...request, handSet }).filter(([, value]) => value !== undefined).map(([key, value]) => [key, stableJson(value)]),
  );
}

/** The keys of the blocks that differ between `a` and `b`, a block either lacks counting as different from one it has. */
function differingKeys(a: RequestBlocks, b: RequestBlocks): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((key) => a[key] !== b[key]);
}

/** The store's working copies of the board file's own data, which the request reads and a project does not save. */
const BOARD_FILE_COPIES = ['boardCurvedAdjustments', 'boardHandPoseMoves', 'boardThumbMoves', 'boardThumbShapes'] as const satisfies readonly (keyof KeyboardState)[];

/** Whether a working copy of the board file's data changed between two states of the keyboard store. */
const boardFileCopiesDiffer = (prev: KeyboardState, next: KeyboardState): boolean =>
  BOARD_FILE_COPIES.some((key) => !Object.is(prev[key], next[key]));

/** The names of the blocks `keys` are, each once, in the order given. */
function labelsOf(keys: readonly string[]): string[] {
  const labels = keys.map((key) => BLOCK_LABELS[key as keyof BoardSaveRequest] ?? key);
  return [...new Set(labels)];
}

interface UnsavedState {
  /** The names of the blocks that differ from the file; empty: the board is even with it. */
  blocks: readonly string[];
}

const useUnsavedStore = create<UnsavedState>(() => ({ blocks: [] }));

/** The names of the blocks of the open board that differ from its file; empty when it is even. One selector. */
export const useUnsavedBlocks = (): readonly string[] => useUnsavedStore((s) => s.blocks);

/** The title that names `blocks`, or null when the board is even. */
export function unsavedTitleOf(blocks: readonly string[]): string | null {
  return blocks.length === 0 ? null : `unsaved: ${blocks.join(', ')}`;
}

/**
 * The request as the baseline holds it, and the board it is of. `settled`: taken once the board settled (see the
 * header); until then it is the request at the first readable moment, read against only once a user act during the load
 * (`touchedBy`: the keyboard store fields that act changed, or the accepted cautions) keeps it.
 */
interface Baseline {
  boardId: string;
  /** The hand in use the request is of (`handSetIdOf`). */
  hand: LykillHandSetId;
  blocks: Record<string, string>;
  settled: boolean;
  touchedBy: string[] | null;
  /** Taken at a hand change onto a hand whose working copy was edited and not saved (`editedHandSets`): the copy the
   * baseline holds is already unsaved, so the hand set reads as unsaved until a Save under the hand. */
  carried: boolean;
}

let baseline: Baseline | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function publish(blocks: readonly string[]): readonly string[] {
  const held = useUnsavedStore.getState().blocks;
  if (held.length !== blocks.length || held.some((name, i) => name !== blocks[i])) useUnsavedStore.setState({ blocks });
  return blocks;
}

/**
 * Whether board `boardId` is still settling from its open: its load is open (`openLoadOf`) and the board is on the
 * sculpted engine, whose halves' reports close it. A board on the flat engine reports nothing; its load is not waited on.
 */
function boardSettling(boardId: string): boolean {
  if (openLoadOf(boardId) === null) return false;
  return isSculptedEngineBoard(useKeyboardStore.getState(), useBoardStore.getState().activeBoard);
}

/**
 * The baseline is the board as it stands now under the hand in use (loaded, just saved, or the hand just changed);
 * settled at once unless its load is still open. At a hand change (the board's baseline was of another hand) the
 * arriving hand's edited mark is carried (`Baseline.carried`).
 */
function takeBaseline(boardId: string, blocks: RequestBlocks): Baseline {
  const k = useKeyboardStore.getState();
  const hand = handSetIdOf(k);
  const handChange = baseline !== null && baseline.boardId === boardId && baseline.hand !== hand;
  const taken: Baseline = {
    boardId, hand, blocks: { ...blocks }, settled: !boardSettling(boardId), touchedBy: null,
    carried: handChange && k.editedHandSets.includes(hand),
  };
  baseline = taken;
  return taken;
}

/** The names a reading publishes: the blocks that differ, and the hand set where the baseline carried an edit. */
function namesOf(own: Baseline, keys: readonly string[]): string[] {
  return labelsOf(own.carried && !keys.includes('handSet') ? [...keys, 'handSet'] : keys);
}

/** The board settled: an untouched baseline becomes the board as it stands now; a touched one is kept. */
function settleBaseline(own: Baseline, now: RequestBlocks): void {
  own.settled = true;
  if (own.touchedBy === null) own.blocks = { ...now };
}

/** The blocks the board is read against, or null while it reads as even: its load open and no user act since. */
const againstOf = (own: Baseline): RequestBlocks | null => (own.settled || own.touchedBy !== null ? own.blocks : null);

/** The baseline of the open board under the hand in use, if one stands for it. */
function ownBaseline(): Baseline | null {
  const boardId = useBoardStore.getState().activeBoardId;
  const hand = handSetIdOf(useKeyboardStore.getState());
  return baseline !== null && baseline.boardId === boardId && baseline.hand === hand ? baseline : null;
}

/** A write of a field the request reads during the open board's load, made outside `settling`, is the user's act. */
function markTouched(by: () => string[]): void {
  const own = ownBaseline();
  if (own !== null && !own.settled && own.touchedBy === null && !isSettling()) own.touchedBy = by();
}

/**
 * Reads the board against its baseline now and publishes the names of the blocks that differ. A board with no baseline
 * yet takes the board as it stands as its baseline; one whose load has closed since settles it (`settleBaseline`). A
 * request that cannot be read while the board is read against a baseline is published as such.
 */
function read(): readonly string[] {
  try {
    const plan = shownSaveRequest();
    if (plan === null) {
      baseline = null;
      return publish([]);
    }
    const boardId = useBoardStore.getState().activeBoardId;
    if (boardId === null) return publish([]);
    const own = ownBaseline();
    if ('refusal' in plan) return publish(own !== null && againstOf(own) !== null ? [`unreadable (${plan.refusal})`] : []);
    const now = blocksOfRequest(plan.request);
    if (own === null) return publish(namesOf(takeBaseline(boardId, now), []));
    if (!own.settled && !boardSettling(boardId)) settleBaseline(own, now);
    const against = againstOf(own);
    return publish(namesOf(own, against === null ? [] : differingKeys(against, now)));
  } catch (err) {
    return publish([`unreadable (${err instanceof Error ? err.message : String(err)})`]);
  }
}

function readAfterQuiet(): void {
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    read();
  }, QUIET_MS);
}

/** The keys of the keyboard store that differ between two of its states. */
const changedKeysOf = (prev: KeyboardState, next: KeyboardState): string[] =>
  (Object.keys(next) as (keyof KeyboardState)[]).filter((key) => !Object.is(prev[key], next[key]));

useKeyboardStore.subscribe((next, prev) => {
  // Only a field the request reads is read again: the project's fields, and the board file's working copies.
  if (projectFieldsDiffer(prev, next, useBoardStore.getState().activeBoardId) || boardFileCopiesDiffer(prev, next)) {
    markTouched(() => changedKeysOf(prev, next));
    readAfterQuiet();
  }
});

// The open board's load closed: the board has settled, and is read (its baseline taken) once the writes after it are quiet.
useKeyWellReachStore.subscribe((next, prev) => {
  if (prev.loaded !== null && next.loaded?.boardId !== prev.loaded.boardId) readAfterQuiet();
});

useBoardStore.subscribe((next, prev) => {
  // A board finished loading into the store (or another is named): its baseline is taken anew (settled once its load closes).
  if (next.activeBoardId !== prev.activeBoardId || next.activeBoard?.id !== prev.activeBoard?.id) {
    baseline = null;
    read();
    return;
  }
  if (next.activeBoard !== prev.activeBoard || next.boards !== prev.boards) readAfterQuiet();
});

// An Accept or Un-accept on the bar's cards is an edit of the board's accepted cautions.
useAcceptedCautionsStore.subscribe((next, prev) => {
  if (next.edits !== prev.edits) {
    markTouched(() => ['acceptedCautions']);
    readAfterQuiet();
  }
});

onBoardSaved((boardId) => {
  baseline = null;
  if (useBoardStore.getState().activeBoardId === boardId) read();
});

/** One leaf that differs between the baseline and now: its path in the request, and its value in each (absent: undefined). */
export interface UnsavedLeaf {
  path: string;
  before: unknown;
  after: unknown;
}

/** The leaves under `path` where `a` and `b` differ, objects walked by key and arrays by index. */
function differingLeaves(path: string, a: unknown, b: unknown, out: UnsavedLeaf[]): void {
  const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
  if (isObject(a) && isObject(b) && Array.isArray(a) === Array.isArray(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) differingLeaves(`${path}.${key}`, a[key], b[key], out);
    return;
  }
  if (stableJson(a) !== stableJson(b)) out.push({ path, before: a, after: b });
}

/** The guard's reading for the dev API: the blocks and leaves that differ from the baseline, and where the baseline stands. */
export interface UnsavedDetail {
  boardId: string | null;
  baselineOf: string | null;
  /** The baseline is the board settled; false: the board's load is still open (or none is taken). */
  settled: boolean;
  /** The fields a user act during the load changed, which kept the baseline at the first readable moment; null: none. */
  loadTouchedBy: string[] | null;
  blocks: string[];
  leaves: UnsavedLeaf[];
  refusal?: string;
}

/**
 * THE DEV API'S READING (`unsaved`): the open board against its baseline now, every leaf that differs by its path in the
 * save request, with its value at the baseline and now. Reads what the leave guard reads (a board still settling, with
 * no user act, reads even); publishes nothing and takes no baseline.
 */
export function unsavedDetailNow(): UnsavedDetail {
  const boardId = useBoardStore.getState().activeBoardId;
  const own = ownBaseline();
  // A baseline whose load has closed since the last read is settled by the guard's next read: untouched, as the board now.
  const settled = own !== null && (own.settled || !boardSettling(own.boardId));
  const against = own === null ? null : againstOf(own);
  const head = { boardId, baselineOf: baseline?.boardId ?? null, settled, loadTouchedBy: own?.touchedBy ?? null };
  const plan = shownSaveRequest();
  if (plan === null) return { ...head, blocks: [], leaves: [] };
  if ('refusal' in plan) return { ...head, blocks: [], leaves: [], refusal: plan.refusal };
  if (own === null) return { ...head, blocks: [], leaves: [] };
  if (against === null) return { ...head, blocks: namesOf(own, []), leaves: [] };
  const now = blocksOfRequest(plan.request);
  const keys = differingKeys(against, now);
  const leaves: UnsavedLeaf[] = [];
  for (const key of keys) {
    const parse = (text: string | undefined): unknown => (text === undefined ? undefined : JSON.parse(text));
    differingLeaves(key, parse(against[key]), parse(now[key]), leaves);
  }
  return { ...head, blocks: namesOf(own, keys), leaves };
}

/** The leaves where two board files differ, by their path in the file (`switches.3.x`). */
export function boardFileLeaves(before: object, after: object): UnsavedLeaf[] {
  const a = before as Record<string, unknown>;
  const b = after as Record<string, unknown>;
  const leaves: UnsavedLeaf[] = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) differingLeaves(key, a[key], b[key], leaves);
  return leaves;
}

/**
 * THE DEV API'S READING AGAINST THE FILE (`unsaved`'s `file`): the board file a Save would write now
 * (`buildShownBoardFile`, the Save's own request, built in the page by the Save's own build and written nowhere) against the
 * file that Save would write over, read as the build reads it (`readBoardFileOf`), every leaf that differs. It answers
 * "would a Save change the file?", whoever made the difference: the user, the open's own writes or the build. The file
 * itself is the baseline, never the loaded board turned back into a file: what the loader lays on at load (a PCB
 * board's outline and footprint plans from its njosn) is in no file and is no change. Nothing is left out. A board that
 * changed while its file was built is a refusal, never a reading of two boards.
 */
export async function unsavedFileNow(): Promise<{ leaves: UnsavedLeaf[]; refusal?: string }> {
  const loaded = useBoardStore.getState().activeBoard;
  if (loaded === null || loaded.id !== useBoardStore.getState().activeBoardId) return { leaves: [], refusal: 'No board is loaded.' };
  const { file } = await readBoardFileOf(loaded.id);
  const built = await buildShownBoardFile();
  if (!built.ok) return { leaves: [], refusal: built.reason };
  if (useBoardStore.getState().activeBoard !== loaded) return { leaves: [], refusal: 'The board changed while its file was built; read again.' };
  return { leaves: boardFileLeaves(file, built.board) };
}

registerBlocksReader(read);
// The hands not in use whose working copy was edited since the open or their last Save (`unsavedHeldHandSetsOf`).
registerHandCopiesReader(() => unsavedHeldHandSetsOf(useKeyboardStore.getState()).map((hand) => `the ${hand} hand's edits`));

if (typeof window !== 'undefined') {
  // The tab's close or reload with the board unsaved under any hand: the browser's own prompt.
  window.addEventListener('beforeunload', (event) => {
    read();
    if (unsavedNow().length === 0) return;
    event.preventDefault();
    event.returnValue = '';
  });
}
