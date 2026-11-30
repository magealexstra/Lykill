/**
 * SelectionGizmo.tipDot -- THE FINGERTIP'S target (`TipDotGizmo`): the selected fingertip dot (`activeTipDotOf`), moved
 * on all three axes and never turned, a target of the one control (`GizmoControl`), as the part's Fit to Mount is.
 *
 * THE FRAME is the hand's own before its tent: the anchor stands on the dot with the half's axes turned by the tent the
 * dot's key carries (`KeyNode.handTent`), so the X handle runs sideways along the hand, Y along its columns (away from
 * the typist) and Z up, the axes a tip offset is kept in (`TipOffsetMm`). The dot's place in its half frame sits
 * `liftMm` up the key's own Z from the key's seat, where the fingertip rests.
 *
 * THE WRITE is the tip offset (`withTipOffset`, `boardWellPose.tipOffset.ts`; a linked extended column writes its
 * finger's): the anchor's move from the press, read in that frame, added to the offset the dot stood at, X mirrored on a
 * right half (spread is positive toward the board's centre on both). Written every frame through `updateParams`, the
 * whole drag one history transaction, so one drag is one undo step; Escape during a direct drag cancels it. A setback
 * turns the column about its knuckle, so the dot ends a little further than the pointer and higher or lower: the
 * release places the anchor on it again. The drag is marked a key drag (`beginViewportDrag`), the board's framing held.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl, TransformControls as TransformControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyNode } from '@/types/keyboardTypes';
import type { TipOffsetMm, TipTarget } from '@/types/lykillSkra';
import { tipOffsetOf, withTipOffset } from '../boardWellPose';
import { handTentMatrix } from '../boardWellPose/boardWellPose.tent';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { halfMatrixOf } from '../flat/flatEdits/flatEdits.gizmoFrame';
import { GizmoControl, watchForLostRelease } from './SelectionGizmo.control';
import { beginGizmoClickGuard, endGizmoClickGuard } from './SelectionGizmo.clickGuard';
import { beginViewportDrag } from './SelectionGizmo.dragSignal';

const TIP_AXES = { x: true, y: true, z: true };

/** The step a tip offset is kept to, mm. */
const OFFSET_STEP_MM = 0.01;

const roundedMm = (v: number): number => Math.round(v / OFFSET_STEP_MM) * OFFSET_STEP_MM;

/** The dot's place in its half frame: `liftMm` up the key's own Z from the key's seat. */
export function tipDotPointOf(node: Pick<KeyNode, 'position' | 'rotation'>, liftMm: number): THREE.Vector3 {
  const up = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...node.rotation, 'XYZ'));
  return new THREE.Vector3(...node.position).addScaledVector(up, liftMm);
}

/** The dot's frame in its half frame: its place, the half's axes turned by the hand's tent the key carries. */
function tipDotLocalFrame(node: Pick<KeyNode, 'position' | 'rotation' | 'handTent'>, liftMm: number): THREE.Matrix4 {
  const turn = node.handTent
    ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(handTentMatrix(node.handTent)))
    : new THREE.Quaternion();
  return new THREE.Matrix4().compose(tipDotPointOf(node, liftMm), turn, new THREE.Vector3(1, 1, 1));
}

/** `offset` moved by `delta` in the hand's axes before its tent (x sideways, y along the columns, z up), the sideways
 * axis mirrored on a right half, to the offsets' step. */
export function tipOffsetMovedBy(offset: Readonly<TipOffsetMm>, delta: readonly [number, number, number], side: 'left' | 'right'): TipOffsetMm {
  const sx = side === 'right' ? -1 : 1;
  return {
    spreadMm: roundedMm(offset.spreadMm + sx * delta[0]),
    setbackMm: roundedMm(offset.setbackMm + delta[1]),
    heightMm: roundedMm(offset.heightMm + delta[2]),
  };
}

/** Writes `target`'s dot at `offset`. */
export function writeTipOffset(target: TipTarget, offset: TipOffsetMm): void {
  const store = useKeyboardStore.getState();
  store.updateParams({ tipOffsets: withTipOffset(store.tipOffsets, target, offset) });
}

interface TipDotGizmoProps {
  node: KeyNode;
  target: TipTarget;
  side: 'left' | 'right';
  /** The dot's half's own transform in the scene's lifted frame. */
  halfTransform: HalfTransform;
  /** The dot's height over its key's seat, mm. */
  liftMm: number;
  /** The handles drawn (the Translate tool); without them the direct drag alone moves the dot. */
  showHandles: boolean;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

export const TipDotGizmo: React.FC<TipDotGizmoProps> = ({ node, target, side, halfTransform, liftMm, showHandles, orbitControlsRef }) => {
  const anchorRef = useRef<THREE.Group>(null!);
  const controlsRef = useRef<TransformControlsImpl>(null);
  const isDraggingRef = useRef(false);
  // The dot's frame in the scene and the offset the drag began on: the drag writes against them whatever re-renders.
  const startRef = useRef<{ inverse: THREE.Matrix4; offset: TipOffsetMm } | null>(null);
  const endLostWatchRef = useRef<(() => void) | null>(null);
  const endDragSignalRef = useRef<(() => void) | null>(null);
  const get = useThree((s) => s.get);

  const sceneFrame = (): THREE.Matrix4 => halfMatrixOf(halfTransform).multiply(tipDotLocalFrame(node, liftMm));

  const placeAnchor = () => {
    if (!anchorRef.current || isDraggingRef.current) return;
    sceneFrame().decompose(anchorRef.current.position, anchorRef.current.quaternion, new THREE.Vector3());
    anchorRef.current.updateMatrixWorld(true);
  };
  useLayoutEffect(placeAnchor);

  // A drag cut short by an unmount (the dot let go mid-drag) still closes its undo step and its mark.
  useEffect(() => () => {
    endLostWatchRef.current?.();
    endDragSignalRef.current?.();
    endGizmoClickGuard();
    if (isDraggingRef.current) useKeyboardStore.getState().commitTransaction();
    isDraggingRef.current = false;
  }, []);

  /** The drag's end: its undo step committed, or cancelled (`keep` false: the direct drag's Escape). */
  const finishDrag = (keep: boolean) => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endDragSignalRef.current?.();
    endDragSignalRef.current = null;
    endGizmoClickGuard();
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    startRef.current = null;
    const store = useKeyboardStore.getState();
    if (keep) store.commitTransaction();
    else store.cancelTransaction();
    placeAnchor();
  };
  const handleDragEnd = () => finishDrag(true);

  const handleDragStart = () => {
    beginGizmoClickGuard();
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
    const store = useKeyboardStore.getState();
    store.startTransaction();
    startRef.current = { inverse: sceneFrame().invert(), offset: tipOffsetOf(store.tipOffsets, target) };
    isDraggingRef.current = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = watchForLostRelease(() => isDraggingRef.current, () => controlsRef.current, handleDragEnd);
    endDragSignalRef.current?.();
    endDragSignalRef.current = beginViewportDrag('keys');
  };

  const handleObjectChange = () => {
    const start = startRef.current;
    if (!isDraggingRef.current || !anchorRef.current || !start) return;
    // The anchor in the dot's frame at the press is its move in the hand's axes.
    const moved = anchorRef.current.position.clone().applyMatrix4(start.inverse);
    writeTipOffset(target, tipOffsetMovedBy(start.offset, [moved.x, moved.y, moved.z], side));
  };

  /** The scene's normal of the direct drag's plane: the dot's axis the camera looks along most. */
  const planeNormal = (): THREE.Vector3 | null => {
    const anchor = anchorRef.current;
    if (!anchor) return null;
    anchor.updateWorldMatrix(true, false);
    const view = get().camera.getWorldDirection(new THREE.Vector3());
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
      .map((a) => a.transformDirection(anchor.matrixWorld));
    return axes.reduce((best, a) => (Math.abs(a.dot(view)) > Math.abs(best.dot(view)) ? a : best));
  };

  return (
    <GizmoControl
      anchorRef={anchorRef}
      controlsRef={controlsRef}
      mode="translate"
      enabled={showHandles}
      axes={TIP_AXES}
      onMouseDown={handleDragStart}
      onObjectChange={handleObjectChange}
      onMouseUp={handleDragEnd}
      directDrag={{ kind: 'tipDot', onCancel: () => finishDrag(false), planeNormal }}
    />
  );
};
