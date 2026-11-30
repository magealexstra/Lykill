/**
 * selectionActions.scope -- the keys each selection scope holds, the one membership every reader takes: the key
 * scope its key; a row or column the one set of `resolveScopeSetIds` (the assignment, else the matrix rule); the
 * layer the keys of the selected key's layer on its half (`sameLayer`: the matrix for a matrix key, the thumb cluster
 * for a thumb key), nothing with no key selected. The moves, the gizmo, the highlight, the resets
 * and the snaps read it, in flat and in curved; the reset reads a key's moves off its procedural pose here too
 * (`keyMovedOffPose`, `curvedAdjustmentsWithout`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyboardState } from '../types';
import type { LykillBoard } from '@/types/lykillBoard';
import { getEffectiveSwitches, resolveLoadedBoard, type EffectiveSwitchState } from '../keyboardStore.offPcbSwitches';
import { withShownAssignment } from '../keyboardStore.assignmentEdits';
import { resolveScopeSetIds } from './selectionActions.scopeSet';
import { isGroupSelection, membersOfIds, selectionGroupOf, type GroupMembersState } from './selectionActions.group';
import { thumbTargetOffBoard } from './selectionActions.thumbDeltas';
import { hasKeyPlace } from './selectionActions.keyPlaces';

type ScopeState = Pick<KeyboardState, 'selectedKeyId' | 'selectionScope'> & EffectiveSwitchState;

/**
 * THE set of the store's Row or Column scope on the loaded board (`loadedBoardOf`), over its effective switches
 * (`resolveScopeSetIds`): what the highlight lights, the moves and the gizmo move, the add extends and the delete
 * removes. Null for another scope, nothing selected, or no board loaded.
 */
export function scopeSetIdsOf(state: ScopeState, board: LykillBoard | null): string[] | null {
  const { selectedKeyId, selectionScope } = state;
  if (!selectedKeyId || (selectionScope !== 'row' && selectionScope !== 'column')) return null;
  return resolveScopeSetIds(
    board && withShownAssignment(state.assignmentEditsByBoard, board), board ? getEffectiveSwitches(state, board) : [], selectedKeyId, selectionScope,
  );
}

/** The scope's set (`scopeSetIdsOf`) over the board as the stores hold it now, for an action. */
export function scopeSetIdsNow(state: ScopeState): string[] | null {
  return scopeSetIdsOf(state, resolveLoadedBoard());
}

/**
 * THE Layer rule: two keys are on one layer when both are thumb keys or both are matrix keys. The set the Layer
 * scope holds (`scopeMemberIdsOf`) and the keys the viewport lights for it are both made with this.
 */
export const sameLayer = (a: { isThumb?: boolean }, b: { isThumb?: boolean }): boolean => Boolean(a.isThumb) === Boolean(b.isThumb);

/**
 * The keys the store's scope holds for the selected key: the key itself; its row or column (`scopeSetIdsOf`); its
 * layer on its half (`sameLayer`; a `center` key is drawn in the left half). Empty with nothing selected; the key
 * alone with no board loaded.
 */
function scopeMemberIdsOf(state: ScopeState): string[] {
  const { selectedKeyId, selectionScope } = state;
  if (!selectedKeyId) return [];
  if (selectionScope === 'key') return [selectedKeyId];
  if (selectionScope === 'row' || selectionScope === 'column') return scopeSetIdsNow(state) ?? [selectedKeyId];
  const board = resolveLoadedBoard();
  if (!board) return [selectedKeyId];
  const all = getEffectiveSwitches(state, board);
  const halfOf = (sw: { side?: string }) => (sw.side === 'right' ? 'right' : 'left');
  const selected = all.find((sw) => sw.id === selectedKeyId);
  if (!selected) return [];
  return all.filter((sw) => halfOf(sw) === halfOf(selected) && sameLayer(sw, selected)).map((sw) => sw.id);
}

/**
 * The keys a move, a turn or a Zero acts on: the selected set (the scope buttons do not apply to a group), else the
 * scope's keys (`scopeMemberIdsOf`), without the keys on a half the edit scope leaves out.
 */
export function selectionTargetIdsOf(
  state: ScopeState & GroupMembersState & Pick<KeyboardState, 'selectedMembers'>,
): string[] {
  if (isGroupSelection(state)) return selectionGroupOf(state).map((m) => m.id);
  return membersOfIds(state, scopeMemberIdsOf(state)).map((m) => m.id);
}

/**
 * The keys a reset or a snap writes for a row / column scope (the scope's members the edit scope lets be moved, as a
 * move writes them), or null for any other selection. A thumb row is the side's thumb row.
 */
export function scopeEditIdsOf(state: ScopeState & GroupMembersState): string[] | null {
  const scoped = scopeSetIdsNow(state);
  return scoped ? membersOfIds(state, scoped).map((m) => m.id) : null;
}

/** The moves a key carries off its procedural pose: the session's override (`keyOverrides`) and the board file's
 * curved adjustment (`boardCurvedAdjustments`, where a load puts a saved board's welled moves) and Hand Pose move
 * (`boardHandPoseMoves`). */
type KeyMovesState = Pick<KeyboardState, 'keyOverrides' | 'boardCurvedAdjustments' | 'boardHandPoseMoves'>;

type MoveFields = Partial<Record<'offsetX' | 'offsetY' | 'offsetZ' | 'rotX' | 'rotY' | 'rotZ', number>>;

const moveOffZero = (o: MoveFields | undefined): boolean =>
  [o?.offsetX, o?.offsetY, o?.offsetZ].some((v) => Math.abs(v ?? 0) > 0.001)
  || [o?.rotX, o?.rotY, o?.rotZ].some((v) => Math.abs(v ?? 0) > 0.0001);

/** Whether the matrix key `keyId` stands off its procedural pose: a move in its override or in the file's layer. */
export const keyMovedOffPose = (state: KeyMovesState, keyId: string): boolean =>
  moveOffZero(state.keyOverrides[keyId]) || hasKeyPlace(state.keyOverrides[keyId]) || moveOffZero(state.keyOverrides[keyId]?.handMove)
  || moveOffZero(state.boardCurvedAdjustments[keyId]) || moveOffZero(state.boardHandPoseMoves[keyId]);

/** The file's layer without the keys `keyIds` (a reset takes their saved moves off, so the next save drops their
 * entries); `null` when none of them has one. A thumb key has none there (its board moves are `boardThumbMoves`). */
export function curvedAdjustmentsWithout(state: KeyMovesState, keyIds: readonly string[]): KeyboardState['boardCurvedAdjustments'] | null {
  if (!keyIds.some((id) => id in state.boardCurvedAdjustments)) return null;
  const next = { ...state.boardCurvedAdjustments };
  for (const id of keyIds) delete next[id];
  return next;
}

/** The file's Hand Pose layer without the keys `keyIds` (as `curvedAdjustmentsWithout`); `null` when none has one. */
export function handPoseMovesWithout(state: KeyMovesState, keyIds: readonly string[]): KeyboardState['boardHandPoseMoves'] | null {
  if (!keyIds.some((id) => id in state.boardHandPoseMoves)) return null;
  const next = { ...state.boardHandPoseMoves };
  for (const id of keyIds) delete next[id];
  return next;
}

/**
 * Is any of the row / column scope's keys off the board's value -- a thumb key's user delta off zero
 * (`thumbTargetOffBoard`), any other key off its procedural pose (`keyMovedOffPose`)? False for any other selection.
 */
export function scopeMovesOffBoard(
  state: ScopeState & GroupMembersState & Parameters<typeof thumbTargetOffBoard>[0] & KeyMovesState,
): boolean {
  const board = resolveLoadedBoard();
  const scoped = scopeSetIdsOf(state, board);
  if (!scoped || !board) return false;
  return membersOfIds(state, scoped).some((m) => (m.kind === 'thumb'
    ? thumbTargetOffBoard(state, { boardId: board.id, kind: 'switch', switchId: m.id, side: m.side })
    : keyMovedOffPose(state, m.id)));
}
