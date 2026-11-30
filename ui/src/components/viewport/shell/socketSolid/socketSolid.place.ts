/**
 * socketSolid.place.ts -- seats a loaded socket template body (`socketSolid.loader.ts`) at a key's
 * world pose.
 *
 * The pose is the same one `keyModels.switchAndKeycap.tsx` renders the socket GLB at
 * (`components/viewport/keyModels/keyModels.switchAndKeycap.tsx`): an outer group at
 * `keyNode.position`/`keyNode.rotation` (baked into `SocketCriticalPoints3D.worldMatrix` by
 * `computeSocketCriticalPoints`, `socketSolid.criticalPoints.ts`), then an inner group offset along
 * local Z by `switchZOffset` around the `SocketModelLoader`. In Custom Flat / Sculpted mode
 * `switchZOffset` is 0 (`useStandardPcb` is false), so `worldMatrix` alone reproduces the render;
 * in PCB mode the extra Z offset is `resolveSwitchSocketSharedDatumZ`'s result
 * (`socketSolid.criticalPoints.ts`), passed here explicitly rather than re-derived, so this module
 * never has to know about PCB mode itself.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, Mat4, Vec2 } from 'manifold-3d';
import { signedArea } from '../outline2d';
import type { SocketCriticalPoints3D, SocketPlanRect, SocketSolidBody } from './socketSolid.types';

/** `manifold-3d`'s `transform()` takes a flat column-major 4x4 (`Mat4`); `THREE.Matrix4.elements`
 * is already column-major, so this is a direct reinterpret, not a re-derivation. */
export function toManifoldMat4(m: THREE.Matrix4): Mat4 {
  return Array.from(m.elements) as unknown as Mat4;
}

/**
 * Places one socket template body at one socket's world pose. `extraZOffsetMm` composes an
 * additional local-Z translation before the world transform (the render's inner `switchZOffset`
 * group); pass 0 for Custom Flat / Sculpted (the default -- `worldMatrix` alone matches the render).
 * Returns a new `Manifold` instance; the template's own `manifold` is untouched and reusable for
 * the next placement. Caller owns `.delete()` on the result.
 */
export function placeSocketSolid(
  body: SocketSolidBody,
  socket: SocketCriticalPoints3D,
  extraZOffsetMm = 0
): Manifold {
  if (extraZOffsetMm === 0) {
    return body.manifold.transform(toManifoldMat4(socket.worldMatrix));
  }
  const withOffset = new THREE.Matrix4()
    .multiplyMatrices(socket.worldMatrix, new THREE.Matrix4().makeTranslation(0, 0, extraZOffsetMm));
  return body.manifold.transform(toManifoldMat4(withOffset));
}

/** The body's footprint where it meets the plate, in its own frame: its `plateFootprint`, else the
 * `halfExtent` square. */
function socketPlanRectOf(body: Pick<SocketSolidBody, 'halfExtentXMm' | 'halfExtentYMm' | 'plateFootprint'>): SocketPlanRect {
  if (body.plateFootprint) return body.plateFootprint;
  return { minXMm: -body.halfExtentXMm, maxXMm: body.halfExtentXMm, minYMm: -body.halfExtentYMm, maxYMm: body.halfExtentYMm };
}

/**
 * The socket body's own footprint in plan at one socket's pose: `socketPlanRectOf` (the GLB's bounding box,
 * 9.00 x 9.00 each side on the MX `mx` body; a key's own socket where it meets the plate) as a rectangle at
 * the collar-top plane, carried through `worldMatrix`, CCW.
 *
 * This is the hole a plate cuts for the body to fill: a function of the socket, never of the keycap on
 * it. `socketCollarDimensions` scales the collar by the keycap's aspect; a 1.5U key's body is still
 * 18.00 x 18.00, and so is its footprint here.
 */
export function socketBodyFootprint(
  body: Pick<SocketSolidBody, 'halfExtentXMm' | 'halfExtentYMm' | 'plateFootprint'>,
  socket: Pick<SocketCriticalPoints3D, 'worldMatrix'>,
): Array<{ x: number; y: number }> {
  return socketPlanFootprint(socketPlanRectOf(body), socket);
}

/** A plan rectangle in a socket's own frame at the socket's pose, at the collar-top plane, CCW. */
function socketPlanFootprint(
  rect: SocketPlanRect,
  socket: Pick<SocketCriticalPoints3D, 'worldMatrix'>,
): Array<{ x: number; y: number }> {
  return socketPlanLoopAt(
    [{ x: rect.minXMm, y: rect.minYMm }, { x: rect.maxXMm, y: rect.minYMm }, { x: rect.maxXMm, y: rect.maxYMm }, { x: rect.minXMm, y: rect.maxYMm }],
    socket,
  );
}

/** A plan loop in a socket's own frame at the socket's pose, at the collar-top plane, CCW (a key's keep-out plan,
 * `encoderKeepOutPlan`, `shellKeepOut.box.ts`, is one). */
export function socketPlanLoopAt(
  loop: ReadonlyArray<{ x: number; y: number }>,
  socket: Pick<SocketCriticalPoints3D, 'worldMatrix'>,
): Array<{ x: number; y: number }> {
  const pts = loop.map(({ x, y }) => new THREE.Vector3(x, y, 0).applyMatrix4(socket.worldMatrix));
  const placed = pts.map((p) => ({ x: p.x, y: p.y }));
  return signedArea(placed.map((p): Vec2 => [p.x, p.y])) < 0 ? placed.reverse() : placed;
}
