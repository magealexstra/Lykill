/**
 * socketSolid.keyAsset.ts -- a key that takes its own socket body in place of the board's switch
 * socket (an encoder key's rotary socket; a switch key's socket of another standard or variant, flat engine).
 *
 * `computeSocketCriticalPoints` draws every collar at the switch registry's footprint (18 x 18 on MX).
 * A key with its own socket asset keeps that record's pose and datum and has its collar redrawn at its
 * own body's footprint where the body meets the plate (`keySocketPlateFootprint`: 20.16 x 20.0 on the EC11
 * PCB socket, 20 x 20 on the hand-wired ones, the KY-040 breakout socket's bracket below the slab left out,
 * 20 x 31 off-centre on the WH148's), and carries the asset's path so every later step (the outline's key, the
 * plate's footprint hole, placement, the checks, the stamp) resolves that key's body by it. The single-body
 * callers (the sculpted engine among them) never set the path and never read these helpers.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { getRectangularCollarProfile } from './socketSolid.criticalPoints';
import type { SocketCriticalPoints3D, SocketPlanRect, SocketSolidBody } from './socketSolid.types';
import { KeyNamedError } from '../../validation/keyNamedError';

/** What a key's own socket contributes to its collar: the body's plan where it meets the plate and how far
 * it reaches below the plate's top there. */
export interface KeySocketFootprint {
  plateFootprint: SocketPlanRect;
  depthBelowPlateTopMm: number;
}

/** The collar loop's resolution `computeSocketCriticalPoints` uses by default. */
const COLLAR_LOOP_RESOLUTION = 16;

/** How far above the body's plate-depth plane the plan is cut, mm: clear of a bracket's top face there. */
const PLATE_BAND_CUT_LIFT_MM = 0.05;

/** A key socket body's plan where it meets the plate: its bounding box over the band from the plate's top
 * down to `depthBelowPlateTopMm` (what hangs below the slab, a bracket, takes no hole). */
export function keySocketPlateFootprint(body: Pick<SocketSolidBody, 'manifold'>, depthBelowPlateTopMm: number): SocketPlanRect {
  const band = body.manifold.trimByPlane([0, 0, 1], -depthBelowPlateTopMm + PLATE_BAND_CUT_LIFT_MM);
  const box = band.boundingBox();
  band.delete();
  return { minXMm: box.min[0], maxXMm: box.max[0], minYMm: box.min[1], maxYMm: box.max[1] };
}

/**
 * The socket record for a key that takes `assetPath`'s body: the same pose, the collar redrawn at the
 * body's own footprint, top at the record's own collar-top plane, bottom `depthBelowPlateTopMm` below
 * it. The input record is not modified.
 */
export function withKeySocketAsset(
  socket: SocketCriticalPoints3D,
  assetPath: string,
  footprint: KeySocketFootprint,
): SocketCriticalPoints3D {
  const m = socket.worldMatrix;
  // The collar-top plane in the key's own frame: `computeSocketCriticalPoints` put every top corner at
  // its local z `plateZOffset`; read it back rather than re-derive the datum here.
  const zTop = socket.topCollar[0].clone().applyMatrix4(new THREE.Matrix4().copy(m).invert()).z;
  const zBot = zTop - footprint.depthBelowPlateTopMm;
  const r = footprint.plateFootprint;
  const cx = (r.minXMm + r.maxXMm) / 2;
  const cy = (r.minYMm + r.maxYMm) / 2;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const corners = (z: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] =>
    [at(r.minXMm, r.minYMm, z), at(r.maxXMm, r.minYMm, z), at(r.maxXMm, r.maxYMm, z), at(r.minXMm, r.maxYMm, z)];
  const loop2D = getRectangularCollarProfile(r.maxXMm - r.minXMm, r.maxYMm - r.minYMm, COLLAR_LOOP_RESOLUTION);
  return {
    ...socket,
    topCollar: corners(zTop),
    botCollar: corners(zBot),
    topCollarLoop: loop2D.map(([x, y]) => at(cx + x, cy + y, zTop)),
    botCollarLoop: loop2D.map(([x, y]) => at(cx + x, cy + y, zBot)),
    socketAssetPath: assetPath,
  };
}

/** The body a socket is built from: its own asset's (`keyBodies`, by path) when it names one, the
 * board's otherwise. Throws when a named asset has no body: a key never falls back to a switch socket. */
export function socketBodyForKey(
  socket: Pick<SocketCriticalPoints3D, 'keyId' | 'socketAssetPath'>,
  boardBody: SocketSolidBody,
  keyBodies: ReadonlyMap<string, SocketSolidBody> | undefined,
): SocketSolidBody {
  if (!socket.socketAssetPath) return boardBody;
  const body = keyBodies?.get(socket.socketAssetPath);
  if (!body) throw new KeyNamedError(`socket ${socket.keyId}: no body loaded for ${socket.socketAssetPath}`, [socket.keyId]);
  return body;
}

/** `keyId@assetPath` for every socket with its own asset, `;`-joined; empty when none has one. */
export function keySocketAssetsSignature(sockets: readonly Pick<SocketCriticalPoints3D, 'keyId' | 'socketAssetPath'>[]): string {
  return sockets.filter((s) => s.socketAssetPath).map((s) => `${s.keyId}@${s.socketAssetPath}`).join(';');
}
