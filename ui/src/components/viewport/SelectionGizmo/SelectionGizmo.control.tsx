/**
 * SelectionGizmo.control -- the one control every gizmo target draws (`GizmoControl`): the anchor group, drei's
 * translate / rotate control at the scene root with its handles in the axis tokens, and the direct drag's registration;
 * and `watchForLostRelease`, the end of a drag whose release is lost, which every target starts with its drag.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { TransformControls as TransformControlsImpl } from 'three-stdlib';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useDirectDragTarget, type DirectDragHandlers, type DirectDragKind } from './SelectionGizmo.directDrag';
import { createPortal, useThree } from '@react-three/fiber';
import { useThemeStore } from '@/stores/themeStore';
import { TransformControls } from '@react-three/drei';

/**
 * The three axis colours: one token per direction, the same in every frame, the same three the axis compass
 * draws (`--axis-x`, `--axis-y`, `--axis-z` in tokens.css). The frame changes the handles' orientation only.
 */
const AXIS_TOKEN: Record<string, string> = { X: '--axis-x', Y: '--axis-y', Z: '--axis-z' };

/** An axis token's colour; a token the stylesheet does not define is refused. */
const tokenColor = (token: string): THREE.Color => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  if (!value) throw new Error(`the colour token ${token} is not defined (tokens.css)`);
  return new THREE.Color(value);
};

/** drei's control keeps its handle groups on a private field; the visible ones are `gizmo.translate` and `.rotate`. */
interface ControlsHandles { gizmo?: { gizmo?: Record<string, THREE.Object3D | undefined> } }

/** Sets the X, Y and Z handles' materials to the axis tokens (the control restores `tempColor` each frame). */
function paintGizmo(controls: THREE.Object3D | null): void {
  const groups = (controls as unknown as ControlsHandles | null)?.gizmo?.gizmo;
  if (!groups) return;
  const colors = { X: tokenColor('--axis-x'), Y: tokenColor('--axis-y'), Z: tokenColor('--axis-z') };
  for (const mode of ['translate', 'rotate']) {
    groups[mode]?.traverse((obj) => {
      const token = AXIS_TOKEN[obj.name];
      const material = (obj as THREE.Mesh).material as (THREE.Material & { color?: THREE.Color; tempColor?: THREE.Color }) | undefined;
      if (!token || !material?.color) return;
      const color = colors[obj.name as 'X' | 'Y' | 'Z'];
      material.color.copy(color);
      material.tempColor = color.clone();
    });
  }
}

/** A drag with no pointer activity for this long is taken as one whose release was lost, ms. */
const DRAG_IDLE_END_MS = 10000;

/** The control's own drag state, which its typings keep private: ended by hand when its release is lost. */
interface ControlDragState {
  domElement?: HTMLElement | null;
  onPointerMove: (event: PointerEvent) => void;
  pointerUp: (pointer: { x: number; y: number; button: number }) => void;
}

/** Ends the control's drag as its own release does: its move listener off, the page's touch handling back, and its
 * release event sent (the gizmo's `onMouseUp`). */
export function endControlDrag(controls: TransformControlsImpl | null): void {
  const c = controls as unknown as ControlDragState | null;
  if (!c) return;
  c.domElement?.ownerDocument.removeEventListener('pointermove', c.onPointerMove);
  if (c.domElement) c.domElement.style.touchAction = '';
  c.pointerUp({ x: 0, y: 0, button: 0 });
}

/** The end of a drag whose release is lost (see the header): its listeners and its timer, started with the drag;
 * returns their removal. `end` is the target's own release, run while `isDragging` holds. */
export function watchForLostRelease(
  isDragging: () => boolean, controls: () => TransformControlsImpl | null, end: () => void,
): () => void {
  let idle: ReturnType<typeof setTimeout> | null = null;
  const endLost = (): void => {
    if (!isDragging()) return;
    endControlDrag(controls());
    end();
  };
  const rearm = (): void => {
    if (idle !== null) clearTimeout(idle);
    idle = setTimeout(endLost, DRAG_IDLE_END_MS);
  };
  // The last button up: the control's own release runs after this, and ends the drag if it saw it.
  const onUp = (event: PointerEvent): void => {
    if (event.buttons === 0) setTimeout(endLost, 0);
  };
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', endLost, true);
  document.addEventListener('pointermove', rearm, true);
  window.addEventListener('blur', endLost);
  rearm();
  return () => {
    if (idle !== null) clearTimeout(idle);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', endLost, true);
    document.removeEventListener('pointermove', rearm, true);
    window.removeEventListener('blur', endLost);
  };
}

/** The Escape key during a drag the control owns: `cancel` runs and the key goes no further (the viewport's Escape does
 * not clear the selection), as the direct drag's Escape does (`SelectionGizmo.directDrag.ts`); returns the removal of
 * the listener, which the drag's end runs. */
export function watchForEscape(cancel: () => void): () => void {
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    cancel();
  };
  document.addEventListener('keydown', onKey, true);
  return () => document.removeEventListener('keydown', onKey, true);
}

/** Whether Alt was held at the last press anywhere on the page: read on the document's capture phase, ahead of the
 * control's own press, which carries no modifier of its own. */
function useAltAtPress(): React.MutableRefObject<boolean> {
  const alt = useRef(false);
  useEffect(() => {
    const onDown = (event: PointerEvent): void => {
      alt.current = event.altKey;
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);
  return alt;
}

interface GizmoControlProps {
  anchorRef: React.MutableRefObject<THREE.Group>;
  controlsRef: React.RefObject<TransformControlsImpl>;
  mode: 'translate' | 'rotate';
  enabled: boolean;
  axes: { x: boolean; y: boolean; z: boolean };
  /** The handle press; `altHeld` is Alt at that press (the ghost move, `SelectionGizmo.directDrag.ts`). */
  onMouseDown: (altHeld: boolean) => void;
  onObjectChange: () => void;
  onMouseUp: () => void;
  /** The direct drag this control takes (`SelectionGizmo.directDrag.ts`): its kind, null when it takes none now, the
   * cancel that restores what the drag wrote, and the ghost move's handlers. Absent: the control takes no direct drag. */
  directDrag?: Pick<DirectDragHandlers, 'ghost' | 'planeNormal' | 'onRefuse'> & { kind: DirectDragKind | null; onCancel: () => void };
}

const noCancel = (): void => undefined;

/** The one control every target draws: the anchor group, placed by the target alone, never by props (a re-render
 * mid-drag would snap it back and it would flicker), and drei's control at the scene root (it draws its handles at the
 * anchor's world position), its handles in the axis colours; and the direct drag's target, which moves the same
 * anchor through the same handlers. */
export const GizmoControl: React.FC<GizmoControlProps> = ({
  anchorRef, controlsRef, mode, enabled, axes, onMouseDown, onObjectChange, onMouseUp, directDrag,
}) => {
  const scene = useThree((s) => s.scene);
  const theme = useThemeStore((s) => s.theme);
  const altAtPress = useAltAtPress();
  useDirectDragTarget(directDrag?.kind ?? null, anchorRef, {
    onMouseDown: () => onMouseDown(false), onObjectChange, onMouseUp, onCancel: directDrag?.onCancel ?? noCancel, ghost: directDrag?.ghost,
    planeNormal: directDrag?.planeNormal, onRefuse: directDrag?.onRefuse,
  });
  // The handle materials are set to the axis tokens on mount, and again on a theme change or a rebuilt control.
  useLayoutEffect(() => paintGizmo(controlsRef.current), [theme, mode, controlsRef]);
  return (
    <>
      <group ref={anchorRef} />
      {createPortal(<TransformControls
        ref={controlsRef}
        object={anchorRef}
        mode={mode}
        space="local"
        size={0.8}
        enabled={enabled}
        showX={enabled && axes.x}
        showY={enabled && axes.y}
        showZ={enabled && axes.z}
        onMouseDown={() => onMouseDown(altAtPress.current)}
        onObjectChange={onObjectChange}
        onMouseUp={onMouseUp}
      />, scene)}
    </>
  );
};
