/**
 * The canvas shell's scene, shared by the keyboard scene and the craft scene: the R3F `<Canvas>`, its background and
 * studio lighting, the orbit controls (their buttons from the mouse map, `hotkeyBindings.ts`), the camera presets
 * (`CameraController`) and the dev channel's probes. Each scene draws its own content inside it; what is the
 * keyboard's (its selection, its hotkeys, its compass) stays in the keyboard scene.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useState } from 'react';
import { MOUSE } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useTouchTapMiss } from '../touchTap';
import { useViewportTokens } from '../useViewportTokens';
import { useViewportZoom } from '@/components/shell/shell.viewportZoom';
import { Canvas, invalidate } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CameraController } from '../CameraController';
import type { CameraFit } from '../CameraController.fit';
import { ShotProbe } from '@/dev/lykillApi/lykillApi.shot';
import { CameraProbe } from '@/dev/lykillApi/lykillApi.camera';
import { MOUSE_ACTS, type MouseAct } from '../hotkeyBindings';

/** The camera presets of the view selector. */
export type ShellView = 'top' | 'front' | 'side' | 'perspective';

/** What the canvas shell's frame hands its scene: the camera's controls and preset, and the lost-context flag. */
export interface CanvasShellHandles {
  setWebglContextLost: (lost: boolean) => void;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  /** The preset to move the camera to; null once it is there. */
  targetView: ShellView | null;
  setTargetView: (view: ShellView | null) => void;
}

interface CanvasShellSceneProps extends CanvasShellHandles {
  /** A click that hits no object (R3F's `onPointerMissed`). */
  onPointerMissed?: (event: MouseEvent) => void;
  /** A finger tap that hits no object (`useTouchTapMiss`). */
  onTapMiss?: () => void;
  /** The scene's own content, drawn under the lights. */
  children?: React.ReactNode;
  /** What the scene mounts after the camera's controls. */
  tail?: React.ReactNode;
  /** The shown content the camera fits on a board open and on the RESET preset; a scene that gives none keeps the preset's fixed place. */
  fit?: CameraFit;
}

/** The orbit's action for each act of the mouse map; select is the scene's own and takes no orbit action. */
const ORBIT_ACTION: Readonly<Partial<Record<MouseAct, MOUSE>>> = { pan: MOUSE.PAN, orbit: MOUSE.ROTATE, zoom: MOUSE.DOLLY };

/** The orbit's buttons as the mouse map (`MOUSE_ACTS`) binds them; a button bound to select starts no orbit. */
const ORBIT_BUTTONS = {
  LEFT: ORBIT_ACTION[MOUSE_ACTS.left],
  MIDDLE: ORBIT_ACTION[MOUSE_ACTS.middle],
  RIGHT: ORBIT_ACTION[MOUSE_ACTS.right],
};

/** A scene with nothing to select clears nothing on a missed tap. */
const clearNothing = (): void => undefined;

/**
 * The canvas shell's scene: the R3F `<Canvas>` (drawn on demand, sized by its wrapper's layout), the background, the
 * studio lighting, the orbit controls, the camera presets and the dev channel's probes. A scene's own content goes
 * under the lights; what it mounts after the controls goes in `tail`.
 */
export const CanvasShellScene: React.FC<CanvasShellSceneProps> = ({
  setWebglContextLost,
  controlsRef,
  targetView,
  setTargetView,
  onPointerMissed,
  onTapMiss,
  children,
  tail,
  fit,
}) => {
  // The canvas element arrives from R3F's onCreated. The context listeners live in an effect
  // keyed on it, so unmount takes them off (a three.js renderer dispose force-loses the
  // context, which would otherwise fire `webglcontextlost` into a stale handler).
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  // A finger tap on empty canvas is a miss, as a mouse click is through `onPointerMissed`.
  useTouchTapMiss(canvasEl, onTapMiss ?? clearNothing);
  const viewportTokens = useViewportTokens();

  useEffect(() => {
    if (!canvasEl) return undefined;
    const onLost = (event: Event) => {
      event.preventDefault();
      setWebglContextLost(true);
    };
    const onRestored = () => setWebglContextLost(false);
    canvasEl.addEventListener('webglcontextlost', onLost);
    canvasEl.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvasEl.removeEventListener('webglcontextlost', onLost);
      canvasEl.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [canvasEl, setWebglContextLost]);

  // Scene unmount (switch to 2D): the flag belongs to this canvas, so it goes with it.
  useEffect(() => () => setWebglContextLost(false), [setWebglContextLost]);

  const paneZoom = useViewportZoom((z) => z.factor);

  return (
    /* 3D WebGL Canvas */
    <Canvas
      frameloop="demand"
      // The buffer follows the screen's pixels: under the phone's pane zoom the canvas is laid out at the screen over
      // the zoom, so the ratio is scaled by the zoom to keep the buffer the size of what is shown.
      dpr={[1 * paneZoom, 2 * paneZoom]}
      // The canvas is sized by its wrapper's layout size, not its on-screen rectangle: under the pane's zoom the
      // rectangle is already scaled, and a canvas sized by it is scaled a second time.
      resize={{ offsetSize: true, scroll: true, debounce: { scroll: 50, resize: 0 } }}
      camera={{ position: [0, -300, 260], fov: 36, up: [0, 0, 1] }}
      onPointerMissed={onPointerMissed}
      gl={{ antialias: true, alpha: false }}
      onCreated={({ gl }) => setCanvasEl(gl.domElement)}
    >
    <color attach="background" args={[viewportTokens.background]} />

    {/* Ambient & Studio Hemisphere Lighting */}
    <ambientLight intensity={2.10} color={viewportTokens.light} />
    <hemisphereLight args={[viewportTokens.light, viewportTokens.ground, 1.80]} />

    {/* 360 Multi-Directional Studio Lighting */}
    {/* Top Key Light */}
    <directionalLight position={[120, -160, 240]} intensity={2.10} />
    {/* Rim / Key Fill Light */}
    <directionalLight position={[-120, 160, 200]} intensity={1.45} />
    {/* Side Fill Light */}
    <directionalLight position={[0, -260, 40]} intensity={1.30} />
    {/* Rear Fill Light */}
    <directionalLight position={[0, 260, 40]} intensity={1.30} />
    {/* Underside Baseplate Light (illuminating PCB traces and socket solder points) */}
    <directionalLight position={[0, 0, -250]} intensity={1.65} />

    {children}

    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={60}
      maxDistance={700}
      onChange={() => invalidate()}
      enableZoom={MOUSE_ACTS.wheel === 'zoom'}
      mouseButtons={ORBIT_BUTTONS}
    />

    <CameraController
      targetView={targetView}
      onResetView={() => setTargetView(null)}
      controlsRef={controlsRef}
      fit={fit}
    />
    {import.meta.env.DEV && <ShotProbe />}
    {import.meta.env.DEV && <CameraProbe controlsRef={controlsRef} setView={setTargetView} />}

    {tail}
  </Canvas>
  );
};
