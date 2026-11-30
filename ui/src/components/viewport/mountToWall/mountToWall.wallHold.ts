/**
 * mountToWall.wallHold.ts -- THE WALL HOLDS A PART THAT STANDS ON THE BASEPLATE, as the floor holds a part on a wall
 * (`mountToWall.move.ts`, THE FLOOR HOLDS IT). A part that mounts in or through a wall (a part on a wall, a part set in
 * the faceplate whose band leaves through one) passes into the wall as the move takes it. A part that STANDS on the
 * baseplate (`standsOnSurface`, its folder's `attach: floor`: the battery holder) mounts in no wall: where a move would carry its body past the walls'
 * inner face, the move is pushed back in, level, until its body stands at that face, or where its body already stood
 * if it stood further into the wall when the move began (so a part that starts in a wall can still be moved out). The
 * rest of the move is taken whole: along the wall, along the floor, a turn, so a part held at a wall slides along it.
 *
 * THE INNER FACE is the wall as its half last built it (`WallHoleFrameOf`): the outer face's loop at the point's height
 * (`skinLoopAt` over a welled wall's columns; a flat wall's loop at every height) one wall thickness in, read level along
 * the outer face's normal at the nearest place on the loop (`wallHolePlace`). THE BODY is the part's declared body box
 * (`bodyBoxMm`) on its seat laid on the base as built (`standingSeatOnBase`), read along its twelve edges at points at
 * most `EDGE_STEP_MM` apart: a wall plane meets a box first at an edge, and a wall's upright corner crosses the box's
 * top and bottom edges.
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import { skinLoopAt, wallHolePlace } from '../holes/holes.cut';
import type { HalfHoleFrames, WallHoleFrameOf } from '../holes/holes.frames';
import { faceplateBandPoseOf, fileToBandOf, type FaceplateOption } from './mountToWall.faceplate';
import { standingSeatOnBase } from './mountToWall.faceplateBase';
import type { FaceplateFrame } from './mountToWall.types';
import type { KeycapCollisionResult } from '../validation/types';
import { readClearanceMm } from '../validation/clearanceReading';

type P = { x: number; y: number };

/** The longest step between two points the hold reads along an edge of the body, mm. */
const EDGE_STEP_MM = 1;
/** The push back is solved this many times at most: a corner of the case can push a part off one wall into another. */
const HOLD_READS = 8;
/** A body this near its limit stands at it, mm (a micron). */
const HOLD_TOL_MM = 1e-3;

/** The points of `box` (the mount's file frame) the hold reads (see the header), carried into the half by `toHalf`. */
function bodyPointsOf(box: PartBoxMm, toHalf: THREE.Matrix4): THREE.Vector3[] {
  const corner = (i: number, j: number, k: number): THREE.Vector3 =>
    new THREE.Vector3(i ? box.max[0] : box.min[0], j ? box.max[1] : box.min[1], k ? box.max[2] : box.min[2]);
  const points: THREE.Vector3[] = [];
  const edge = (a: THREE.Vector3, b: THREE.Vector3): void => {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / EDGE_STEP_MM));
    for (let s = 0; s <= n; s++) points.push(a.clone().lerp(b, s / n).applyMatrix4(toHalf));
  };
  for (const [j, k] of [[0, 0], [0, 1], [1, 0], [1, 1]]) edge(corner(0, j, k), corner(1, j, k));
  for (const [i, k] of [[0, 0], [0, 1], [1, 0], [1, 1]]) edge(corner(i, 0, k), corner(i, 1, k));
  for (const [i, j] of [[0, 0], [0, 1], [1, 0], [1, 1]]) edge(corner(i, j, 0), corner(i, j, 1));
  return points;
}

/** How far a body stands past the walls' inner face at its deepest point, mm (0 or less: clear of it), and the outer
 * face's outward normal in plan where it does. */
interface PastFace {
  mm: number;
  out: P;
}

/** How far the deepest of `points` stands past `wall`'s inner face (see the header); `null` where the wall gives no
 * place for any point. */
function pastInnerFace(wall: WallHoleFrameOf, points: readonly THREE.Vector3[]): PastFace | null {
  const loops = new Map<number, readonly P[]>();
  const loopAt = (z: number): readonly P[] => {
    if (!wall.columns) return wall.loop;
    const key = Math.round(z * 10);
    let loop = loops.get(key);
    if (!loop) {
      loop = skinLoopAt(wall.columns, key / 10);
      loops.set(key, loop);
    }
    return loop;
  };
  let worst: PastFace | null = null;
  for (const p of points) {
    const place = wallHolePlace(loopAt(p.z), p);
    if (!place) continue;
    const insideMm = (place.at.x - p.x) * place.out.x + (place.at.y - p.y) * place.out.y;
    const mm = wall.wallThicknessMm - insideMm;
    if (!worst || mm > worst.mm) worst = { mm, out: place.out };
  }
  return worst;
}

/** What a standing part's move is held to by the walls: the seat it takes, and how far the walls pushed it back, mm (0:
 * the move is clear of them). */
export interface WallHeld {
  seat: LykillPartPlanSeat;
  heldMm: number;
}

/**
 * THE WALL'S HOLD (see the header) on a part standing on the base: `movedBy(push)` is the move's seat with `push` (a
 * level shift in the half's frame) added to its shift; `start` the seat the move began from. The seat the walls let the
 * move reach, pushed back in level where its body would stand past the walls' inner face (or past where it stood at
 * the start, if further in), and how far it was pushed. The move as it is where the half has built no wall.
 */
export function heldAtWalls(
  option: FaceplateOption, frame: FaceplateFrame, frames: HalfHoleFrames, start: LykillPartPlanSeat,
  movedBy: (push: THREE.Vector3) => LykillPartPlanSeat,
): WallHeld {
  const moved = movedBy(new THREE.Vector3());
  const wall = frames.wall;
  if (!wall) return { seat: moved, heldMm: 0 };
  const toFile = fileToBandOf(option.mount);
  const pointsOf = (seat: LykillPartPlanSeat): THREE.Vector3[] =>
    bodyPointsOf(option.mount.bodyBoxMm, faceplateBandPoseOf(standingSeatOnBase(seat, frame, frames.base), frame).multiply(toFile));
  const limitMm = Math.max(0, pastInnerFace(wall, pointsOf(start))?.mm ?? 0);
  const push = new THREE.Vector3();
  let seat = moved;
  for (let read = 0; read < HOLD_READS; read++) {
    const past = pastInnerFace(wall, pointsOf(seat));
    const overMm = past ? past.mm - limitMm : 0;
    if (!past || overMm <= HOLD_TOL_MM) break;
    push.x -= past.out.x * overMm;
    push.y -= past.out.y * overMm;
    seat = movedBy(push);
  }
  return { seat, heldMm: push.length() };
}

/** The bar's line for a standing part `name` (its body's name in the bar too) held at a wall of `side`'s half (see the
 * header), `heldMm` short of where the move asked: a held line, so its body lights amber and the bar says why. */
export function wallHeldLineOf(name: string, side: 'left' | 'right', heldMm: number): KeycapCollisionResult {
  return {
    keyIdA: name, keyIdB: '', labelA: name, labelB: 'the wall', side,
    clearanceMm: 0, penetrationDepthMm: 0, clearanceDeficitMm: 0,
    collisionType: 'move_held',
    message: `The move is held at the wall: '${name}' stands on the baseplate and mounts in no wall, so it stops at the wall's inner face, `
      + `${readClearanceMm(heldMm).toFixed(1)}mm short of where the move would take it.`,
    recommendation: `Move '${name}' along the wall or away from it.`,
  };
}

/** The bar's line for a part `name` on a wall of `side`'s half held at the floor (see `mountToWall.move.ts`, THE FLOOR
 * HOLDS IT), `heldMm` short of where the move asked (its lift, the way it was raised): a held line, so its body lights
 * amber and the bar says why. */
export function floorHeldLineOf(name: string, side: 'left' | 'right', heldMm: number): KeycapCollisionResult {
  return {
    keyIdA: name, keyIdB: '', labelA: name, labelB: 'the baseplate', side,
    clearanceMm: 0, penetrationDepthMm: 0, clearanceDeficitMm: 0,
    collisionType: 'move_held',
    message: `The move is held at the floor: '${name}' mounts in a wall, so it stops at the baseplate's top, `
      + `${readClearanceMm(heldMm).toFixed(1)}mm short of where the move would take it.`,
    recommendation: `Move '${name}' up or along the wall.`,
  };
}
