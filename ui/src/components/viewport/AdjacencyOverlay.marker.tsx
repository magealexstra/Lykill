/**
 * AdjacencyOverlay.marker -- the seat every add and delete sprite stands on: the shared sprite scale and the group
 * that scales its sprite by the one zoom rule (`zoomScaleFactor`). The plus and trash sprites of `AdjacencyOverlay.tsx`
 * and the ghost view's add (`KeyboardCanvas.ghosts.tsx`) stand on it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { Vector3, type Group } from 'three';
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { zoomScaleFactor } from './AdjacencyOverlay.placement';

/** The plus and trash sprites' shared scale. */
export const BUTTON_SCALE = 13.0;

const markerWorld = new Vector3();

/** A marker's seat: the group at `position`, scaled by the zoom rule from the camera's distance to it (`zoomScaleFactor`). */
export const ZoomedMarker: React.FC<{ position: [number, number, number]; children: React.ReactNode }> = ({ position, children }) => {
  const ref = useRef<Group>(null);
  useFrame(({ camera }) => {
    const group = ref.current;
    if (!group) return;
    group.getWorldPosition(markerWorld);
    group.scale.setScalar(zoomScaleFactor(camera.position.distanceTo(markerWorld)));
  });
  return <group ref={ref} position={position}>{children}</group>;
};
