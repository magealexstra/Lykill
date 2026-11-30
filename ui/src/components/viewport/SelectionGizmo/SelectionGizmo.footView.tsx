/**
 * SelectionGizmo.footView -- THE BASEPLATE'S PLANE target (`FootGizmo`): a selected foot moved along its half's x and y
 * on the baseplate's underside, through the one control (`GizmoControl`). It reports the foot's place every frame and
 * its release once; the feet's gizmo writes the store at the release. A target that takes a turn (the wrist rest,
 * `SelectionGizmo.rest.ts`) draws the same control in its `rotate` mode: the one handle about the vertical, the turn
 * reported as the place's `yawDeg`, counted past a half turn.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { footAnchorOf, footPlaceOf, footYawOf, type FootPlane, type FootPlaneTarget } from './SelectionGizmo.foot';
import React, { useEffect, useRef, useLayoutEffect } from 'react';
import type { OrbitControls as OrbitControlsImpl, TransformControls as TransformControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { beginGizmoClickGuard, endGizmoClickGuard } from './SelectionGizmo.clickGuard';
import { watchForLostRelease, GizmoControl } from './SelectionGizmo.control';

interface FootGizmoProps {
  target: FootPlaneTarget;
  /** `translate` (the default): the two move handles; `rotate`: the one turn about the vertical (`target.at.yawDeg` is the turn it stands at). */
  mode?: 'translate' | 'rotate';
  /** The move handles drawn (the Translate tool); without them the direct drag alone moves the foot. */
  showHandles: boolean;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
  /** The foot's place as the drag moves it, every frame. */
  onDrag: (at: FootPlane) => void;
  /** The drag's end: where the foot was let go, or null for a drag cut short (nothing to write). */
  onRelease: (at: FootPlane | null) => void;
}

/** THE BASEPLATE'S PLANE target (see the header): the selected foot, moved along its half's x and y. Mounted in the
 * scene's lifted frame, so the anchor's position is read in that frame against the half's. */
export const FootGizmo: React.FC<FootGizmoProps> = ({ target, mode = 'translate', showHandles, orbitControlsRef, onDrag, onRelease }) => {
  const anchorRef = useRef<THREE.Group>(null!);
  const controlsRef = useRef<TransformControlsImpl>(null);
  const isDraggingRef = useRef(false);
  // The plane the drag began on, and the last place it reported: the release writes that whatever re-renders meanwhile.
  // `yaw`: the turn counted so far and the anchor's last orientation read, which count a drag past a half turn.
  const startRef = useRef<{ frame: THREE.Matrix4; last: FootPlane | null; yaw: { total: number; raw: number } } | null>(null);
  const endLostWatchRef = useRef<(() => void) | null>(null);

  const placeAnchor = () => {
    if (!anchorRef.current || isDraggingRef.current) return;
    const { position, quaternion } = footAnchorOf(target);
    anchorRef.current.position.copy(position);
    anchorRef.current.quaternion.copy(quaternion);
    anchorRef.current.updateMatrixWorld(true);
  };
  useLayoutEffect(placeAnchor);

  // A drag cut short by an unmount (the foot let go mid-drag) writes nothing.
  useEffect(() => () => {
    endLostWatchRef.current?.();
    endGizmoClickGuard();
    if (isDraggingRef.current) onRelease(null);
    isDraggingRef.current = false;
    // The unmount's own release: the handlers it closes over are the mount's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The drag's end: the foot written where it was let go, or let go unwritten (`keep` false: the direct drag's Escape). */
  const finishDrag = (keep: boolean) => {
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = null;
    endGizmoClickGuard();
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const last = keep ? startRef.current?.last ?? null : null;
    startRef.current = null;
    onRelease(last);
    placeAnchor();
  };
  const handleDragEnd = () => finishDrag(true);

  const handleDragStart = () => {
    beginGizmoClickGuard();
    if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
    const yaw0 = target.at.yawDeg ?? 0;
    startRef.current = { frame: target.frame.clone(), last: null, yaw: { total: yaw0, raw: yaw0 } };
    isDraggingRef.current = true;
    endLostWatchRef.current?.();
    endLostWatchRef.current = watchForLostRelease(() => isDraggingRef.current, () => controlsRef.current, handleDragEnd);
  };

  const handleObjectChange = () => {
    const start = startRef.current;
    if (!isDraggingRef.current || !anchorRef.current || !start) return;
    start.last = footPlaceOf(start.frame, anchorRef.current.position);
    if (mode === 'rotate') {
      const raw = footYawOf(start.frame, anchorRef.current.quaternion);
      let step = raw - start.yaw.raw;
      if (step > 180) step -= 360;
      else if (step <= -180) step += 360;
      start.yaw = { total: start.yaw.total + step, raw };
      start.last = { ...start.last, yawDeg: Math.round(start.yaw.total * 100) / 100 };
    }
    onDrag(start.last);
  };

  return (
    <GizmoControl
      anchorRef={anchorRef}
      controlsRef={controlsRef}
      mode={mode}
      enabled={showHandles}
      axes={mode === 'rotate' ? { x: false, y: false, z: true } : { x: true, y: true, z: false }}
      onMouseDown={handleDragStart}
      onObjectChange={handleObjectChange}
      onMouseUp={handleDragEnd}
      directDrag={mode === 'rotate' ? undefined : { kind: 'foot', onCancel: () => finishDrag(false) }}
    />
  );
};
