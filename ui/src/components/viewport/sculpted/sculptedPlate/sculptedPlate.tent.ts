/**
 * sculptedPlate.tent.ts -- the plate is built in the hand's frame.
 *
 * The Ergonomics tent (`boardWellPose.tent.ts`) is the last step of the pose: the posed hand turned
 * as one rigid piece about the middle finger's home key, the tent about board Y and then the tilt about board X. It
 * stays the last step
 * for the plate: the plate, and everything that reads its plan (the thumb block, the web hulls, the lean, the steps, the
 * notches, the zipper), is built from the sockets with the tent taken out, and the finished plate is turned back by the
 * same turn about the same pivot, one rigid piece with the keys. The plan projects along the hand's up, so a step in
 * the hand moves only in z there and never in plan; a plate that builds at tent 0 builds at any tent, on every board.
 *
 * The turn comes on the sockets (`SocketCriticalPoints3D.handTent`, every key of a tented hand carries the same one,
 * `KeyNode.handTent`); a half with none (tent 0, a stored pose) is built as given.
 *
 * The plate as returned is the plate as it stands: its mesh, its plan's 3D points (`top`, `bot`, `grip`), its
 * perimeter's tops and bottoms and the fills' surface points and ups are turned back. The plan's 2D points (`plan.pts`) stay
 * the plan the plate was built on, in the hand's frame.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { handTentInverseMatrix, handTentMatrix } from '../../boardWellPose/boardWellPose.tent';
import type { Plan, SculptedPlateMesh } from './sculptedPlate.types';
import type { HandTent } from '@/types/keyboardTypes.handTent';
import { KeyNamedError } from '../../validation/keyNamedError';

/** The tent the half's sockets carry; null when none does. Every socket of a tented half carries the same one. */
export function handTentOf(sockets: readonly SocketCriticalPoints3D[]): HandTent | null {
  const tent = sockets[0]?.handTent ?? null;
  const same = (t: HandTent | undefined): boolean => (tent === null
    ? t === undefined
    : t !== undefined && t.aboutYRad === tent.aboutYRad && t.aboutXRad === tent.aboutXRad && t.pivot.every((x, k) => x === tent.pivot[k]));
  const odd = sockets.find((s) => !same(s.handTent));
  if (odd) throw new KeyNamedError(`sculpted plate: the half's keys carry different tents (${sockets[0].keyId} and ${odd.keyId})`, [sockets[0].keyId, odd.keyId]);
  return tent;
}

/** The two turns of a tent: `into` takes the pose as shown to the hand's frame, `back` the hand's frame to the pose. */
interface TentTurns {
  into: THREE.Matrix4;
  back: THREE.Matrix4;
}

export function tentTurns(tent: HandTent): TentTurns {
  return { into: handTentInverseMatrix(tent), back: handTentMatrix(tent) };
}

/** A socket turned by `m` (a rigid turn): its pose, its collars and loops; the tent dropped (the socket is then in the
 * hand's frame). */
export function turnSocket(s: SocketCriticalPoints3D, m: THREE.Matrix4): SocketCriticalPoints3D {
  const rest = { ...s };
  delete rest.handTent;
  const worldMatrix = m.clone().multiply(s.worldMatrix);
  const v = (p: THREE.Vector3): THREE.Vector3 => p.clone().applyMatrix4(m);
  const corners = (q: SocketCriticalPoints3D['topCollar']): SocketCriticalPoints3D['topCollar'] => [v(q[0]), v(q[1]), v(q[2]), v(q[3])];
  return {
    ...rest,
    worldPosition: v(s.worldPosition),
    worldRotation: new THREE.Euler().setFromRotationMatrix(worldMatrix, s.worldRotation.order),
    worldMatrix,
    topCollar: corners(s.topCollar),
    botCollar: corners(s.botCollar),
    ...(s.topCollarLoop ? { topCollarLoop: s.topCollarLoop.map(v) } : {}),
    ...(s.botCollarLoop ? { botCollarLoop: s.botCollarLoop.map(v) } : {}),
  };
}

/** The plate's turn back, point by point. A point is turned from its float32 value, so a plan point the mesh holds as a
 * vertex lands on that vertex's turned float32 bits. */
interface PlateTurn {
  point(p: Vec3): Vec3;
  mesh(mesh: SculptedPlateMesh): SculptedPlateMesh;
  plan(plan: Plan): Plan;
}

export function plateTurn(m: THREE.Matrix4): PlateTurn {
  const e = m.elements;
  const at = (x: number, y: number, z: number): Vec3 => [
    e[0] * x + e[4] * y + e[8] * z + e[12],
    e[1] * x + e[5] * y + e[9] * z + e[13],
    e[2] * x + e[6] * y + e[10] * z + e[14],
  ];
  const point = (p: Vec3): Vec3 => at(Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2]));
  const mesh = (src: SculptedPlateMesh): SculptedPlateMesh => {
    const P = new Float32Array(src.vertProperties.length);
    for (let i = 0; i < P.length; i += 3) P.set(at(src.vertProperties[i], src.vertProperties[i + 1], src.vertProperties[i + 2]), i);
    return { vertProperties: P, triVerts: src.triVerts };
  };
  const plan = (pl: Plan): Plan => ({
    ...pl,
    top: pl.top.map(point),
    bot: pl.bot.map(point),
    grip: pl.grip.map(point),
  });
  return { point, mesh, plan };
}
