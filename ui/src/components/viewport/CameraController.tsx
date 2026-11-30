/**
 * 3D Viewport Orientation Preset Camera Controller.
 *
 * Handles the aligned views: Top (Z-plane), Front (Y-plane) and Side (X-plane) stand at fixed places; the
 * Perspective preset (RESET) and every board open are the one fit (`CameraController.fit.ts`): the camera on the fit
 * direction at the distance that fits what the scene shows.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useRef } from 'react';
import { invalidate, useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  fitCameraToBox, measureShown, placeUnfittedPerspective, type CameraFit,
} from './CameraController.fit';

export interface CameraControllerProps {
  targetView: 'top' | 'front' | 'side' | 'perspective' | null;
  onResetView: () => void;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  /** The content the fit measures and the open that triggers it; a scene that hands none keeps the preset's fixed place. */
  fit?: CameraFit;
}

export const CameraController: React.FC<CameraControllerProps> = ({
  targetView,
  onResetView,
  controlsRef,
  fit,
}) => {
  const { camera } = useThree();
  const contentRef = fit?.contentRef ?? null;
  const openKey = fit?.openKey ?? null;
  // The open the camera was last fitted to.
  const fittedOpenRef = useRef<string | null>(null);

  // A board open: the first frame its content is in the scene fits the camera, once; the walls that land later do not
  // refit it (the user may have moved the camera by then).
  useFrame(() => {
    const root = contentRef?.current;
    const controls = controlsRef.current;
    if (openKey === null || fittedOpenRef.current === openKey || !root || !controls) return;
    if (fitCameraToBox(camera, controls, measureShown(root))) fittedOpenRef.current = openKey;
  });
  // The open's own commit asks for a frame, so the fit is not left waiting for one.
  useEffect(() => { if (openKey !== null) invalidate(); }, [openKey]);

  useEffect(() => {
    if (!targetView || !controlsRef.current) return;

    if (targetView === 'top') {
      camera.position.set(0, 0, 420);
      camera.up.set(0, 1, 0);
      controlsRef.current.target.set(0, 0, 0);
    } else if (targetView === 'front') {
      camera.position.set(0, -420, 50);
      camera.up.set(0, 0, 1);
      controlsRef.current.target.set(0, 0, 10);
    } else if (targetView === 'side') {
      camera.position.set(420, 0, 50);
      camera.up.set(0, 0, 1);
      controlsRef.current.target.set(0, 0, 10);
    } else if (contentRef === null) {
      placeUnfittedPerspective(camera, controlsRef.current);
    } else if (contentRef.current) {
      // The fit leaves the camera where it is when nothing is drawn.
      fitCameraToBox(camera, controlsRef.current, measureShown(contentRef.current));
    }

    controlsRef.current.update();
    onResetView();
  }, [targetView, camera, controlsRef, contentRef, onResetView]);

  return null;
};
