/**
 * SelectionGizmo.directDrag.ts -- the direct drag: a left press on a member (a key, a part, a foot) and a drag past a
 * few pixels moves the selection on its drop plane, without the gizmo's handles.
 *
 * THE PRESS arms it (`armDirectDrag`, from the member's own pointer-down): the mouse's left button. A press that never
 * travels `DIRECT_DRAG_THRESHOLD_PX` is a click, and the
 * member's click handler selects as it does for any click. Past the threshold the drag takes the click guard
 * (`SelectionGizmo.clickGuard.ts`), so the trailing click selects and clears nothing. A member not in the selection is
 * selected there (Ctrl or Cmd held adds it) and the drag begins on the next pointer move, once the selection's gizmo
 * stands on it. A press a handle drag already holds (the guard held at the threshold) is left to the handle.
 *
 * THE TARGET is the gizmo control the selection draws (`GizmoControl`, `SelectionGizmo.view.tsx`), registered by its
 * kind (`useDirectDragTarget`): the selection's (keys and parts) or the baseplate's plane (a foot). The drag moves the
 * control's anchor in a plane through the point it stands on, fixed at the press: the anchor's own XY plane, or the
 * plane the control names (`DirectDragHandlers.planeNormal`: a part in the faceplate, the surface under it), by the
 * pointer's travel on that plane from the press, and runs the control's own handlers: its start, its change each move,
 * its release. The slide is the handle drag's, the stop at contact and its lines with it, written by the same writer
 * each frame. Nothing the drag writes moves the plane: the anchor's world place is the press's plus the pointer's
 * travel, whatever the last sample wrote.
 *
 * THE GRAZING REFUSAL: a pointer sample whose ray meets the drag plane at under `GRAZING_LIMIT_DEG` is refused for that
 * sample (the anchor stays where the last sample put it), so a plane seen nearly edge-on never turns a few pixels into
 * metres; a control that names its refusal (`DirectDragHandlers.onRefuse`) puts it in the bar for as long as it lasts.
 * THE TRAVEL IS THE HAND'S: a ray just over that angle, or a plane receding from the press's depth, still stretches a few
 * pixels into a long way, and a stretch of refused samples leaves the next taken one a long way from the last. So a
 * sample is also refused when its travel on the plane since the last taken sample is longer than the pointer's own
 * travel since then can make at the limit: the pointer's pixels at the press's scale (mm a pixel spans across the
 * view at the press point's depth) over the sine of the limit, the stretch the limit itself allows. The refusal reads
 * as the angle at which that travel would be honest, and is the same line.
 *
 * THE GHOST MOVE is the same drag with Alt held at the press: the anchor follows the pointer on the same plane, and the
 * control's ghost handlers run in place of its own (`DirectDragHandlers.ghost`): its start, its follow each move, its
 * drop at the release, its cancel. They write nothing until the drop, and the drop writes once. A control with no
 * ghost handlers takes an Alt drag as its own drag.
 *
 * ESCAPE during the drag cancels it: the anchor goes back where it stood and the target's cancel restores what the
 * drag wrote; the key goes no further, so the viewport's Escape does not clear the selection. The release that
 * follows ends nothing more.
 *
 * Touch is not read: a finger's press never arms.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { selectionTargetIdsOf } from '@/stores/keyboardStore/selectionActions';
import { beginGizmoClickGuard, endGizmoClickGuard, isGizmoClickGuarded } from './SelectionGizmo.clickGuard';
import { GRAZING_LIMIT_DEG } from './SelectionGizmo.stop';

/** The pointer's travel past which a press is a drag, px. */
const DIRECT_DRAG_THRESHOLD_PX = 4;
/** Which gizmo a member's drag moves: the selection's (keys and parts), the baseplate's plane (a foot) or the
 * fingertip's (a fingertip dot, `SelectionGizmo.tipDot.tsx`). */
export type DirectDragKind = 'selection' | 'foot' | 'tipDot';

/** What a press on a member arms: the gizmo it drags, whether it is in the selection now, and its own select. */
export interface DirectDragMember {
  kind: DirectDragKind;
  isSelected: () => boolean;
  /** Selects the member; `additive` adds it to the selection (Ctrl or Cmd held at the press). */
  select: (additive: boolean) => void;
}

/** A registered target: the drag's start from the press point (`ghost`: the ghost move; false when it takes no drag
 * now), its moves, its release and its cancel. Points are the pointer's client px. */
interface DirectDragTarget {
  begin: (x: number, y: number, ghost: boolean) => boolean;
  move: (x: number, y: number) => void;
  end: () => void;
  cancel: () => void;
}

/** The control's own drag handlers, which the direct drag runs as a handle drag runs them. */
export interface DirectDragHandlers {
  onMouseDown: () => void;
  onObjectChange: () => void;
  onMouseUp: () => void;
  /** Ends the drag and restores what it wrote. */
  onCancel: () => void;
  /** The ghost move's handlers (see the header); absent: an Alt drag runs the handlers above. */
  ghost?: GhostDragHandlers;
  /** The drag plane's normal in the scene, read at the press (see the header); absent or `null`: the anchor's XY. */
  planeNormal?: () => THREE.Vector3 | null;
  /** A sample refused for its grazing ray, at `angleDeg` to the plane (see the header); absent: the drag takes every
   * sample, as before. */
  onRefuse?: (angleDeg: number) => void;
}

/** The ghost move's handlers: its start, its follow (the anchor moved), its drop at the release, its cancel. */
export interface GhostDragHandlers {
  begin: () => void;
  follow: () => void;
  drop: () => void;
  cancel: () => void;
}

const targets = new Map<DirectDragKind, DirectDragTarget>();

/** Where a press stands: armed (under the threshold), selected (past it, the drag not begun), dragging, or done (the
 * drag cancelled, or no target took it: the guard holds until the release). */
type Phase = 'armed' | 'selected' | 'dragging' | 'done';

interface Press {
  /** The press's native event: Fiber hands one press to every member the ray passes, nearest first. */
  event: PointerEvent;
  pointerId: number;
  x: number;
  y: number;
  additive: boolean;
  /** Alt held at the press: the ghost move. */
  ghost: boolean;
  member: DirectDragMember;
  phase: Phase;
  target: DirectDragTarget | null;
}

let press: Press | null = null;
let removeListeners: (() => void) | null = null;

/** True while a direct drag moves the selection. */
export function isDirectDragging(): boolean {
  return press?.phase === 'dragging';
}

/** True when key `keyId` is among the keys a move acts on (`selectionTargetIdsOf`). */
export function isKeyInSelection(keyId: string): boolean {
  return selectionTargetIdsOf(useKeyboardStore.getState()).includes(keyId);
}

function disarm(): void {
  removeListeners?.();
  removeListeners = null;
  press = null;
}

/** The press's release, cancel or loss: the drag ends as its release, the guard lifts after the trailing click. */
function finish(): void {
  const p = press;
  disarm();
  if (!p) return;
  if (p.phase === 'dragging') p.target?.end();
  if (p.phase !== 'armed') endGizmoClickGuard();
}

function onPointerMove(event: PointerEvent): void {
  const p = press;
  if (!p || event.pointerId !== p.pointerId) return;
  if (p.phase === 'armed') {
    if (Math.hypot(event.clientX - p.x, event.clientY - p.y) < DIRECT_DRAG_THRESHOLD_PX) return;
    if (isGizmoClickGuarded()) {
      disarm();
      return;
    }
    beginGizmoClickGuard();
    p.phase = 'selected';
    if (!p.member.isSelected()) {
      p.member.select(p.additive);
      return;
    }
  }
  if (p.phase === 'selected') {
    const target = targets.get(p.member.kind);
    if (!target || !target.begin(p.x, p.y, p.ghost)) {
      p.phase = 'done';
      return;
    }
    p.target = target;
    p.phase = 'dragging';
  }
  if (p.phase === 'dragging') p.target?.move(event.clientX, event.clientY);
}

function onPointerUp(event: PointerEvent): void {
  if (press && event.pointerId === press.pointerId) finish();
}

function onKeyDown(event: KeyboardEvent): void {
  const p = press;
  if (event.key !== 'Escape' || !p || (p.phase !== 'dragging' && p.phase !== 'done')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (p.phase !== 'dragging') return;
  p.phase = 'done';
  p.target?.cancel();
}

/** Arms the direct drag from a press on `member` (see the header); the nearest member a press reaches arms it. */
export function armDirectDrag(event: PointerEvent, member: DirectDragMember): void {
  if (event.pointerType !== 'mouse' || event.button !== 0 || press?.event === event) return;
  finish();
  press = {
    event, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
    additive: event.ctrlKey || event.metaKey, ghost: event.altKey, member, phase: 'armed', target: null,
  };
  document.addEventListener('pointermove', onPointerMove, true);
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', finish, true);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', finish);
  removeListeners = () => {
    document.removeEventListener('pointermove', onPointerMove, true);
    document.removeEventListener('pointerup', onPointerUp, true);
    document.removeEventListener('pointercancel', finish, true);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', finish);
  };
}

/** The drag's plane and where it began: the anchor's XY plane, the press's point on it, the anchor's place; and the
 * ghost handlers it runs, for the ghost move. `mmPerPx` is the span of a pixel across the view at the press point's
 * depth, and `taken` the last taken sample: its point on the plane and the pointer's px (see the header). */
interface DragStart {
  ghost: GhostDragHandlers | null;
  plane: THREE.Plane;
  hit: THREE.Vector3;
  origin: THREE.Vector3;
  local: THREE.Vector3;
  mmPerPx: number;
  taken: { hit: THREE.Vector3; x: number; y: number };
}

/**
 * Registers a gizmo control as the direct drag's target of `kind` (null: the control takes no direct drag now). The
 * drag moves `anchorRef`'s group in its own XY plane and runs `handlers` (see the header).
 */
export function useDirectDragTarget(
  kind: DirectDragKind | null,
  anchorRef: React.MutableRefObject<THREE.Group>,
  handlers: DirectDragHandlers,
): void {
  const get = useThree((s) => s.get);
  const live = useRef(handlers);
  useLayoutEffect(() => {
    live.current = handlers;
  });
  useLayoutEffect(() => {
    if (!kind) return undefined;
    const raycaster = new THREE.Raycaster();
    let start: DragStart | null = null;
    const hitAt = (x: number, y: number, plane: THREE.Plane): THREE.Vector3 | null => {
      const { camera, gl } = get();
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      return raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    };
    /** The span of a pixel across the view at `point`'s depth, mm. */
    const mmPerPxAt = (point: THREE.Vector3): number => {
      const { camera, gl } = get();
      const height = gl.domElement.getBoundingClientRect().height;
      if (camera instanceof THREE.OrthographicCamera) return (camera.top - camera.bottom) / camera.zoom / height;
      if (!(camera instanceof THREE.PerspectiveCamera)) return Infinity;
      const depth = Math.abs(point.clone().applyMatrix4(camera.matrixWorldInverse).z);
      return (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / camera.zoom / height;
    };
    /** The angle the last ray cast (`hitAt`) meets `plane` at, degrees. */
    const rayAngleDeg = (plane: THREE.Plane): number =>
      THREE.MathUtils.radToDeg(Math.asin(Math.min(1, Math.abs(raycaster.ray.direction.dot(plane.normal)))));
    const target: DirectDragTarget = {
      begin: (x, y, ghostMove) => {
        const anchor = anchorRef.current;
        if (!anchor) return false;
        anchor.updateWorldMatrix(true, false);
        const origin = new THREE.Vector3().setFromMatrixPosition(anchor.matrixWorld);
        const normal = live.current.planeNormal?.() ?? new THREE.Vector3(0, 0, 1).transformDirection(anchor.matrixWorld);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin);
        const hit = hitAt(x, y, plane);
        if (!hit) return false;
        const ghost = ghostMove ? live.current.ghost ?? null : null;
        start = { ghost, plane, hit, origin, local: anchor.position.clone(), mmPerPx: mmPerPxAt(hit), taken: { hit: hit.clone(), x, y } };
        if (ghost) ghost.begin();
        else live.current.onMouseDown();
        return true;
      },
      move: (x, y) => {
        const anchor = anchorRef.current;
        if (!start || !anchor) return;
        const hit = hitAt(x, y, start.plane);
        const refuse = live.current.onRefuse;
        const angleDeg = rayAngleDeg(start.plane);
        if (refuse && angleDeg < GRAZING_LIMIT_DEG) {
          refuse(angleDeg);
          return;
        }
        if (!hit) return;
        // The travel since the last taken sample is the hand's: at most what its pixels make at the limit (see the header).
        const travelMm = hit.distanceTo(start.taken.hit);
        const handMm = Math.hypot(x - start.taken.x, y - start.taken.y) * start.mmPerPx;
        if (refuse && travelMm > handMm / Math.sin(THREE.MathUtils.degToRad(GRAZING_LIMIT_DEG)) + 1e-6) {
          refuse(THREE.MathUtils.radToDeg(Math.asin(Math.min(1, handMm / travelMm))));
          return;
        }
        start.taken = { hit: hit.clone(), x, y };
        const world = start.origin.clone().add(hit.sub(start.hit));
        anchor.position.copy(anchor.parent ? anchor.parent.worldToLocal(world) : world);
        anchor.updateMatrixWorld(true);
        if (start.ghost) start.ghost.follow();
        else live.current.onObjectChange();
      },
      end: () => {
        if (!start) return;
        const { ghost } = start;
        start = null;
        if (ghost) ghost.drop();
        else live.current.onMouseUp();
      },
      cancel: () => {
        const anchor = anchorRef.current;
        if (!start) return;
        if (anchor) {
          anchor.position.copy(start.local);
          anchor.updateMatrixWorld(true);
        }
        const { ghost } = start;
        start = null;
        if (ghost) ghost.cancel();
        else live.current.onCancel();
      },
    };
    targets.set(kind, target);
    return () => {
      // A control that stops taking the drag mid-way ends it as its release; a ghost move is cancelled (nothing to
      // drop it on).
      if (start?.ghost) target.cancel();
      else target.end();
      if (targets.get(kind) === target) targets.delete(kind);
      if (press?.target === target) press.phase = 'done';
    };
  }, [kind, anchorRef, get]);
}
