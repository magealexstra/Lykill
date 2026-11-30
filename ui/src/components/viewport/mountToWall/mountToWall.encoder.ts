/**
 * mountToWall.encoder.ts -- a PCB board's encoder records in the app. An encoder record is a socket in the faceplate,
 * like any key's: the record's place and turn make a socket-only key node (`encoderNodeOf`: no cap, no legend, the
 * rotary part and its PCB socket named), which the flat engine takes in its socket list next to the board's keys
 * (`useEnclosureGeometries.keySockets.ts`: the socket GLB, its band, the cut) and the viewport draws the socket of
 * (`KeyboardCanvas.partNode.tsx`). The socket's bottom face stands `ENCODER_SOCKET_OVER_PCB_MM` over the PCB's top.
 * Which records carry an encoder is `mountToWall.mcuBayFit.ts`'s (`encoderPosesOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { encoderPosesOf, type EncoderPose } from './mountToWall.mcuBayFit';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { KeyNode } from '@/types/keyboardTypes';

const NO_POSES: EncoderPose[] = [];
const NO_NODES: KeyNode[] = [];

/** How far an encoder's PCB socket stands off the PCB: its bottom face this far over the PCB's top, mm (the socket's
 * `info.md`: "stands 1.0 mm off the PCB face"). */
const ENCODER_SOCKET_OVER_PCB_MM = 1.0;

/** The datum height the half's keys stand on (their nodes' z, the PCB's top in PCB mode): the datum an encoder's socket
 * takes, as a key's does. */
export const keyDatumZ = (keys: readonly KeyNode[]): number => keys[0]?.position[2] ?? 0;

/** Where an encoder's socket origin (its top face, the plate's top) stands above the datum: its bottom face
 * `ENCODER_SOCKET_OVER_PCB_MM` over the PCB's top, so the origin is that and the socket's depth over it. */
export const encoderSocketSeatMm = (pose: EncoderPose): number => ENCODER_SOCKET_OVER_PCB_MM + pose.socket.depthBelowPlateTopMm;

/** The socket-only key node of an encoder: at the record's place and turn, on the datum the half's keys stand on
 * (`keyDatumZ`) raised so its socket's origin stands at its seat (`encoderSocketSeatMm`) rather than at the keys' own
 * socket datum `switchBaseZ` (the one the sockets are made at, `computeSocketCriticalPoints`), holding the rotary part
 * in the socket the record's pose names. */
export function encoderNodeOf(pose: EncoderPose, side: 'left' | 'right', datumZ: number, switchBaseZ: number): KeyNode {
  return {
    keyId: pose.record.id,
    position: [pose.x, pose.y, datumZ + encoderSocketSeatMm(pose) - switchBaseZ],
    rotation: [0, 0, pose.rotationRad],
    label: '',
    isThumb: false,
    side,
    unitWidth: 1,
    unitHeight: 1,
    kind: 'encoder',
    part: pose.part as KeyNode['part'],
    socket: pose.socket.id,
  };
}

/** The encoders `side`'s half of the open PCB board carries, from the file's records and the project's pick. Empty off a PCB
 * board. */
export function usePcbEncoderPoses(side: 'left' | 'right'): EncoderPose[] {
  const board = useBoardStore((s) => s.activeBoard);
  const encoderType = useKeyboardStore((s) => s.encoderType);
  const encoderSocket = useKeyboardStore((s) => s.encoderSocket);
  const placement = useKeyboardStore((s) => s.encoderPlacement);
  return useMemo(() => {
    if (!board) return NO_POSES;
    const body = board.topology.bodies.includes(side) ? side : 'center';
    const poses = encoderPosesOf(board, body, encoderType, placement, encoderSocket);
    return poses.length > 0 ? poses : NO_POSES;
  }, [board, encoderType, encoderSocket, placement, side]);
}

/** The encoders' socket-only key nodes of `side`'s half, on the datum of its keys `keys` (see `encoderNodeOf`). */
export function usePcbEncoderNodes(side: 'left' | 'right', keys: readonly KeyNode[], switchBaseZ: number): KeyNode[] {
  const poses = usePcbEncoderPoses(side);
  const datumZ = keyDatumZ(keys);
  return useMemo(() => (poses.length > 0 ? poses.map((pose) => encoderNodeOf(pose, side, datumZ, switchBaseZ)) : NO_NODES), [poses, side, datumZ, switchBaseZ]);
}
