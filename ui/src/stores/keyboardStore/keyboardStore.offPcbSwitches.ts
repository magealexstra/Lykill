/**
 * Off-PCB switch placement and the board merge for the Keyboard State Store; the actions are in
 * `keyboardStore.offPcbSwitches.actions.ts`.
 *
 * On a loaded board the key field is the board file's `switches[]`, so the
 * procedural counters (`rowCount`, `columnCount`, `thumbKeyCount`) are
 * informational only there and never reach geometry. The add gestures'
 * target on a loaded board is a switch appended to `offPcbSwitchesByBoard[board.id]`,
 * never to the board object itself.
 *
 * Deleting one of the board's OWN switches cannot append or mutate
 * either (canonical spec Section 8: base boards are read-only templates), so
 * its id is tombstoned in `removedNativeSwitchIdsByBoard[board.id]` instead.
 * `withOffPcbSwitches` is the one merge boundary for BOTH: it appends the
 * additions and filters out the tombstoned native ids in the same pass, so
 * `getEffectiveSwitches` (every add/placement resolver in this file and
 * `selectionActions/` uses it in place of a raw `[...board.switches,
 * ...offPcb]`) and the render path (`KeyboardCanvas.keyNodes.ts`) agree on
 * exactly one answer to "what switches does this board have right now".
 *
 * Before that merge, a layout board's positions are scaled to the current switch and cap
 * (`withShownPitch`, the scale a view of the file, never written back); `resolveRenderBoard` (the canvas and the
 * plus buttons) and `resolveShownBoard` (every store reader) both start there.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillSwitch } from '@/types/lykillBoard';
import { useBoardStore } from '@/stores/boardStore';
import { USER_ADDED_SWITCH_MARKER } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';
import { borderSidesOf, isSingleBodyBoard } from '@/components/viewport/flat/flatEdits/flatEdits.store';
import { mirrorPartnerOf } from './selectionActions/selectionActions.mirrorPair';
import { onePerColumn, onePerRow } from './keyboardStore.offPcbSwitches.placement';
import {
  buildSelectionAdd, toSelectionAddScope,
  type SelectionAddOptions, type SelectionAddResult,
} from './keyboardStore.offPcbSwitches.selectionAdd';
import { boardGridOf, type AddGrid } from './keyboardStore.offPcbSwitches.cells';
import { freeAddOf, type FreeAdd } from './keyboardStore.offPcbSwitches.freeAdd';
import { resolvePcbSeatClearance, type PcbSeatClearanceState } from './keyboardStore.offPcbSwitches.pcbClearance';
import type { KeyboardState } from './types';
import { thumbClusterSwapContextOf, withShownThumbCluster } from '@/components/viewport/thumbClusterSwap/thumbClusterSwap.view';
import { isPcbTierBoard } from '@/data/boardLoader';
import { effectivePitchMm, isUnitScale, pitchScaleOf, switchPitchMm, withPitchScaledBoard } from '@/data/keyPitch';
import { nativeSwitchOf } from '@/data/boardSwitchStandard';
import { seatedBoardOf, welledThumbShapeOf, withWelledThumbShape } from '@/types/lykillBoard.welled';
import { deletedSwitchesOf, withDeletedSwitches } from '@/types/lykillBoard.deleted';
import { resolveBoardAssignment } from '@/data/boardLoader.assignment';
import { shownAssignmentOf, withShownAssignment } from './keyboardStore.assignmentEdits';
import { withShownKeymap } from './keyboardStore.keymapShown';
import { resolveScopeSetIds } from './selectionActions/selectionActions.scopeSet';
import { type PitchMm } from '@/data/keyPitch.footprints';
import type { LykillSide } from '@/types/lykillBoard.side';

// The placement primitives live in their own file; the one other modules read through here is re-exported.
export { resolveThumbClusterOutermost } from './keyboardStore.offPcbSwitches.placement';

/** The loaded file of the active board, or null while it loads. */
export function loadedBoardOf(
  { activeBoard, activeBoardId }: { activeBoard: LykillBoard | null; activeBoardId: string | null },
): LykillBoard | null {
  return activeBoard && activeBoard.id === activeBoardId ? activeBoard : null;
}

/** The loaded board (`loadedBoardOf`) as the board store holds it now, for an action. */
export const resolveLoadedBoard = (): LykillBoard | null => loadedBoardOf(useBoardStore.getState());

export function getOffPcbSwitches(
  state: Pick<KeyboardState, 'offPcbSwitchesByBoard'>,
  boardId: string,
): LykillSwitch[] {
  return state.offPcbSwitchesByBoard[boardId] ?? [];
}

/** The ids of the board's own native switches the user has deleted. */
export function getRemovedNativeSwitchIds(
  state: Pick<KeyboardState, 'removedNativeSwitchIdsByBoard'>,
  boardId: string,
): string[] {
  return state.removedNativeSwitchIdsByBoard[boardId] ?? [];
}

/** True when `keyId` names a board-native switch the user has deleted. */
export function isRemovedNativeSwitch(
  state: Pick<KeyboardState, 'removedNativeSwitchIdsByBoard'>,
  boardId: string,
  keyId: string,
): boolean {
  return getRemovedNativeSwitchIds(state, boardId).includes(keyId);
}

/**
 * The board with its off-PCB switches appended and its deleted switches (the ids `removedNativeIds` marks, the
 * file's or the added ones) filtered out and carried beside -- the one merge boundary every consumer
 * of "what switches does this board have right now" goes through: key
 * nodes, the thumb-count label, the live collision test, T-numbering, and
 * (via `getEffectiveSwitches` below) every add/placement resolver in this
 * file. Returns the same object when there is nothing to append or remove,
 * so memoised consumers do not re-render.
 *
 * Each appended switch carries `USER_ADDED_SWITCH_MARKER`, so the
 * well's column-home resolver (`resolveColumnPlacement`) can tell a user-added
 * key from one the board declares and never hand the added key a column's
 * home-row role. Stamped here, at the one merge boundary; the stored additions
 * do not carry it. Transient: the stored
 * switches and the board object are untouched -- a native switch is never
 * spliced out of `board.switches` itself (canonical spec Section 8: base
 * boards are read-only templates), only excluded from what this function
 * returns.
 *
 * An addition whose id the board already has is the board's own (a Save wrote it into the file;
 * an undo past the Save can bring the stored record back): the board's switch stands and the record is not appended.
 */
export function withOffPcbSwitches(
  board: LykillBoard,
  offPcb: readonly LykillSwitch[],
  removedNativeIds: readonly string[] = [],
): LykillBoard {
  const hasRemovals = removedNativeIds.length > 0;
  if (offPcb.length === 0 && !hasRemovals) return board;
  const removedSet = hasRemovals ? new Set(removedNativeIds) : null;
  const baseSwitches = removedSet ? board.switches.filter((sw) => !removedSet.has(sw.id)) : board.switches;
  const own = offPcb.length > 0 ? new Set(board.switches.map((sw) => sw.id)) : null;
  const marked = offPcb.filter((sw) => !own?.has(sw.id)).map((sw) => ({ ...sw, [USER_ADDED_SWITCH_MARKER]: true as const }));
  if (marked.length === 0 && !hasRemovals) return board;
  // The deleted switches, the file's and the added ones alike, leave `switches` and ride beside it, as the board has
  // them here (`deletedSwitchesOf`): a delete keeps the key's definition and its cell.
  const isDeleted = (sw: LykillSwitch): boolean => removedSet?.has(sw.id) ?? false;
  const deleted = [...board.switches, ...marked].filter(isDeleted);
  return withDeletedSwitches(
    { ...board, switches: [...baseSwitches, ...marked.filter((sw) => !isDeleted(sw))] }, [...deletedSwitchesOf(board), ...deleted],
  );
}

/**
 * The board's effective switch list right now -- its own switches minus any
 * tombstones, plus its off-PCB additions -- via
 * `withOffPcbSwitches`, so this never drifts from the render path's answer.
 * Every internal add/placement resolver below uses this in place of a raw
 * `[...board.switches, ...offPcb]`, so a deleted native switch stops
 * participating in anchor resolution, clearance/collision, and T-numbering
 * the same way it stops being rendered.
 *
 * With the SHOWN thumb cluster swapped in (`resolveShownThumbCluster`: the project's), the same board the canvas draws, so the thumb count, every add's anchor and every reset read
 * the keys on screen.
 */
export function getEffectiveSwitches(state: EffectiveSwitchState, board: LykillBoard): LykillSwitch[] {
  return resolveShownBoard(state, board).switches;
}

/**
 * The file's switches the user deleted, as the layout an add is made in shows them (`deletedSwitchesOf`): at the shown
 * pitch, and in the well (`well`) at their welled seats. The places an add that lands on one brings it back.
 */
export function getDeletedSwitches(state: EffectiveSwitchState, board: LykillBoard, well: boolean): readonly LykillSwitch[] {
  const shown = resolveShownBoard(state, board);
  return deletedSwitchesOf(well ? seatedBoardOf(shown) : shown);
}

/** What the shown pitch reads off the store: the switch, the cap, the remap toggle and the project's own welled thumb shapes. */
type ShownPitchState = Pick<KeyboardState, 'switchType' | 'defaultKeycapProfile' | 'remapToSwitchPitch'>
  & Partial<Pick<KeyboardState, 'boardThumbShapes'>>;

/**
 * The scale from `board`'s file positions to the current switch and cap (`pitchScaleOf`):
 * `{1, 1}` with the "Remap to switch pitch" toggle off (the default) and for a PCB-tier or Prebuilt board. (A save writes a switch change's bake, `partPicker.rescale.ts`.)
 */
function shownPitchScaleOf(state: ShownPitchState, board: LykillBoard): PitchMm {
  return pitchScaleOf(board, state.switchType, state.defaultKeycapProfile, isPcbTierBoard(board.id), state.remapToSwitchPitch);
}

/**
 * `board` at the shown pitch: the project's own welled thumb shape (`boardThumbShapes`) laid
 * on first, then every position scaled (`withPitchScaledBoard`, the welled seats with it), so the shape scales with the layout. Never
 * written to the file. `atFilePitch`: the shape laid on, nothing scaled (the seed of that shape reads this).
 */
function withShownPitch(
  board: LykillBoard, state: ShownPitchState, options: { atFilePitch?: boolean } = {},
): LykillBoard {
  const own = state.boardThumbShapes?.[board.id];
  const withOwn = own && own !== welledThumbShapeOf(board) ? withWelledThumbShape(board, own) : board;
  return options.atFilePitch ? withOwn : withPitchScaledBoard(withOwn, shownPitchScaleOf(state, board));
}

/**
 * The board the shown layout is built from, before the thumb cluster swap: the board with its stored off-PCB
 * additions folded in, at the shown pitch (`withShownPitch`: the additions go INTO `withPitchScaledBoard`'s input, so
 * a switch change or a cap scales them with the board), then its deleted switches out and `extra`
 * merged (`withOffPcbSwitches`). The stored additions are kept at the file's pitch (`offPcbSwitchesAtFilePitch`);
 * `extra`, a candidate add planned against the SHOWN board, is already at the shown pitch and is not scaled.
 */
export function resolveRenderBoard(
  state: RenderBoardState, board: LykillBoard,
  options: { extra?: readonly LykillSwitch[]; atFilePitch?: boolean } = {},
): LykillBoard {
  const assigned = withShownKeymap(state.keymapEditsByBoard, withShownAssignment(state.assignmentEditsByBoard, board));
  const scaled = withShownPitch(withOffPcbSwitches(assigned, getOffPcbSwitches(state, board.id)), state, options);
  return withOffPcbSwitches(scaled, options.extra ?? [], getRemovedNativeSwitchIds(state, board.id));
}

/**
 * The pitch an add is seated at: with the "Remap to switch pitch" toggle on, the current switch's effective
 * pitch (`effectivePitchMm`); off, the loaded board's NATIVE pitch (the switch its file names, `nativeSwitchOf`), where
 * the board's own keys sit. No loaded board: the current switch's. Through the one table.
 */
export function addPitchOf(
  state: Pick<KeyboardState, 'switchType' | 'defaultKeycapProfile' | 'remapToSwitchPitch'>,
): PitchMm {
  const board = resolveLoadedBoard();
  if (board && !state.remapToSwitchPitch) return switchPitchMm(nativeSwitchOf(board));
  return effectivePitchMm(state.switchType, state.defaultKeycapProfile);
}

/**
 * `switches`, planned against the shown board (so at the shown pitch), put at the file's pitch, where the store keeps
 * its off-PCB additions (`resolveRenderBoard` scales them with the board): the inverse of the pitch view, run
 * through the same `withPitchScaledBoard` at the reciprocal scale on the shown board with the new switches in it
 * (so the matrix about the body origin, a thumb cluster in its own frame). The same switches at a unit scale.
 */
export function offPcbSwitchesAtFilePitch(
  state: RenderBoardState, board: LykillBoard, switches: readonly LykillSwitch[],
): LykillSwitch[] {
  const scale = shownPitchScaleOf(state, board);
  if (isUnitScale(scale) || switches.length === 0) return [...switches];
  // The shown board with the new switches in, deleted natives still in: the clusters are the ones the scale will see.
  const shown = withOffPcbSwitches(
    withShownPitch(withOffPcbSwitches(withShownAssignment(state.assignmentEditsByBoard, board), getOffPcbSwitches(state, board.id)), state), switches,
  );
  const back = withPitchScaledBoard(shown, { x: 1 / scale.x, y: 1 / scale.y });
  const at = new Map(back.switches.map((sw) => [sw.id, sw]));
  return switches.map((sw) => {
    const file = at.get(sw.id);
    return file ? { ...sw, x: Number(file.x.toFixed(3)), y: Number(file.y.toFixed(3)) } : sw;
  });
}

/** What `resolveRenderBoard` reads off the store. */
export type RenderBoardState = ShownPitchState & Pick<KeyboardState, 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard' | 'assignmentEditsByBoard' | 'keymapEditsByBoard'>;

/**
 * The board as shown: at the shown pitch with the project's own welled thumb shape (`resolveRenderBoard`), its
 * off-PCB additions merged, its deleted switches out, and the shown thumb cluster swapped in
 * (`withShownThumbCluster`, told the own shape is already on). The board the canvas draws, read off the store.
 * `atFilePitch`: the same at the file's own positions.
 */
export function resolveShownBoard(
  state: EffectiveSwitchState, board: LykillBoard, options: { atFilePitch?: boolean } = {},
): LykillBoard {
  const render = resolveRenderBoard(state, board, options);
  return withShownThumbCluster(render, { ...state, boardThumbShapes: undefined }, {
    ...thumbClusterSwapContextOf(state, board.id), removedKeyIds: getRemovedNativeSwitchIds(state, board.id),
  }).board;
}

/** What `getEffectiveSwitches` reads off the store. */
export type EffectiveSwitchState = Pick<KeyboardState,
  | 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard' | 'assignmentEditsByBoard' | 'keymapEditsByBoard' | 'thumbClusterId'
  | 'ergonomicMode' | 'useStandardPcb' | 'isCustomErgoUnlocked' | 'boardThumbShapes'
  | 'switchType' | 'defaultKeycapProfile' | 'remapToSwitchPitch'>;

/** The store fields `EffectiveSwitchState` names: what the loaded board's shown switches are read from. */
export function pickEffectiveSwitchState(s: KeyboardState): EffectiveSwitchState {
  return {
    offPcbSwitchesByBoard: s.offPcbSwitchesByBoard,
    removedNativeSwitchIdsByBoard: s.removedNativeSwitchIdsByBoard,
    assignmentEditsByBoard: s.assignmentEditsByBoard,
    keymapEditsByBoard: s.keymapEditsByBoard,
    thumbClusterId: s.thumbClusterId,
    ergonomicMode: s.ergonomicMode,
    useStandardPcb: s.useStandardPcb,
    isCustomErgoUnlocked: s.isCustomErgoUnlocked,
    boardThumbShapes: s.boardThumbShapes,
    switchType: s.switchType,
    defaultKeycapProfile: s.defaultKeycapProfile,
    remapToSwitchPitch: s.remapToSwitchPitch,
  };
}

/**
 * Default anchor when nothing is selected: the innermost non-thumb switch on
 * the side, so a fresh add lands beside the pointer column.
 */
function defaultAnchor(all: readonly LykillSwitch[], side: LykillSide): LykillSwitch | null {
  const inner = side === 'right' ? -1 : 1;
  let best: LykillSwitch | null = null;
  for (const sw of all) {
    if (sw.side !== side || sw.isThumb) continue;
    if (!best || sw.x * inner > best.x * inner) best = sw;
  }
  return best;
}

/**
 * The switch an add is anchored on: the selected key (falling back to the innermost finger key on the inferred side).
 * Every add resolves its anchor here, so the plus buttons and the commit never disagree.
 */
function resolveAnchor(
  state: Pick<KeyboardState, 'selectedKeyId'>,
  board: LykillBoard,
  all: readonly LykillSwitch[],
): LykillSwitch | null {
  const wantedId = state.selectedKeyId;
  const found = wantedId ? all.find((sw) => sw.id === wantedId) ?? null : null;
  if (found) return found;
  const side: LykillSide = wantedId?.startsWith('R_') ? 'right' : board.topology.bodies[0];
  return defaultAnchor(all, side) ?? all[0] ?? null;
}

/**
 * The Row or Column scope's selected set as the add reads it: the one set the highlight shows
 * (`resolveScopeSetIds`), as switches of `all`, one per finger column for a row (and, on a board with no assignment,
 * one per matrix row for a column, as the matrix rule always gave). Undefined for any other scope.
 */
function scopeAddMembers(
  board: LykillBoard, all: readonly LykillSwitch[], anchor: LykillSwitch, scope: KeyboardState['selectionScope'],
): LykillSwitch[] | undefined {
  if (scope !== 'row' && scope !== 'column') return undefined;
  const ids = new Set(resolveScopeSetIds(board, all, anchor.id, scope) ?? [anchor.id]);
  const members = all.filter((sw) => ids.has(sw.id));
  if (anchor.isThumb) return members;
  if (scope === 'row') return onePerColumn(members);
  return resolveBoardAssignment(board) ? members : onePerRow(members);
}

/**
 * The add a selection-set gesture resolves to on the loaded board (`loadedBoardOf`), from the store's own selection:
 * the anchor is the selected key (`resolveAnchor`), the scope the store's `selectionScope`, its
 * set read from the board's assignment, each switch the cell one step from its own parent in the board's grid
 * (`boardGridOf`, returned with the plan). Pure. `null` when no board is loaded or it has no switch to anchor on. Shared by
 * `addKeyAtSelection` (commits it) and the viewport's plus buttons (evaluate what the commit writes).
 */
export function resolveSelectionAddForState(
  state: Pick<KeyboardState, 'selectedKeyId' | 'selectionScope' | 'keyOverrides'> & PcbSeatClearanceState & EffectiveSwitchState,
  board: LykillBoard | null,
  dx: number,
  dy: number,
): { board: LykillBoard; anchor: LykillSwitch; result: SelectionAddResult; free: FreeAdd | null; grid: AddGrid } | null {
  if (!board) return null;
  const all = getEffectiveSwitches(state, board);
  const anchor = resolveAnchor(state, board, all);
  if (!anchor) return null;
  const grid = gridOfState(state, board);
  const scope = toSelectionAddScope(state.selectionScope);
  const pitch = addPitchOf(state);
  const free = freeAddOf(all, anchor, scope, state.keyOverrides, pitch);
  const result = buildSelectionAdd(all, anchor, scope, dx, dy, addOptionsOf(state, board, all, anchor, grid));
  return { board, anchor, result, free, grid };
}

/** An add the store resolved (`resolveSelectionAddForState`). */
export type PlannedAdd = NonNullable<ReturnType<typeof resolveSelectionAddForState>>;

/** The board's grid (`boardGridOf`): its file's switches and the ones added in the app, by the assignment it shows,
 * the file's keys the user deleted in their cells. */
function gridOfState(
  state: Pick<KeyboardState, 'assignmentEditsByBoard' | 'offPcbSwitchesByBoard' | 'removedNativeSwitchIdsByBoard'>, board: LykillBoard,
): AddGrid {
  return boardGridOf(
    board, getOffPcbSwitches(state, board.id), shownAssignmentOf(state.assignmentEditsByBoard, board), getRemovedNativeSwitchIds(state, board.id),
  );
}

/** What an add from `anchor` among `all` is planned with: the pitch, the PCB rule, the scope's set, the grid and the file's deleted switches. */
function addOptionsOf(
  state: Pick<KeyboardState, 'selectionScope'> & PcbSeatClearanceState & EffectiveSwitchState, board: LykillBoard,
  all: readonly LykillSwitch[], anchor: LykillSwitch, grid: AddGrid,
): SelectionAddOptions {
  return {
    pitch: addPitchOf(state),
    pcb: resolvePcbSeatClearance(state, board),
    members: scopeAddMembers(withShownAssignment(state.assignmentEditsByBoard, board), all, anchor, state.selectionScope),
    grid,
    deleted: getDeletedSwitches(state, board, false),
  };
}

/**
 * The side rule for an add or a move: true when the half selector is on Both on a
 * split board, so what the gesture makes or moves is made on the mirror half too. One half selected,
 * or a one-body board (no mirror), is false and the gesture acts on its own half only.
 */
export function bothHalvesInScope(
  state: Pick<KeyboardState, 'activeBorderSide'>,
  board: Parameters<typeof isSingleBodyBoard>[0],
): boolean {
  return borderSidesOf(state.activeBorderSide, isSingleBodyBoard(board)).length === 2;
}

/** What one add plan returns: the switches it places, or why it refused. */
type AddPlan = { ok: true; switches: LykillSwitch[] } | { ok: false; reason: string };

/**
 * Both halves in scope: `primary` (the switches an add made anchored on `anchor`) plus the same add
 * anchored on `anchor`'s mirror key on the other half, from `plan` (the add's own builder, so the
 * direction, scope and clearance rules are the primary half's, `dx > 0` inboard on either body). The
 * pool the mirror plan reads carries the primary switches, so a cell the primary add took is taken. `switches` is
 * `primary` alone, with `refusal` saying why, when the anchor has no mirror key within tolerance or the mirror add is
 * refused; `refusal` is null when the mirror half has no add to make (one half selected) or made it.
 */
function withMirrorAdd(
  state: Pick<KeyboardState, 'activeBorderSide'>,
  board: LykillBoard,
  all: readonly LykillSwitch[],
  anchor: LykillSwitch,
  primary: LykillSwitch[],
  plan: (pool: readonly LykillSwitch[], anchor: LykillSwitch) => AddPlan,
): { switches: LykillSwitch[]; refusal: string | null } {
  if (!bothHalvesInScope(state, board)) return { switches: primary, refusal: null };
  const mirror = mirrorPartnerOf(anchor.id, all);
  if (!mirror) return { switches: primary, refusal: `${anchor.id} has no mirror key` };
  const mirrored = plan([...all, ...primary], mirror);
  if (!mirrored.ok) return { switches: primary, refusal: `${mirror.id}'s plus is refused: ${mirrored.reason}` };
  return { switches: [...primary, ...mirrored.switches], refusal: null };
}

/**
 * What `addKeyAtSelection` commits for a planned add (`resolveSelectionAddForState`, `planned.result` ok): the planned
 * switches, plus the same add on the mirror half under Both (`withMirrorAdd`, unless `withMirror` is false: the plus
 * evaluates each half on its own), returned at the file's pitch, where the store keeps its additions
 * (`offPcbSwitchesAtFilePitch`). Each switch is its cell's (`keyboardStore.offPcbSwitches.cells.ts`), in the anchor's
 * flat plane where the well or the flat engine poses the board, so a new key never takes its anchor's curved move and
 * the well poses it from its cell; the anchor's stored z, tilts and yaw where the file sets the pose. `mirrorRefusal` is why
 * the mirror half got no add under Both (its cell is taken, or the anchor has no mirror key), null otherwise: the
 * primary half's add stands, and the caller says so where the user sees it.
 */
export function selectionAddSwitchesWithMirror(
  state: Pick<KeyboardState, 'activeBorderSide' | 'selectionScope' | 'keyOverrides'> & PcbSeatClearanceState & EffectiveSwitchState,
  planned: PlannedAdd,
  dx: number,
  dy: number,
  withMirror: boolean,
): { switches: LykillSwitch[]; moves: KeyboardState['keyOverrides']; mirrorRefusal: string | null } {
  if (!planned.result.ok) return { switches: [], moves: {}, mirrorRefusal: null };
  const { board, anchor, grid } = planned;
  const all = getEffectiveSwitches(state, board);
  let mirrorFree: FreeAdd | null = null;
  const mirrorAdd = !withMirror ? { switches: planned.result.switches, refusal: null } : withMirrorAdd(
    state, board, all, anchor, planned.result.switches,
    (pool, mirrorAnchor) => {
      const scope = toSelectionAddScope(state.selectionScope);
      mirrorFree = freeAddOf(pool, mirrorAnchor, scope, state.keyOverrides, addPitchOf(state));
      return buildSelectionAdd(pool, mirrorAnchor, scope, dx, dy, addOptionsOf(state, board, pool, mirrorAnchor, grid));
    },
  );
  const shown = mirrorAdd.switches;
  // A switch that is a deleted file switch coming back keeps the file's place; the new ones go to the file's pitch.
  const removed = new Set(getRemovedNativeSwitchIds(state, board.id));
  const atFilePitch = new Map(
    offPcbSwitchesAtFilePitch(state, board, shown.filter((sw) => !removed.has(sw.id))).map((sw) => [sw.id, sw]),
  );
  const added = shown.map((sw) => atFilePitch.get(sw.id) ?? sw);
  return { switches: added, moves: freeAddMovesOf(added, planned.result.switches.length, planned.free, mirrorFree), mirrorRefusal: mirrorAdd.refusal };
}

/**
 * The move each key of an add made from a key off its slots carries (`freeAddOf`): the first `primaryCount` of `added`
 * are made from the anchor, the rest (the mirror half's) from the mirror anchor.
 */
function freeAddMovesOf(
  added: readonly LykillSwitch[], primaryCount: number, primary: FreeAdd | null, mirror: FreeAdd | null,
): KeyboardState['keyOverrides'] {
  const moves: KeyboardState['keyOverrides'] = {};
  added.forEach((sw, i) => {
    const move = (i < primaryCount ? primary : mirror)?.move;
    if (move) moves[sw.id] = move;
  });
  return moves;
}
