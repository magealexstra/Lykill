/**
 * lykillApi.bake -- the shown keys as a stored pose: `poses`, every drawn key's position and turn and the seat a
 * file-posed board would hold it by; `bake <id> [name]`, that seat list posted to the dev server, which writes a board
 * whose file sets the pose (`POST /api/lykill/bake`, `vite.lykillApi.bake.ts`): the layout as drawn now, frozen, which
 * the hand model never poses again.
 *
 * THE INVERSE OF THE PREBUILT DRAW (`buildPrebuiltHalfNodes`): a file-posed switch is drawn at its plate-bottom seat
 * plus `poseBottomToTopOffset` turned with the key, plus the sculpted board height, turned by `poseToEuler`'s
 * R = Rz * Ry * Rx of (`rotationDeg`, `tiltXDeg`, `tiltYDeg`). A drawn node's rotation is that R as XYZ Euler angles,
 * so the three file angles are R read back in ZYX order, and the seat is the node's position less the offset and the
 * height. The round trip is checked on every key (`turnErrorDeg`): a node whose R the three angles do not rebuild
 * refuses the bake.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { listSavedBoard } from '@/data/boardLoader';
import type { BoardIndexRecord } from 'virtual:board-index';
import { poseBottomToTopOffset } from '@/types/lykillBoard.pose';
import { sculptedBoardHeightOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.height';
import { welledLeastOf } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.reach';
import type { KeyNode } from '@/types/keyboardTypes';
import type { CommandOutcome } from './lykillApi.types';

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;
/** A rebuilt turn further than this from the drawn one is a node the three angles cannot hold, degrees: a thousandth of
 * a degree, a micron across a key; the decompositions' float noise is a few millionths. */
const TURN_TOL_DEG = 1e-3;

/** One drawn key as a stored pose: the file's six figures (`seat`, plate bottom, and the three angles in degrees), the
 * node as drawn, and how far the three angles' turn is from the node's. */
interface KeyPose {
  id: string;
  side: 'left' | 'right';
  isThumb: boolean;
  drawn: { position: [number, number, number]; rotationDeg: [number, number, number] };
  seat: { x: number; y: number; z: number; rotationDeg: number; tiltXDeg: number; tiltYDeg: number };
  turnErrorDeg: number;
}

/** The angle between two rotations, degrees. */
function angleBetween(a: THREE.Matrix4, b: THREE.Matrix4): number {
  const qa = new THREE.Quaternion().setFromRotationMatrix(a);
  const qb = new THREE.Quaternion().setFromRotationMatrix(b);
  return qa.angleTo(qb) * RAD2DEG;
}

/** `node` as a stored pose (see the header); `liftMm` the sculpted board height the draw added. */
function keyPoseOf(node: KeyNode, liftMm: number): KeyPose {
  const drawnTurn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(node.rotation[0], node.rotation[1], node.rotation[2], 'XYZ'));
  // R = Rz * Ry * Rx read back: ZYX order gives x = tiltX, y = tiltY, z = rotation.
  const e = new THREE.Euler().setFromRotationMatrix(drawnTurn, 'ZYX');
  const rotationDeg = e.z * RAD2DEG, tiltXDeg = e.x * RAD2DEG, tiltYDeg = e.y * RAD2DEG;
  const rebuilt = new THREE.Matrix4().makeRotationZ(rotationDeg * DEG2RAD)
    .multiply(new THREE.Matrix4().makeRotationY(tiltYDeg * DEG2RAD))
    .multiply(new THREE.Matrix4().makeRotationX(tiltXDeg * DEG2RAD));
  const [dx, dy, dz] = poseBottomToTopOffset(rotationDeg, tiltXDeg, tiltYDeg);
  return {
    id: node.keyId, side: node.side, isThumb: node.isThumb,
    drawn: { position: [...node.position], rotationDeg: [node.rotation[0] * RAD2DEG, node.rotation[1] * RAD2DEG, node.rotation[2] * RAD2DEG] },
    seat: { x: node.position[0] - dx, y: node.position[1] - dy, z: node.position[2] - dz - liftMm, rotationDeg, tiltXDeg, tiltYDeg },
    turnErrorDeg: angleBetween(drawnTurn, rebuilt),
  };
}

/** Every shown key as a stored pose, or why none: the board, the lift the draw added, and the keys. */
async function shownPoses(): Promise<{ boardId: string; liftMm: number; keys: KeyPose[] } | { error: string }> {
  const { readShownKeyPoses } = await import('@/components/viewport/SelectionGizmo');
  const shown = readShownKeyPoses();
  const board = useBoardStore.getState().activeBoard;
  if (!shown || !board) return { error: 'the viewport has drawn no board' };
  const liftMm = sculptedBoardHeightOf(useKeyboardStore.getState(), board, welledLeastOf(board.id));
  return { boardId: board.id, liftMm, keys: [...shown.leftNodes, ...shown.rightNodes].map((n) => keyPoseOf(n, liftMm)) };
}

export const BAKE_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  poses: async (args) => {
    if (args.length > 0) return { error: 'poses takes no arguments' };
    const read = await shownPoses();
    if ('error' in read) return { error: `poses: ${read.error}` };
    return { ok: true, boardId: read.boardId, liftMm: read.liftMm, count: read.keys.length, maxTurnErrorDeg: Math.max(0, ...read.keys.map((k) => k.turnErrorDeg)), keys: read.keys };
  },
  bake: async (args) => {
    if (args.length < 1 || args.length > 2) return { error: 'bake takes <new board id> [name]' };
    const read = await shownPoses();
    if ('error' in read) return { error: `bake: ${read.error}` };
    const off = read.keys.filter((k) => k.turnErrorDeg > TURN_TOL_DEG).map((k) => `${k.id} (${k.turnErrorDeg.toExponential(2)} deg)`);
    if (off.length) return { error: `bake: the three angles do not rebuild the drawn turn of ${off.join(', ')}` };
    const seats = read.keys.map((k) => ({ id: k.id, ...k.seat }));
    try {
      const res = await fetch('/api/lykill/bake', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: read.boardId, id: args[0], name: args[1], seats }),
      });
      const reply = JSON.parse(await res.text()) as CommandOutcome;
      if (!res.ok) return { error: `bake: ${String(reply.error ?? res.status)}` };
      // The new board joins the open page's list at once, so it loads without a reload.
      if (reply.listed) listSavedBoard(reply.listed as BoardIndexRecord);
      return { ...reply, liftMm: read.liftMm };
    } catch (err) {
      return { error: `bake: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};
