/**
 * KeyboardCanvas ghost view: the board's removed default switches drawn in the viewport at the places the file gives
 * them, see-through (`useGhostDraw`, the ghost the selection's move and a picked part wear), so one can be picked and put
 * back (Edit menu's Show Removed Switches, `removedGhostsShown`).
 *
 * The ghosts are drawn only: nothing here is a key node of the half, so no case stage, collision test or key read sees
 * them. A ghost stands where its restore puts the switch (`getDeletedSwitches`: the shown pitch and thumb cluster, flat
 * plane), on its own half. A picked ghost shows the board's add sprite (`AddButton`, on the seat the adjacency
 * overlay's sprites stand on) over it; a click on it restores the switch (`restoreRemovedSwitch`, outside the undo
 * history).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore, type SwitchType } from '@/stores/keyboardStore';
import { getDeletedSwitches, loadedBoardOf } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { useBoardStore } from '@/stores/boardStore';
import { fileSetsPose, type LykillBoard, type LykillSwitch } from '@/types/lykillBoard';
import { poseBottomToTopOffset, poseToEuler } from '@/types/lykillBoard.pose';
import type { KeyNode } from '@/types/keyboardTypes';
import '@/types/keyboardTypes.switchShape'; // KeyNode.unitHeight / .kind augmentation
import { RealisticSwitchAndKeycap } from '../keyModels';
import { AddButton } from '../AddButton';
import { BUTTON_SCALE, ZoomedMarker } from '../AdjacencyOverlay.marker';
import { useGhostDraw } from '../SelectionGizmo/SelectionGizmo.ghost';
import { EFFECTIVE_SWITCH_STATE_KEYS, pickStateKeys } from './KeyboardCanvas.stateKeys';

/** How far over a ghost's plate datum the add sprite stands, mm: above the cap. */
const ADD_LIFT_MM = 10;

/**
 * The key node a removed switch is drawn as, at its record's place: a flat board's at its x, y on the plane, a board whose
 * file sets the pose (`fileSetsPose`) at its stored pose, its bottom-face datum moved to the plate top as the half's own
 * key nodes do.
 */
function ghostNodeOf(sw: LykillSwitch, side: 'left' | 'right', posed: boolean): KeyNode {
  const [dx, dy, dz] = posed ? poseBottomToTopOffset(sw.rotationDeg, sw.tiltXDeg ?? 0, sw.tiltYDeg ?? 0) : [0, 0, 0];
  return {
    keyId: sw.id,
    position: [sw.x + dx, sw.y + dy, sw.z + dz],
    rotation: poseToEuler(sw.rotationDeg, sw.tiltXDeg ?? 0, sw.tiltYDeg ?? 0),
    label: '',
    isThumb: sw.isThumb ?? false,
    side,
    col: sw.col,
    row: sw.row,
    unitWidth: sw.unitWidth ?? 1,
    unitHeight: sw.unitHeight ?? 1,
    kind: sw.kind,
    part: sw.part,
    socket: sw.socket,
    keycapProfile: sw.keycapProfile,
    anatomicalCol: sw.anatomicalCol,
  };
}

/** The ghosts of half `side`: the removed switches of `board` that belong to it (a one-body board's, on the half shown). */
function useGhostNodes(side: 'left' | 'right', board: LykillBoard | null, shown: boolean): KeyNode[] {
  const state = useKeyboardStore(useShallow((s) => pickStateKeys(EFFECTIVE_SWITCH_STATE_KEYS, s)));
  return useMemo(() => {
    if (!board || !shown) return [];
    const posed = fileSetsPose(board);
    return getDeletedSwitches(state, board, false)
      .filter((sw) => sw.side === 'center' || sw.side === side)
      .map((sw) => ghostNodeOf(sw, side, posed));
  }, [state, board, shown, side]);
}

interface GhostKeyProps {
  node: KeyNode;
  picked: boolean;
  switchType: SwitchType;
  showKeycaps: boolean;
  showSwitches: boolean;
}

/** One removed switch: its model as a ghost, and over it, when picked, the add that puts it back. */
const GhostKey: React.FC<GhostKeyProps> = ({ node, picked, switchType, showKeycaps, showSwitches }) => {
  const ref = useRef<Group>(null);
  useGhostDraw(ref, true);
  const selectGhost = useKeyboardStore((s) => s.selectGhost);
  const restoreRemovedSwitch = useKeyboardStore((s) => s.restoreRemovedSwitch);
  const [x, y, z] = node.position;
  return (
    <>
      <group ref={ref}>
        <RealisticSwitchAndKeycap
          keyNode={node}
          switchType={switchType}
          isSelected={picked}
          isSecondarySelected={false}
          isColliding={false}
          isClearanceDeficit={false}
          isThinWeb={false}
          showKeycaps={showKeycaps}
          showSwitches={showSwitches}
          onSelect={selectGhost}
        />
      </group>
      {picked && (
        <ZoomedMarker position={[x, y, z + ADD_LIFT_MM]}>
          <AddButton position={[0, 0, 0]} scale={BUTTON_SCALE} onClick={() => restoreRemovedSwitch(node.keyId)} />
        </ZoomedMarker>
      )}
    </>
  );
};

interface KeyboardCanvasGhostsProps {
  side: 'left' | 'right';
  switchType: SwitchType;
  showKeycaps: boolean;
  showSwitches: boolean;
}

/** Half `side`'s ghosts, inside the half's frame while the ghost view is on; the Assign panel shows none. */
export const KeyboardCanvasGhosts: React.FC<KeyboardCanvasGhostsProps> = ({ side, switchType, showKeycaps, showSwitches }) => {
  const shown = useKeyboardStore((s) => s.removedGhostsShown && !s.assignOpen);
  const pickedId = useKeyboardStore((s) => s.selectedGhostId);
  const board = useBoardStore(loadedBoardOf);
  const nodes = useGhostNodes(side, board, shown);
  return (
    <>
      {nodes.map((node) => (
        <GhostKey
          key={node.keyId}
          node={node}
          picked={node.keyId === pickedId}
          switchType={switchType}
          showKeycaps={showKeycaps}
          showSwitches={showSwitches}
        />
      ))}
    </>
  );
};
