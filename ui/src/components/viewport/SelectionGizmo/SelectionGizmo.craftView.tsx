/**
 * SelectionGizmo.craftView -- THE PANEL'S PLANE target (`CraftPartGizmo`): a craft's selection set moved along its
 * panel's plane or turned about its normal, standing on the set's centre with its handles along the Nudge Frame, through
 * the one control (`GizmoControl`); the drag writes each part's x, y and yaw into the craft file, one undo step of the
 * craft's history (`SelectionGizmo.craftPanel.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import {
  applyCraftSetDrag, craftAnchorOf, craftDragStartOf, craftGizmoAxesOf, type CraftDragStart, type CraftPanelTarget,
} from './SelectionGizmo.craftPanel';
import { TransformTool, useKeyboardStore } from '@/stores/keyboardStore';
import React, { useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { OrbitControls as OrbitControlsImpl, TransformControls as TransformControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { beginGizmoClickGuard, endGizmoClickGuard } from './SelectionGizmo.clickGuard';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { craftGroupOf } from '@/components/studio/craft/craftPlacing';
import { watchForLostRelease, GizmoControl } from './SelectionGizmo.control';
import { beginViewportDrag } from './SelectionGizmo.dragSignal';

interface CraftPartGizmoProps {
  target: CraftPanelTarget;
  /** The edit bar's tool (the keyboard store's `transformTool`), past Select. */
  tool: Exclude<TransformTool, 'select'>;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** The anchor's world matrix. */
function worldMatrixOf(anchor: THREE.Group): THREE.Matrix4 {
  anchor.updateMatrixWorld(true);
  return anchor.matrixWorld.clone();
}

/** THE PANEL'S PLANE target (see the header): the craft's selection set on the anchor part's panel, moved along the
 * plane or turned about its normal. Mounted at the scene root, so the anchor's matrix is its world matrix. */
export const CraftPartGizmo: React.FC<CraftPartGizmoProps> = ({ target, tool, orbitControlsRef }) => {
  const anchorRef = useRef<THREE.Group>(null!);
  const controlsRef = useRef<TransformControlsImpl>(null);
  const isDraggingRef = useRef(false);
  // The plane, the anchor and the set the drag began on: the drag writes that set whatever re-renders meanwhile.
  const startRef = useRef<CraftDragStart | null>(null);
  const endDragSignalRef = useRef<(() => void) | null>(null);
  const endLostWatchRef = useRef<(() => void) | null>(null);
  // The selection set on the anchor's panel, where it stands; the handles follow the Nudge Frame.
  const file = useCraftStore((s) => s.open?.file ?? null);
  const ids = useCraftStore(useShallow(craftGroupIdsOf));
  const set = useMemo(() => (file === null ? [] : craftGroupOf(file, ids).filter((m) => m.face === target.face)), [file, ids, target.face]);
  const nudgeFrame = useKeyboardStore((s) => s.nudgeFrame);

  const placeAnchor = () => {
    if (!anchorRef.current || isDraggingRef.current) return;
    const { position, quaternion } = craftAnchorOf(target, set, nudgeFrame);
    anchorRef.current.position.copy(position);
    anchorRef.current.quaternion.copy(quaternion);
    anchorRef.current.updateMatrixWorld(true);
  };
  useLayoutEffect(placeAnchor);

  // A drag cut short by an unmount (the part let go mid-drag) still closes its undo step and its mark.
  useEffect(() => () => {
    endDragSignalRef.current?.();
    endLostWatchRef.current?.();
    endGizmoClickGuard();
    if (isDraggingRef.current) useCraftStore.getState().endGesture();
    isDraggingRef.current = false;
  }, []);

  const handleDragEnd = () => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    endDragSignalRef.current?.();
    endDragSignalRef.current = null;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endGizmoClickGuard();
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    startRef.current = null;
    useCraftStore.getState().endGesture();
    placeAnchor();
  };

  const handleDragStart = () => {
    beginGizmoClickGuard();
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
    useCraftStore.getState().beginGesture();
    startRef.current = craftDragStartOf(target.frame, worldMatrixOf(anchorRef.current), set, useKeyboardStore.getState().selectionPivot);
    isDraggingRef.current = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = watchForLostRelease(() => isDraggingRef.current, () => controlsRef.current, handleDragEnd);
    endDragSignalRef.current?.();
    endDragSignalRef.current = beginViewportDrag('craftParts');
  };

  const handleObjectChange = () => {
    const start = startRef.current;
    if (!isDraggingRef.current || !anchorRef.current || !start) return;
    applyCraftSetDrag(start, worldMatrixOf(anchorRef.current));
  };

  return (
    <GizmoControl
      anchorRef={anchorRef}
      controlsRef={controlsRef}
      mode={tool}
      enabled
      axes={craftGizmoAxesOf(target, tool)}
      onMouseDown={handleDragStart}
      onObjectChange={handleObjectChange}
      onMouseUp={handleDragEnd}
    />
  );
};
