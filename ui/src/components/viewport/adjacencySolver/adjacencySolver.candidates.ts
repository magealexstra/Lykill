/**
 * Candidate Adjacency Calculation Engine -- the solver.
 *
 * Computes the delete candidate the viewport pins to a selection on a loaded board: for a key, the key itself; for a
 * row or a column, the one selected set (`scopeSetIdsOf`); for the thumb cluster, its outermost member. The plus
 * buttons are the selection-set adds (`AdjacencyOverlay.freeDirections.ts`). One function per selection mode;
 * `computeDeleteCandidate` picks the mode. The delete's home is a free corner of a key, never a face
 * (`adjacencySolver.deleteHome.ts`).
 *
 * Strictly zero emojis.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import type { SelectionScope } from '@/stores/keyboardStore';
import type { LykillBoard } from '@/types/lykillBoard';
import {
  getEffectiveSwitches, resolveThumbClusterOutermost, addPitchOf,
} from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { resolveThumbClusterT1 } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches.placement';
import { computePinnedPosition } from './adjacencySolver.geometry';
import { chooseDeleteHome, keyCornerOrder } from './adjacencySolver.deleteHome';
import type { AdjacencySolveState, DeleteCandidate } from './adjacencySolver.types';

type Side = 'left' | 'right';

/** Height above the key the pinned buttons sit at. */
const PIN_LIFT_MM = 6.0;

/** The key furthest along `sign` on world axis `axis` (0 = x, 1 = y): the end of a line the delete stands beside. */
function endNodeOf(nodes: readonly KeyNode[], axis: 0 | 1, sign: number): KeyNode {
  return nodes.reduce((best, n) => (sign * n.position[axis] > sign * best.position[axis] ? n : best), nodes[0]);
}

/**
 * Key selection, matrix or thumb: the key comes off the board outright (`remove_key`, `matrixActions.removeKey`,
 * the same as the toolbar's Trash icon). The delete stands at a free corner of the key; the plus buttons stand on
 * the face seats every corner clears.
 */
function solveKeyMode(
  selectedKeyId: string,
  side: Side,
  nodes: KeyNode[],
  state: AdjacencySolveState,
): DeleteCandidate | null {
  const selectedNode = nodes.find((n) => n.keyId === selectedKeyId);
  if (!selectedNode) return null;
  return {
    id: selectedKeyId,
    position: chooseDeleteHome(
      [{ anchor: selectedNode, corners: keyCornerOrder(side) }], nodes, addPitchOf(state), PIN_LIFT_MM, [],
    ),
    side,
    actionType: 'remove_key',
  };
}

/**
 * Row selection: the delete stands beside the row's end, at a free corner past it: the outboard end first, then the
 * inboard one; below the row before above it.
 */
function solveRowMode(
  selectedKeyId: string,
  side: Side,
  nodes: KeyNode[],
  state: AdjacencySolveState,
  scopeIds: ReadonlySet<string>,
): DeleteCandidate | null {
  const rowNodes = nodes.filter((n) => scopeIds.has(n.keyId));
  if (rowNodes.length === 0) return null;
  const out = side === 'left' ? -1 : 1;
  return {
    id: `delete_row_${selectedKeyId}`,
    position: chooseDeleteHome(
      [
        { anchor: endNodeOf(rowNodes, 0, out), corners: [[out, -1], [out, 1]] },
        { anchor: endNodeOf(rowNodes, 0, -out), corners: [[-out, -1], [-out, 1]] },
      ],
      nodes, addPitchOf(state), PIN_LIFT_MM, [],
    ),
    side,
    actionType: 'remove_row',
  };
}

/**
 * Column selection: the delete stands beside the column's end, at a free corner past it: the bottom end first, then
 * the top one; the outboard side before the inboard one.
 */
function solveColumnMode(
  selectedKeyId: string,
  side: Side,
  nodes: KeyNode[],
  state: AdjacencySolveState,
  scopeIds: ReadonlySet<string>,
): DeleteCandidate | null {
  const colNodes = nodes.filter((n) => scopeIds.has(n.keyId));
  if (colNodes.length === 0) return null;
  const out = side === 'left' ? -1 : 1;
  return {
    id: `delete_col_${selectedKeyId}`,
    position: chooseDeleteHome(
      [
        { anchor: endNodeOf(colNodes, 1, -1), corners: [[out, -1], [-out, -1]] },
        { anchor: endNodeOf(colNodes, 1, 1), corners: [[out, 1], [-out, 1]] },
      ],
      nodes, addPitchOf(state), PIN_LIFT_MM, [],
    ),
    side,
    actionType: 'remove_column',
  };
}

/**
 * Thumb cluster selection: the delete removes the side's outermost (highest-T) thumb member -- the mirror of the
 * T1-anchored add, so it undoes the most recent add -- through `remove_key`. It stands at a free corner of that key,
 * clear of the cluster's plus buttons, which stand one pitch out on T1's four faces.
 */
function solveClusterMode(
  side: Side,
  nodes: KeyNode[],
  state: AdjacencySolveState,
  board: LykillBoard,
): DeleteCandidate | null {
  const thumbKeys = nodes.filter((n) => n.isThumb);
  const effective = getEffectiveSwitches(state, board);
  const outermost = resolveThumbClusterOutermost(effective, side);
  if (thumbKeys.length === 0 || !outermost) return null;
  const endKey = thumbKeys.find((n) => n.keyId === outermost.id) ?? thumbKeys[thumbKeys.length - 1];

  const pitch = addPitchOf(state);
  const seats: Array<[number, number, number]> = [];
  const t1 = resolveThumbClusterT1(effective, side);
  const t1Node = t1 ? thumbKeys.find((n) => n.keyId === t1.id) : undefined;
  if (t1Node) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      seats.push(computePinnedPosition(t1Node.position, t1Node.rotation, [dx * pitch.x, dy * pitch.y, PIN_LIFT_MM]));
    }
  }

  return {
    id: outermost.id,
    position: chooseDeleteHome([{ anchor: endKey, corners: keyCornerOrder(side) }], nodes, pitch, PIN_LIFT_MM, seats),
    side,
    actionType: 'remove_key',
  };
}

/**
 * The delete candidate for the selection on the loaded board; null with no board loaded, nothing selected or no key
 * to remove.
 */
export function computeDeleteCandidate(
  selectedKeyId: string | null,
  selectionMode: SelectionScope,
  leftNodes: KeyNode[],
  rightNodes: KeyNode[],
  state: AdjacencySolveState,
  /** The Row or Column scope's one selected set (`scopeSetIdsOf`); the delete stands at its end key. */
  scopeKeyIds: readonly string[] | null,
  /** The loaded board (`loadedBoardOf`). */
  board: LykillBoard | null,
): DeleteCandidate | null {
  if (!board || !selectedKeyId) return null;

  // The side is the half the selected key is drawn on (a one-body board draws on the left).
  const side: Side = rightNodes.some((n) => n.keyId === selectedKeyId) ? 'right' : 'left';
  const nodes = side === 'left' ? leftNodes : rightNodes;
  const scopeIds = scopeKeyIds ? new Set(scopeKeyIds) : null;

  switch (selectionMode) {
    case 'key':
      return solveKeyMode(selectedKeyId, side, nodes, state);
    case 'row':
      return scopeIds ? solveRowMode(selectedKeyId, side, nodes, state, scopeIds) : null;
    case 'column':
      return scopeIds ? solveColumnMode(selectedKeyId, side, nodes, state, scopeIds) : null;
    case 'layer':
      // A thumb key's layer is the cluster (its outermost member goes); a matrix key's layer deletes the key itself.
      return nodes.find((n) => n.keyId === selectedKeyId)?.isThumb
        ? solveClusterMode(side, nodes, state, board)
        : solveKeyMode(selectedKeyId, side, nodes, state);
    default:
      return null;
  }
}
