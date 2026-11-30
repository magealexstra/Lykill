/**
 * SelectionGizmo.restView.tsx -- the selected WRIST REST raises the one selection gizmo (`FootGizmo`, the plane target,
 * `SelectionGizmo.rest.ts`): the edit bar's Translate tool draws its two move handles (X along the case's front, Y
 * toward the user), Rotate its one turn about the vertical through the rest's pivot, Select the direct drag alone. A
 * drag writes the board's pose every frame inside one history transaction, so the rest is rebuilt on its worker as the
 * pointer moves and one drag is one undo step; Escape cancels it and puts the pose back. Nothing stops the drag: a rest
 * pushed into the case fails its build and the bar names it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useWristRestPlace } from '../CaseMeshRenderer/WristRestPivot';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { FootGizmo } from './SelectionGizmo.footView';
import type { FootPlane } from './SelectionGizmo.foot';
import { restPlaneOf, restPoseOf } from './SelectionGizmo.rest';

interface RestGizmoProps {
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  orbitControlsRef: React.RefObject<OrbitControlsImpl | null>;
}

/** The half's desk frame in the scene's lifted frame: its position and the split angle alone, as the rest is drawn. */
function deskFrameOf(transform: HalfTransform): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...transform.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...transform.deskRotation, 'XYZ')),
    new THREE.Vector3(1, 1, 1),
  );
}

export const RestGizmo: React.FC<RestGizmoProps> = ({ leftTransform, rightTransform, orbitControlsRef }) => {
  const side = useKeyboardStore((s) => s.selectedWristRest);
  const tool = useKeyboardStore((s) => s.transformTool);
  const stored = useKeyboardStore((s) => s.wristRestPose);
  const left = useWristRestPlace('left');
  const right = useWristRestPlace('right');
  const place = side === 'right' ? right : side === 'left' ? left : null;
  // Both rests of a one-body board's pair stand in the one body's frame, whichever slot each is in.
  const bodies = useBoardStore((s) => s.activeBoard?.topology.bodies);
  const frameSide = bodies?.length === 1 ? (bodies.includes('right') ? 'right' : 'left') : side;
  const transform = frameSide === 'right' ? rightTransform : leftTransform;
  const frame = useMemo(() => deskFrameOf(transform), [transform]);
  // Whether a drag has opened the history transaction its writes are one step of.
  const openRef = useRef(false);

  if (!side || !place) return null;

  const drag = (at: FootPlane): void => {
    const store = useKeyboardStore.getState();
    if (!openRef.current) {
      store.startTransaction();
      openRef.current = true;
    }
    store.setWristRestPose(restPoseOf(side, place, at, store.wristRestPose));
  };
  const release = (at: FootPlane | null): void => {
    if (!openRef.current) return;
    openRef.current = false;
    const store = useKeyboardStore.getState();
    if (at === null) store.cancelTransaction();
    else store.commitTransaction();
  };

  const rotate = tool === 'rotate';
  return (
    <FootGizmo
      target={{ frame, at: restPlaneOf(side, place, stored), z: place.floorZ }}
      mode={rotate ? 'rotate' : 'translate'}
      showHandles={tool !== 'select'}
      orbitControlsRef={orbitControlsRef}
      onDrag={drag}
      onRelease={release}
    />
  );
};
