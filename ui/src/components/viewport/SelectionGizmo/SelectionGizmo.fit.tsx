/**
 * SelectionGizmo.fit -- the part gizmo in FIT TO MOUNT (`partFitStore.ts`): it moves the selected part's board INSIDE ITS
 * MOUNT, the mount itself standing still. A target of the one control (`GizmoControl`), in place of the selection's own
 * while the mode is on for the selected part (`SelectionGizmo.view.tsx`).
 *
 * THE FRAME is the mount's own file frame as the part node draws the mount's model (x across, y up, z along): the
 * anchor stands at the board's origin in it, its axes are the mount's, and the handles (translate only, all three axes)
 * and the direct drag move it along them and nowhere else. No turn is read: the handles for one are not drawn and the
 * board keeps the turn its mount gives it. The direct drag's plane is the plane of two of the mount's axes, the pair
 * whose third axis the camera looks along most, fixed at the press, so the pointer's travel never leaves the mount's axes.
 *
 * THE WRITE is the session's figures (`FitSeat`, the mount's file frame, mm to 0.01), set every frame of a drag: the
 * part node draws the board from them (`partModelInMount`), so the board follows the pointer. Nothing else is written:
 * no board file, no undo step, no case stage (the mount, its cut and its sleeve read the mount's own figures, and the
 * drag holds the case no more than the figures reach it). Escape during a direct drag restores the figures the drag began
 * with.
 *
 * THE FLOOR STOP: the board never passes through the face of its mount it sits on (`SelectionGizmo.fitFloor.ts`): a drag
 * down rests it there and goes no lower; raised, it stays where it is let go, free across and along from there.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl, TransformControls as TransformControlsImpl } from 'three-stdlib';
import { usePartFitStore, type FitSeat, type FitToMount } from '@/stores/partFitStore';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { drawnPartPose, mountFileInSeated, usePartSeatPose } from '../mountToWall';
import { GizmoControl, watchForLostRelease } from './SelectionGizmo.control';
import { beginGizmoClickGuard, endGizmoClickGuard } from './SelectionGizmo.clickGuard';
import { restedOnFloor } from './SelectionGizmo.fitFloor';

const FIT_AXES = { x: true, y: true, z: true };

/** The step of a figure, mm: the card shows the figures to this and a save would write them so. */
const FIGURE_STEP_MM = 0.01;

const roundedMm = (v: number): number => Math.round(v / FIGURE_STEP_MM) * FIGURE_STEP_MM;

interface PartFitGizmoProps {
  target: FitToMount;
  /** The target's half's own transform in the scene's lifted frame. */
  halfTransform: HalfTransform;
  /** The handles drawn (any tool but Select); without them the direct drag alone moves the board. */
  showHandles: boolean;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

export const PartFitGizmo: React.FC<PartFitGizmoProps> = ({ target, halfTransform, showHandles, orbitControlsRef }) => {
  const { partId, side } = target;
  const anchorRef = useRef<THREE.Group>(null!);
  const controlsRef = useRef<TransformControlsImpl>(null);
  const isDraggingRef = useRef(false);
  // The mount's frame in the scene and the figures the drag began on: the drag writes against them whatever re-renders.
  const startRef = useRef<{ sceneFrame: THREE.Matrix4; seat: FitSeat } | null>(null);
  const endLostWatchRef = useRef<(() => void) | null>(null);
  const get = useThree((s) => s.get);
  const seated = usePartSeatPose(partId, side);
  const seat = usePartFitStore((s) => s.fitSeats[partId]);
  const setFitSeat = usePartFitStore((s) => s.setFitSeat);

  // The mount's file frame in the scene: the half's transform over the pose the part node draws the mount at (moved in
  // along its seated z to its sleeve's stop where its engine built one), turned as its model is.
  const sceneFrame = useMemo(() => {
    if (!seated?.option.mount) return null;
    const half = new THREE.Matrix4().compose(
      new THREE.Vector3(...halfTransform.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...halfTransform.rotation, 'XYZ')),
      new THREE.Vector3(...halfTransform.scale),
    );
    return half.multiply(drawnPartPose(seated) ?? seated.pose).multiply(mountFileInSeated(seated.option));
  }, [seated, halfTransform]);

  const placeAnchor = () => {
    if (!anchorRef.current || !sceneFrame || !seat || isDraggingRef.current) return;
    const at = new THREE.Vector3(seat.x, seat.y, seat.z).applyMatrix4(sceneFrame);
    const turn = new THREE.Quaternion().setFromRotationMatrix(sceneFrame);
    anchorRef.current.position.copy(at);
    anchorRef.current.quaternion.copy(turn);
    anchorRef.current.updateMatrixWorld(true);
  };
  useLayoutEffect(placeAnchor);

  // A drag cut short by an unmount (the selection cleared mid-drag) leaves the figures it had written.
  useEffect(() => () => {
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endGizmoClickGuard();
    isDraggingRef.current = false;
  }, []);

  /** The drag's end: the figures kept, or put back to where the drag began (`keep` false: the direct drag's Escape). */
  const finishDrag = (keep: boolean) => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endGizmoClickGuard();
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const start = startRef.current;
    startRef.current = null;
    if (!keep && start) setFitSeat(partId, start.seat);
    placeAnchor();
  };
  const handleDragEnd = () => finishDrag(true);

  const handleDragStart = () => {
    if (!sceneFrame || !seat) return;
    beginGizmoClickGuard();
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
    startRef.current = { sceneFrame: sceneFrame.clone(), seat: { ...seat } };
    isDraggingRef.current = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = watchForLostRelease(() => isDraggingRef.current, () => controlsRef.current, handleDragEnd);
  };

  const handleObjectChange = () => {
    const start = startRef.current;
    if (!isDraggingRef.current || !anchorRef.current || !start) return;
    // The anchor in the mount's frame is the board's origin there: the figures.
    const at = anchorRef.current.position.clone().applyMatrix4(start.sceneFrame.clone().invert());
    const asked = { x: roundedMm(at.x), y: roundedMm(at.y), z: roundedMm(at.z) };
    // The floor stop: the board never passes through the face it sits on; the handle may go on, the board rests.
    const rested = seated ? restedOnFloor(seated.option, seated.part.components ?? 'up', asked) : asked;
    setFitSeat(partId, { ...rested, y: roundedMm(rested.y) });
  };

  /** The scene's normal of the direct drag's plane: the mount's axis the camera looks along most. */
  const planeNormal = (): THREE.Vector3 | null => {
    const anchor = anchorRef.current;
    if (!anchor) return null;
    anchor.updateWorldMatrix(true, false);
    const view = get().camera.getWorldDirection(new THREE.Vector3());
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
      .map((a) => a.transformDirection(anchor.matrixWorld));
    return axes.reduce((best, a) => (Math.abs(a.dot(view)) > Math.abs(best.dot(view)) ? a : best));
  };

  if (!sceneFrame || !seat) return null;
  return (
    <GizmoControl
      anchorRef={anchorRef}
      controlsRef={controlsRef}
      mode="translate"
      enabled={showHandles}
      axes={FIT_AXES}
      onMouseDown={handleDragStart}
      onObjectChange={handleObjectChange}
      onMouseUp={handleDragEnd}
      directDrag={{ kind: 'selection', onCancel: () => finishDrag(false), planeNormal }}
    />
  );
};
