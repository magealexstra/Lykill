/**
 * The last guard on the buttons around a selection. The add arrows are pinned to the selection's faces
 * and never move; the delete has its own home off every face, a free corner of a key (the solver's
 * `adjacencySolver.deleteHome.ts`). This runs after that home is chosen and should rarely move anything: when the
 * delete's home is not clear of every arrow ON SCREEN (a camera angle that lines a corner up with a face seat) the
 * delete, and only the delete, takes the nearest clear point, re-fitted every frame.
 *
 * A button's screen footprint is the square around its hit sphere (radius 0.65 x scale, larger than the
 * sprite's own half-size of 0.5 x scale). Two footprints are clear when they are apart by at least
 * `BUTTON_GAP_PX` along screen x or screen y. When the delete's own home is not clear it moves in the
 * camera plane (its depth unchanged, so the screen move is exact) to the nearest clear point, searched on
 * rings of growing radius; the search ends at a radius past every arrow, so a clear point always exists.
 *
 * The markers stand at the SELECTED switch as drawn (the key node's own position and rotation, the frame the gizmo
 * reads): a plus one pitch from its centre toward where its add lands (`posedPlusPosition`), the delete at a corner of
 * its posed frame (`diagonalDeleteHome`), always diagonal and never on the key's centre; every marker is sized by ONE
 * rule with the zoom (`zoomScaleFactor`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Euler, Quaternion, Vector3, type Camera, type Group } from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import { computePinnedPosition } from './adjacencySolver';
import { keyCornerOrder, type DeleteHomeNode } from './adjacencySolver/adjacencySolver.deleteHome';
import { PitchMm } from '@/data/keyPitch.footprints';
import type { AddDirection } from './AdjacencyOverlay.source';

/** A button's footprint half-size over its scale: the hit sphere's radius (`AddButton`, `DeleteButton`). */
const FOOTPRINT_HALF_OVER_SCALE = 0.65;
/** The least screen gap between two buttons' footprints. */
const BUTTON_GAP_PX = 4;
/** Directions tried on each search ring. */
const RING_DIRECTIONS = 16;

interface ScreenSquare { x: number; y: number; half: number }

/** The size rule for every plus and trash marker: the camera distance (mm) at and beyond which a marker is its full world size. */
const ZOOM_FULL_DISTANCE_MM = 300;
/** Closer than that the world size falls as `(distance / ZOOM_FULL_DISTANCE_MM) ^ ZOOM_EXPONENT`, so on screen it shrinks as the camera comes in. */
const ZOOM_EXPONENT = 1.5;
/** The least a marker shrinks to (a fraction of its full world size). */
const ZOOM_MIN_FACTOR = 0.2;

/**
 * THE SIZE RULE: a marker's world size is its full size (the 13 mm scale) times this factor of the camera's
 * distance to it: 1 from `ZOOM_FULL_DISTANCE_MM` out (so it dwindles on screen as the camera goes away), and
 * `(distance / ZOOM_FULL_DISTANCE_MM) ^ 1.5` closer in, floored at `ZOOM_MIN_FACTOR`. Its on-screen size is then the
 * world size over the distance, which falls as the camera comes in, so a close view sees round the markers.
 */
export function zoomScaleFactor(distanceMm: number): number {
  const ratio = Math.max(distanceMm, 0) / ZOOM_FULL_DISTANCE_MM;
  return Math.min(1, Math.max(ZOOM_MIN_FACTOR, Math.pow(ratio, ZOOM_EXPONENT)));
}

/** Height of a marker over a key's datum: a plus along the board's up, the delete along its key's own normal. */
export const MARKER_LIFT_MM = 6.0;
/** The diagonal delete's reach on each axis of the key's frame, over the pitch: outside the key, off every face seat. */
const DIAGONAL_REACH_OVER_PITCH = 0.7;
/** A delete within this of a key's centre (in that key's plan) is the straight-up fall-back the solver gave. */
const ON_CENTRE_MM = 1.0;

/**
 * A plus marker FROM THE SELECTED KEY'S CENTRE toward where its add lands: from the key's drawn centre lifted along the
 * board's up, one pitch (the pitch along y for above and below, along x for left and right) along the way to `landing`
 * (the plus's seat over the new key as the layout shown places it, lifted the same way, so the two lifts cancel and the
 * way is the one from key to key) laid in the key's face. Lifted along the board's up, never a key's own normal: on a
 * steep key a lift along its normal would throw the marker sideways off the new key, seen from above.
 * The table tracks a key by its centre, never its turn, so the key's own turn (a key turned 180 degrees, a key turned
 * a third) never turns the marker: it stands on the side its add lands. Never the new key's seat itself, which in the
 * well lies off the selected switch; a seat on the key's own centre (no way to lay in its face) is where the marker
 * stands.
 */
export function posedPlusPosition(
  anchor: Pick<KeyNode, 'position' | 'rotation'>, landing: readonly [number, number, number], direction: AddDirection, pitch: PitchMm,
): [number, number, number] {
  const normal = new Vector3(0, 0, 1).applyEuler(new Euler(anchor.rotation[0], anchor.rotation[1], anchor.rotation[2], 'XYZ'));
  const lifted = new Vector3(anchor.position[0], anchor.position[1], anchor.position[2] + MARKER_LIFT_MM);
  const way = new Vector3(landing[0], landing[1], landing[2]).sub(lifted);
  way.addScaledVector(normal, -way.dot(normal));
  if (way.length() < ON_CENTRE_MM) return [landing[0], landing[1], landing[2]];
  const step = direction === 'above' || direction === 'below' ? pitch.y : pitch.x;
  const at = lifted.addScaledVector(way.normalize(), step);
  return [at.x, at.y, at.z];
}

const inverseKeyQuat = (rotation: readonly [number, number, number]): Quaternion =>
  new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2], 'XYZ')).invert();

/**
 * The delete's home, never on a key's centre. The solver's home is a free corner of a key; with all four
 * corners taken (a key inside the matrix) it stands straight up over the key's centre. That home is
 * moved here to the corner of the key (in its own posed frame) farthest from every other key, ties to the solver's
 * order; any other home is kept as it is.
 */
export function diagonalDeleteHome(
  position: readonly [number, number, number],
  nodes: readonly DeleteHomeNode[],
  side: 'left' | 'right',
  pitch: PitchMm,
): [number, number, number] {
  const onCentreOf = nodes.find((n) => {
    const d = new Vector3(position[0] - n.position[0], position[1] - n.position[1], position[2] - n.position[2])
      .applyQuaternion(inverseKeyQuat(n.rotation));
    return Math.abs(d.x) < ON_CENTRE_MM && Math.abs(d.y) < ON_CENTRE_MM;
  });
  if (!onCentreOf) return [position[0], position[1], position[2]];
  const others = nodes.filter((n) => n.keyId !== onCentreOf.keyId);
  let best: [number, number, number] | null = null;
  let bestGap = -1;
  for (const [sx, sy] of keyCornerOrder(side)) {
    const p = computePinnedPosition(
      onCentreOf.position, onCentreOf.rotation,
      [sx * DIAGONAL_REACH_OVER_PITCH * pitch.x, sy * DIAGONAL_REACH_OVER_PITCH * pitch.y, MARKER_LIFT_MM],
    );
    const gap = others.reduce((m, n) => Math.min(m, Math.hypot(p[0] - n.position[0], p[1] - n.position[1], p[2] - n.position[2])), Infinity);
    if (gap > bestGap) { bestGap = gap; best = p; }
  }
  return best ?? [position[0], position[1], position[2]];
}

const tmpA = new Vector3();
const tmpB = new Vector3();
const camPos = new Vector3();
const camRight = new Vector3();
const camUp = new Vector3();
const parentScale = new Vector3();

/** A world point and its footprint (world half-size) as a screen square, in pixels. */
function toScreenSquare(world: Vector3, halfWorld: number, camera: Camera, width: number, height: number): ScreenSquare {
  tmpA.copy(world).project(camera);
  tmpB.copy(world).addScaledVector(camUp, halfWorld).project(camera);
  const x = (tmpA.x + 1) * 0.5 * width;
  const y = (1 - tmpA.y) * 0.5 * height;
  const half = Math.hypot((tmpB.x + 1) * 0.5 * width - x, (1 - tmpB.y) * 0.5 * height - y);
  return { x, y, half };
}

function isClear(x: number, y: number, half: number, arrows: readonly ScreenSquare[]): boolean {
  return arrows.every((a) => {
    const need = half + a.half + BUTTON_GAP_PX;
    return Math.abs(x - a.x) >= need || Math.abs(y - a.y) >= need;
  });
}

/**
 * Places the delete group (child of the overlay group) each frame: its own home `preferredLocal` when that
 * clears every arrow at `arrowLocals` on screen, else the nearest clear point. Positions are in the overlay
 * group's frame; `scale` is the buttons' shared sprite scale.
 */
export function useDeleteClearOfArrows(
  preferredLocal: readonly [number, number, number] | null,
  arrowLocals: ReadonlyArray<readonly [number, number, number]>,
  scale: number,
): RefObject<Group> {
  const deleteRef = useRef<Group>(null);
  useFrame(({ camera, size }) => {
    const group = deleteRef.current;
    const parent = group?.parent;
    if (!group || !parent || !preferredLocal) return;
    parent.updateWorldMatrix(true, false);
    parent.getWorldScale(parentScale);
    const worldScale = Math.max(Math.abs(parentScale.x), Math.abs(parentScale.y), Math.abs(parentScale.z));
    camera.getWorldPosition(camPos);
    camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    // Each marker's world footprint half-size at its own distance (the size rule, `zoomScaleFactor`).
    const halfAt = (world: Vector3): number => FOOTPRINT_HALF_OVER_SCALE * scale * zoomScaleFactor(camPos.distanceTo(world)) * worldScale;

    const arrows = arrowLocals.map((p) => {
      const world = parent.localToWorld(new Vector3(p[0], p[1], p[2]));
      return toScreenSquare(world, halfAt(world), camera, size.width, size.height);
    });
    const preferred = parent.localToWorld(new Vector3(preferredLocal[0], preferredLocal[1], preferredLocal[2]));
    const halfWorld = halfAt(preferred);
    group.scale.setScalar(zoomScaleFactor(camPos.distanceTo(preferred)));
    const own = toScreenSquare(preferred, halfWorld, camera, size.width, size.height);

    let dxPx = 0;
    let dyPx = 0;
    if (own.half > 0 && !isClear(own.x, own.y, own.half, arrows)) {
      const step = own.half * 0.5;
      const farthest = arrows.reduce((m, a) => Math.max(m, Math.hypot(a.x - own.x, a.y - own.y) + Math.SQRT2 * (own.half + a.half + BUTTON_GAP_PX)), 0);
      search: for (let r = step; r <= farthest + step; r += step) {
        for (let i = 0; i < RING_DIRECTIONS; i += 1) {
          // Screen-down first (below the selection), then round the ring.
          const angle = Math.PI / 2 + (i * 2 * Math.PI) / RING_DIRECTIONS;
          const x = own.x + r * Math.cos(angle);
          const y = own.y + r * Math.sin(angle);
          if (isClear(x, y, own.half, arrows)) { dxPx = x - own.x; dyPx = y - own.y; break search; }
        }
      }
    }
    // The camera-plane move at the slot's depth: world per pixel from the footprint's own projection.
    const worldPerPx = own.half > 0 ? halfWorld / own.half : 0;
    preferred.addScaledVector(camRight, dxPx * worldPerPx).addScaledVector(camUp, -dyPx * worldPerPx);
    group.position.copy(parent.worldToLocal(preferred));
  });
  return deleteRef;
}
