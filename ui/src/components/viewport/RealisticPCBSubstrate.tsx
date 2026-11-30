/**
 * 3D PCB Substrate Viewport Renderer.
 *
 * Draws each half's manufacturer-supplied PCB model (`PcbBoardMesh`) under the half's transform, as the one source
 * of the PCB's look.
 *
 * Standard CAD orientation: Z-up (XY = desk plane, +Z = vertical height).
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore, selectIsPcbRendered } from '@/stores/keyboardStore';
import { selectIsPcbBoardUnshowable } from '@/stores/keyboardStore/keyboardStore.pcbMode';
import { PcbBoardMesh } from './PcbBoardMesh';
import { PcbZones } from './pcb/pcbZones.view';
import { useBoardStore } from '@/stores/boardStore';
import { resolveRenderedPcbDatum } from './enclosure/baseplateZDatums';
import { pcbThicknessMmFor } from '@/types/lykillBoard';
import type { LykillSide } from '@/types/lykillBoard.side';

// =============================================================================
// Type Definitions
// =============================================================================

export interface RealisticPCBSubstrateProps {
  leftTransform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale?: [number, number, number];
  };
  rightTransform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale?: [number, number, number];
  };
  showLeft: boolean;
  showRight: boolean;
}

// =============================================================================
// React Component: RealisticPCBSubstrate
// =============================================================================

export const RealisticPCBSubstrate: React.FC<RealisticPCBSubstrateProps> = ({
  leftTransform,
  rightTransform,
  showLeft,
  showRight,
}) => {
  const { showPCB, switchType } = useKeyboardStore(
    useShallow((s) => ({ showPCB: s.showPCB, switchType: s.switchType })),
  );
  // "A PCB is rendered" is the one fact the key-node path, this mesh and the baseplate standoff columns read.
  // `showPCB` is a pure visibility layer on top of it.
  const isPcbRendered = useKeyboardStore(selectIsPcbRendered);

  const activeBoard = useBoardStore((s) => s.activeBoard);
  const boardId = useBoardStore((s) => s.activeBoardId);
  // A PCB board whose file names no switch standard is shown as nothing, the PCB included.
  const isUnshowable = useKeyboardStore((s) => selectIsPcbBoardUnshowable(s, activeBoard));

  if (!showPCB || !boardId || !isPcbRendered || isUnshowable) {
    return null;
  }

  const leftGlbPath   = activeBoard?.assets.left?.glbPath   ?? null;
  const rightGlbPath  = activeBoard?.assets.right?.glbPath  ?? null;
  const centerGlbPath = activeBoard?.assets.center?.glbPath ?? null;
  const isUnibody     = activeBoard?.topology.isSplit === false;

  // The PCB model's underside is at Z = 0 in its own file. Inside each half group it is mounted at the rendered PCB
  // datum's underside, so its top face is the switch housing bottom (`computeRenderedPcbTopZ`) instead of one board
  // thickness above it. The standoff columns (`buildPcbStandoffColumnsGeometry`, same half frame, same
  // `resolveRenderedPcbDatum`) end on this exact face.
  const pcbUndersideZ = (body: LykillSide): number =>
    resolveRenderedPcbDatum(switchType, pcbThicknessMmFor(activeBoard, body)).undersideZ;
  return (
    <group>
      {showLeft && leftGlbPath && (
        <group
          position={leftTransform.position}
          rotation={leftTransform.rotation}
          scale={leftTransform.scale}
        >
          <group position={[0, 0, pcbUndersideZ('left')]}>
            <PcbBoardMesh
              glbPath={leftGlbPath}
              side="left"
              expectedThicknessMm={pcbThicknessMmFor(activeBoard, 'left')}
              partLabel={`${boardId}-left`}
            />
            <PcbZones side="left" thicknessMm={pcbThicknessMmFor(activeBoard, 'left')} />
          </group>
        </group>
      )}

      {showRight && !isUnibody && rightGlbPath && (
        <group
          position={rightTransform.position}
          rotation={rightTransform.rotation}
          scale={rightTransform.scale}
        >
          <group position={[0, 0, pcbUndersideZ('right')]}>
            <PcbBoardMesh
              glbPath={rightGlbPath}
              side="right"
              expectedThicknessMm={pcbThicknessMmFor(activeBoard, 'right')}
              partLabel={`${boardId}-right`}
            />
            <PcbZones side="right" thicknessMm={pcbThicknessMmFor(activeBoard, 'right')} />
          </group>
        </group>
      )}

      {/* A center-bodied unibody board (no left/right split) keeps its single mesh under assets.center. */}
      {showLeft && isUnibody && centerGlbPath && (
        <group
          position={leftTransform.position}
          rotation={leftTransform.rotation}
          scale={leftTransform.scale}
        >
          <group position={[0, 0, pcbUndersideZ('center')]}>
            <PcbBoardMesh
              glbPath={centerGlbPath}
              side="center"
              expectedThicknessMm={pcbThicknessMmFor(activeBoard, 'center')}
              partLabel={`${boardId}-center`}
            />
            <PcbZones side="center" thicknessMm={pcbThicknessMmFor(activeBoard, 'center')} />
          </group>
        </group>
      )}
    </group>
  );
};
