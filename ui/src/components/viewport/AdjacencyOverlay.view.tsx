/**
 * AdjacencyOverlay.view -- the one overlay of plus and delete buttons, drawn for whatever source feeds it
 * (`AdjacencyOverlay.source.ts`): the keyboard's half (`AdjacencyOverlay.tsx`) or a craft's panel
 * (`CraftCanvas/craftPanel.adds.ts`). Its positions are in the frame of the group it is drawn in.
 *
 * THE PLUS IS EVALUATED ON A SELECTION THAT STANDS STILL, under the Select tool alone (`useAddButtonsDrawn`): once when
 * the selection is made, once when an edit ends. While an edit is in progress (a drag in the viewport,
 * `geometryStore.activeDrag`; or the source's own edit held open as one undo step, `AdjacencyAddSource.editing`) nothing
 * is evaluated: the plus buttons stand frozen where they stood when it began, disabled, and the edit's end evaluates
 * them once. The delete is fitted clear of every plus on screen each frame (`useDeleteClearOfArrows`), and every marker
 * is sized by the one zoom rule (`ZoomedMarker`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useRef } from 'react';
import { useGeometryStore } from '@/stores/geometryStore';
import { AddButton } from './AddButton';
import { DeleteButton } from './DeleteButton';
import { useDeleteClearOfArrows } from './AdjacencyOverlay.placement';
import { BUTTON_SCALE, ZoomedMarker } from './AdjacencyOverlay.marker';
import { FIT_EXCLUDED } from './CameraController.fit';
import { useAddButtonsDrawn, type AdjacencyAddSource, type OverlayPlus } from './AdjacencyOverlay.source';

const NO_PLUSES: OverlayPlus[] = [];

/** The buttons `source` hands, in a group named `name`. */
export const AdjacencyOverlayView: React.FC<{ name: string; source: AdjacencyAddSource }> = ({ name, source }) => {
  const selectTool = useAddButtonsDrawn();
  const dragging = useGeometryStore((g) => g.activeDrag !== null);
  const editInProgress = dragging || source.editing;
  const skipsAdds = !selectTool || !source.held;
  const livePluses = skipsAdds || editInProgress ? NO_PLUSES : source.pluses();
  // No plus drawn: the source lets its last evaluation go.
  const { drop } = source;
  useEffect(() => { if (skipsAdds) drop?.(); }, [skipsAdds, drop]);

  // The buttons as they stood when an edit began, drawn frozen and disabled until it ends.
  const frozenPluses = useRef<OverlayPlus[]>([]);
  const frozen = !skipsAdds && editInProgress;
  if (!frozen) frozenPluses.current = livePluses;
  const pluses = frozen ? frozenPluses.current : livePluses;
  const remove = selectTool ? source.remove : null;

  // The arrows are placed first; the delete is fitted clear of all of them.
  const deleteRef = useDeleteClearOfArrows(remove?.position ?? null, pluses.map((p) => p.position), BUTTON_SCALE);

  if (!selectTool || (pluses.length === 0 && remove === null)) return null;

  return (
    <group name={name} userData={FIT_EXCLUDED}>
      {/* The plus sprites: each over the switch(es) it adds */}
      {pluses.map((plus) => (
        <ZoomedMarker key={plus.key} position={plus.position}>
          <AddButton position={[0, 0, 0]} scale={BUTTON_SCALE} disabled={frozen} onClick={plus.add} />
        </ZoomedMarker>
      ))}

      {/* The delete sprite */}
      {remove !== null && (
        <group key={remove.key} ref={deleteRef} position={remove.position}>
          <DeleteButton position={[0, 0, 0]} scale={BUTTON_SCALE} onClick={remove.remove} />
        </group>
      )}
    </group>
  );
};
