/**
 * hardwareGauge.socketCell.ts -- a socket seated in its patch of plate, and the socket's own genus
 * the gauge's topology check adds up from.
 *
 * The patch is seated as the flat plate seats a socket (`flat/flatPlate/flatPlate.build.ts`): the
 * body's own footprint (`halfExtentXMm` x `halfExtentYMm`) cut from the slab, the body filling it,
 * its collar top on the face. The flat plate cuts the footprint exactly at the body's walls; here it is
 * cut `SOCKET_SEAT_FUSE_MM` inside them, so the patch overlaps the walls: with the walls exactly
 * coincident, float noise can leave a seam open and the union's genus then depends on where in the
 * block the socket sits.
 *
 * The patch is the socket's declared depth (`GaugeSocketItem.modelHeightMm`), and the checks read the
 * socket to that depth (`socketPoseAt`), the depth the case's socket band is built to, not the GLB's own.
 *
 * A socket model carries loops of its own: the Plum body carries pin and terminal holes. The gauge cannot change a model, so each socket is read once alone, in a bare
 * patch: its genus is what the gauge's genus is expected to add up from. Five models also reach into
 * their switch standard's clearance envelope by themselves, so the aperture check reads the gauge's own
 * material (`hardwareGauge.checks.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { disposeAll } from '../shell/outline2d';
import type { SocketCriticalPoints3D } from '../shell/socketSolid';
import type { GaugeSocketBody } from './hardwareGauge.types';

/** How far inside the body's walls the patch's footprint is cut, mm. */
const SOCKET_SEAT_FUSE_MM = 0.02;
/** The bare patch round a socket for its reference reading, mm. */
const REFERENCE_MARGIN_MM = 2.0;

/** A socket's pose for the checks: collar top on the face at (x, y), unrotated, its bottom collar at the declared
 * depth, its switch's base its seat over the top (`switchSeatMm`: the aperture check reads the switch there). */
export function socketPoseAt(socket: GaugeSocketBody, x: number, y: number): SocketCriticalPoints3D {
  const hx = socket.body.halfExtentXMm;
  const hy = socket.body.halfExtentYMm;
  const ring = (z: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] => [
    new THREE.Vector3(x - hx, y - hy, z), new THREE.Vector3(x + hx, y - hy, z),
    new THREE.Vector3(x + hx, y + hy, z), new THREE.Vector3(x - hx, y + hy, z),
  ];
  return {
    keyId: socket.item.code,
    isThumb: false,
    worldPosition: new THREE.Vector3(x, y, 0),
    worldRotation: new THREE.Euler(),
    worldMatrix: new THREE.Matrix4().makeTranslation(x, y, 0),
    topCollar: ring(0),
    botCollar: ring(-socket.item.modelHeightMm),
    switchType: socket.item.switchType,
    switchSeatMm: socket.item.switchSeatMm,
  };
}

/** A plan rectangle, mm. */
interface PlanRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The patch (the rectangle x0..x1, y0..y1, `thicknessMm` below the face, joined to a thinner `strip` where there is one,
 * its footprint cut through both) and the body seated at (x, y). Caller owns both.
 */
export function buildSocketPatch(
  mf: ManifoldToplevel,
  socket: GaugeSocketBody,
  rect: PlanRect,
  thicknessMm: number,
  x: number,
  y: number,
  strip?: { rect: PlanRect; thicknessMm: number },
): [Manifold, Manifold] {
  const t = thicknessMm;
  const hx = socket.body.halfExtentXMm - SOCKET_SEAT_FUSE_MM;
  const hy = socket.body.halfExtentYMm - SOCKET_SEAT_FUSE_MM;
  const bareBlock = mf.Manifold.cube([rect.x1 - rect.x0, rect.y1 - rect.y0, t]);
  const wall = bareBlock.translate([rect.x0, rect.y0, -t]);
  let block = wall;
  const owned: Manifold[] = [bareBlock, wall];
  if (strip) {
    const s = strip.rect;
    const bareStrip = mf.Manifold.cube([s.x1 - s.x0, s.y1 - s.y0, strip.thicknessMm]);
    const slab = bareStrip.translate([s.x0, s.y0, -strip.thicknessMm]);
    block = mf.Manifold.union([wall, slab]);
    owned.push(bareStrip, slab, block);
  }
  const bareFootprint = mf.Manifold.cube([2 * hx, 2 * hy, t + 2]);
  const footprint = bareFootprint.translate([x - hx, y - hy, -t - 1]);
  const patch = block.subtract(footprint);
  disposeAll(...owned, bareFootprint, footprint);
  return [patch, socket.body.manifold.translate([x, y, 0])];
}

/** The genus of the socket read alone, seated at (x, y) (where the gauge seats it) in a bare patch
 * `thicknessMm` thick. */
export function readSocketGenus(
  mf: ManifoldToplevel,
  socket: GaugeSocketBody,
  thicknessMm: number,
  x: number,
  y: number,
): number {
  const m = REFERENCE_MARGIN_MM;
  const hx = socket.body.halfExtentXMm;
  const hy = socket.body.halfExtentYMm;
  const rect = { x0: x - hx - m, y0: y - hy - m, x1: x + hx + m, y1: y + hy + m };
  const parts = buildSocketPatch(mf, socket, rect, thicknessMm, x, y);
  const cell = mf.Manifold.union(parts);
  try {
    return cell.genus();
  } finally {
    disposeAll(cell, ...parts);
  }
}
