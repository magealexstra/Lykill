/**
 * SelectionGizmo.fitFloor -- THE FLOOR STOP of Fit to Mount: a part fitted by hand never passes through the face of its
 * mount that its board sits on. The part's underside and top are carried into the mount's frame by the matrix the part
 * node draws it with, and where the lower stands under the seat face the figures are raised by that depth, so the part
 * rests on the floor and goes no lower; raised above it, it stays where it is let go, free across and along from there. Arithmetic on two points, no mesh: the part and the mount do not print together.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { WallPartOption } from '@/data/wallParts';
import type { FitSeat } from '@/stores/partFitStore';
import { partModelDrawnInMount } from '../mountToWall/mountToWall.seat';

/** How far the part's lower end stands under its mount's seat face at `seat`, mm; 0 where it rests on it or above. The
 * part's model has its underside at its origin and its top one board height up its own up axis (z in a board-frame
 * model, y in a mount-frame one). */
function floorDepthMm(option: WallPartOption, components: 'up' | 'down', seat: FitSeat): number {
  const mount = option.mount;
  if (!mount) return 0;
  const drawn = partModelDrawnInMount(option, components, seat);
  const height = option.boardHeightMm ?? 0;
  const top = option.modelFrame === 'mount' ? new THREE.Vector3(0, height, 0) : new THREE.Vector3(0, 0, height);
  const lowest = Math.min(new THREE.Vector3(0, 0, 0).applyMatrix4(drawn).y, top.applyMatrix4(drawn).y);
  return Math.max(0, mount.boardSeatYMm - lowest);
}

/** `seat` with the part rested on its mount's seat face where it stood under it; unchanged where it is clear. */
export function restedOnFloor(option: WallPartOption, components: 'up' | 'down', seat: FitSeat): FitSeat {
  const depth = floorDepthMm(option, components, seat);
  return depth > 0 ? { ...seat, y: seat.y + depth } : seat;
}
