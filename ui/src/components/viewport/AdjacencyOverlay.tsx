/**
 * Adjacency Interaction 3D Overlay Layer: the keyboard's half.
 *
 * Draws the one overlay (`AdjacencyOverlay.view.tsx`) of billboarding AddButton and DeleteButton sprites for the
 * active selection hierarchy (Key, Row, Column, Cluster) on the loaded board, fed by the keyboard's source
 * (`useKeyboardAddSource`, the seam `AdjacencyOverlay.source.ts`).
 *
 * The plus buttons act on the selection set and sit where the new switch(es)
 * would go in the layout shown, one per free direction
 * (`AdjacencyOverlay.freeDirections.ts`); a click performs exactly that add.
 * The delete button comes from `adjacencySolver/`, fitted clear of every plus
 * on screen each frame (`AdjacencyOverlay.placement.ts`).
 *
 * The plus markers stand at the SELECTED key's drawn centre (its node's
 * position, one pitch out toward where the add lands, in the key's face; never along its own turn), not at the new
 * key's seat, but for a `neither` add, which
 * nothing poses: its plus stands over the key where it lands (`landsHere`). The delete is never on a
 * key's centre; and every marker is sized by the one zoom rule (`zoomScaleFactor`).
 *
 * In Row and Column scope the markers stand on the UNIT. A plus stands one pitch out from
 * the key(s) its add is seated from (`anchorIds`): the end key of the row or column for a one-key extension, the middle
 * of the members for a whole new row or column. The delete stands at the selected set's end key (the set the highlight
 * shows, `scopeSetIdsOf`). In Key scope the one anchor is the selected key.
 *
 * THE PLUS IS EVALUATED ON A SELECTION THAT STANDS STILL (the overlay's rule, `AdjacencyOverlay.view.tsx`): the
 * keyboard's own edit held open is a slider dragged or typed into, or any other edit held as one undo step
 * (`isTransactionActive`).
 *
 * Strictly zero emojis.
 */

import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { KeyNode } from '@/types/keyboardTypes';
import { computeCentroid, computeDeleteCandidate, executeDeleteAction } from './adjacencySolver';
import { dropSelectionAdds, evaluateSelectionAdds, pickSelectionAddState } from './AdjacencyOverlay.freeDirections';
import { addPitchOf, loadedBoardOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { scopeSetIdsOf } from '@/stores/keyboardStore/selectionActions';
import { diagonalDeleteHome, posedPlusPosition } from './AdjacencyOverlay.placement';
import { useAddButtonsDrawn, type AdjacencyAddSource, type OverlayPlus } from './AdjacencyOverlay.source';
import { AdjacencyOverlayView } from './AdjacencyOverlay.view';

interface AdjacencyOverlayProps {
  side: 'left' | 'right';
  leftNodes: KeyNode[];
  rightNodes: KeyNode[];
}

/** The keyboard half's buttons, drawn by the one overlay. */
export const AdjacencyOverlay: React.FC<AdjacencyOverlayProps> = ({ side, leftNodes, rightNodes }) => {
  const source = useKeyboardAddSource(side, leftNodes, rightNodes);
  return <AdjacencyOverlayView name={`adjacency-overlay-${side}`} source={source} />;
};

/** THE KEYBOARD'S SOURCE: the grid-cell plan of the selection set on half `side` (`evaluateSelectionAdds`), each plus
 * at its anchors' drawn centre one pitch out, and the solver's delete (`computeDeleteCandidate`). */
function useKeyboardAddSource(side: 'left' | 'right', leftNodes: KeyNode[], rightNodes: KeyNode[]): AdjacencyAddSource {
  // Every store field the scope set, the solver, the pitch and the selection-set evaluation read (`pickSelectionAddState`).
  const addState = useKeyboardStore(useShallow(pickSelectionAddState));
  const { selectedKeyId, selectionScope } = addState;
  // What the selection-set evaluation reads beyond the store's fields (`SelectionAddContext`).
  const loadedBoard = useBoardStore(loadedBoardOf);
  // The parts' bodies a `neither` add is measured against: subscribed so the overlay renders again when they change;
  // the evaluation reads them itself and its cache keys on them.
  useGeometryStore(useShallow((g) => [g.wallMountsLeft, g.wallMountsRight, g.faceplatePartsLeft, g.faceplatePartsRight]));

  // The buttons draw under the Select tool alone, so nothing of them is computed under another.
  const selectTool = useAddButtonsDrawn();

  // The Row or Column scope's one selected set (null for any other scope, or with no board loaded).
  const scopeIds = useMemo(
    () => (selectTool ? scopeSetIdsOf(addState, loadedBoard) : null),
    [selectTool, addState, loadedBoard],
  );

  // The solver's delete candidate.
  const deleteCandidate = useMemo(() => {
    if (!selectTool) return null;
    return computeDeleteCandidate(
      selectedKeyId,
      selectionScope,
      leftNodes,
      rightNodes,
      addState,
      scopeIds,
      loadedBoard,
    );
  }, [
    selectTool,
    selectedKeyId,
    selectionScope,
    leftNodes,
    rightNodes,
    scopeIds,
    addState,
    loadedBoard,
  ]);

  // The plus buttons come from the selection-set evaluation in the layout shown, handed every input it reads; the
  // evaluation is cached across both halves and the toolbar. The overlay asks for it only while the buttons draw and
  // never while an edit is in progress.
  const editing = useKeyboardStore((s) => s.isTransactionActive);
  const halfNodes = side === 'left' ? leftNodes : rightNodes;
  const addPitch = addPitchOf(addState);

  // Each plus stands at the DRAWN centre (the nodes the canvas and the gizmo read) of the key(s) its
  // add is seated from, one pitch out toward where the add lands (the evaluation's seat, the new keys' middle, taken
  // from the anchors' middle): the selected key in Key scope, the unit's end key for a one-key extension, the middle
  // of the members for a whole row or column. The evaluation's own seat (the new key's, off the switch in the well)
  // only when no anchor is drawn in this half.
  const pluses = (): OverlayPlus[] => (evaluateSelectionAdds(addState, { activeBoard: loadedBoard }) ?? []).filter((c) => c.side === side).map((c) => {
    const anchors = c.anchorIds.map((id) => halfNodes.find((n) => n.keyId === id)).filter((n): n is KeyNode => n !== undefined);
    const add = () => useKeyboardStore.getState().addKeyAtSelection(c.dx, c.dy);
    const key = `selection_add_${c.direction}`;
    if (anchors.length === 0 || c.landsHere) return { key, position: c.position, add };
    const middle = computeCentroid(anchors.map((n) => n.position));
    const way = [0, 1, 2].map((i) => c.position[i] - middle[i]);
    return {
      key,
      add,
      position: computeCentroid(anchors.map((n) => posedPlusPosition(
        n, [n.position[0] + way[0], n.position[1] + way[1], n.position[2] + way[2]], c.direction, addPitch,
      ))),
    };
  });

  // Never on a key's centre (the solver's straight-up fall-back becomes a diagonal corner of the posed key).
  const remove = deleteCandidate && deleteCandidate.side === side
    ? {
      key: deleteCandidate.id,
      position: diagonalDeleteHome(deleteCandidate.position, halfNodes, side, addPitch),
      remove: () => executeDeleteAction(deleteCandidate, useKeyboardStore.getState()),
    }
    : null;

  return { held: Boolean(selectedKeyId), editing, pluses, remove, drop: dropSelectionAdds };
}
