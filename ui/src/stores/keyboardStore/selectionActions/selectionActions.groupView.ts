/**
 * selectionActions.groupView -- the one selection as the edit panel and the part picker read it: its members (keys,
 * thumb keys and parts), the keys an edit writes with each one's six move fields (`useSelectionGroup`,
 * `selectionGroupOf`), and the value a field shows when every member shares it (`sharedField`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SelectionMember } from '@/types/keyboardTypes.selectionSet';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyboardState } from '../types';
import { selectionMembersOf, type GroupMembersState } from './selectionActions.group';
import type { ThumbMovesState } from '../keyboardStore.thumbMoves';
import { pickEffectiveSwitchState, resolveLoadedBoard } from '../keyboardStore.offPcbSwitches';
import { readThumbDelta } from './selectionActions.thumbDeltas';
import { keyMoveViewOf, moveLevelShown } from './selectionActions.keyPlaces';
import { useShallow } from 'zustand/react/shallow';
import { useBoardStore } from '@/stores/boardStore';

/** A field over the set: the value every member shares, or `mixed` when they differ. */
export interface SharedField<T> {
  value: T | undefined;
  mixed: boolean;
}

/** The shared value of `values`, or mixed (value undefined) when any two differ. */
export function sharedField<T>(values: readonly T[]): SharedField<T> {
  if (values.length === 0) return { value: undefined, mixed: false };
  const first = values[0];
  return values.every((v) => v === first) ? { value: first, mixed: false } : { value: undefined, mixed: true };
}

/** The six move fields of one key: its thumb delta on a loaded board's thumb key, else its override as the level shown holds it (the welled level's six fields, the hand pose level's `handMove`, the place level's place read as the shift and spin it is, `keyMoveViewOf`). */
export interface KeyMove {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

/** The selection as the edit panel reads it. */
export interface SelectionGroupView {
  /** Every member of the one selection in click order: keys, thumb keys and parts, the edit scope's halves only. */
  members: SelectionMember[];
  /** The members that are parts. */
  parts: SelectedPart[];
  /** More than one member selected: the panel shows shared fields and writes every key. */
  isGroup: boolean;
  /** The keys an edit writes: the selected keys the edit scope lets move. */
  ids: string[];
  /** Each key's half. */
  sides: ('left' | 'right')[];
  /** Each key's override (an empty one when it has none). */
  overrides: KeyOverride[];
  /** Each key's six move fields. */
  moves: KeyMove[];
  /** 'Left Half', 'Right Half' or 'Both Halves' across the members. */
  sideLabel: string;
}

/** The store fields the selected set is read from: the selection, the edit scope's half, the board's switches, the moves. */
type SelectionGroupState = Pick<KeyboardState, 'selectedKeyId' | 'selectedMembers' | 'keyOverrides' | 'flatHandPose'>
  & GroupMembersState & ThumbMovesState;

function pickSelectionGroupState(s: KeyboardState): SelectionGroupState {
  return {
    selectedKeyId: s.selectedKeyId,
    selectedMembers: s.selectedMembers,
    keyOverrides: s.keyOverrides,
    flatHandPose: s.flatHandPose,
    activeBorderSide: s.activeBorderSide,
    thumbSwitchDeltas: s.thumbSwitchDeltas,
    boardThumbMoves: s.boardThumbMoves,
    ...pickEffectiveSwitchState(s),
  };
}

function moveOf(state: SelectionGroupState, keyId: string, isThumb: boolean, side: 'left' | 'right'): KeyMove {
  const board = resolveLoadedBoard();
  if (board && isThumb) {
    return readThumbDelta(state.thumbSwitchDeltas, { boardId: board.id, kind: 'switch', switchId: keyId, side });
  }
  const ov = keyMoveViewOf(state.keyOverrides[keyId], moveLevelShown(state, board)) || {};
  return {
    offsetX: ov.offsetX || 0, offsetY: ov.offsetY || 0, offsetZ: ov.offsetZ || 0,
    rotX: ov.rotX || 0, rotY: ov.rotY || 0, rotZ: ov.rotZ || 0,
  };
}

/**
 * The one selection as the panel shows it (`selectionMembersOf`); `isGroup` is false for one member. The per-key lists
 * (`ids`, `sides`, `overrides`, `moves`) hold the keys of a set; a lone key lists its id alone.
 */
export function useSelectionGroup(): SelectionGroupView {
  const state = useKeyboardStore(useShallow(pickSelectionGroupState));
  // The loaded board is read through `resolveLoadedBoard`: a change of it renders the panel again.
  useBoardStore((s) => s.activeBoard);
  return selectionGroupOf(state);
}

/** The one selection of `state` as the panel shows it (`useSelectionGroup`, read once). */
export function selectionGroupOf(state: SelectionGroupState): SelectionGroupView {
  const members = selectionMembersOf(state);
  const parts = members.filter((m) => m.kind === 'part').map((m): SelectedPart => ({ id: m.id, side: m.side }));
  if (members.length < 2) {
    return { members, parts, isGroup: false, ids: state.selectedKeyId ? [state.selectedKeyId] : [], sides: [], overrides: [], moves: [], sideLabel: '' };
  }
  const keys = members.filter((m) => m.kind !== 'part');
  const sides = new Set(members.map((m) => m.side));
  return {
    members,
    parts,
    isGroup: true,
    ids: keys.map((m) => m.id),
    sides: keys.map((m) => m.side),
    overrides: keys.map((m) => state.keyOverrides[m.id] || {}),
    moves: keys.map((m) => moveOf(state, m.id, m.kind === 'thumb', m.side)),
    sideLabel: sides.size > 1 ? 'Both Halves' : sides.has('right') ? 'Right Half' : 'Left Half',
  };
}
