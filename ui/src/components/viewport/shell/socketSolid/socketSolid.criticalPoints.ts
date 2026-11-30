/**
 * socketSolid.criticalPoints.ts -- a switch socket's critical points: the 3D corners and collar loops
 * of its top and bottom plate level for MX and Choc switches with unit aspect scaling, the collar
 * loop reads, and the one Z datum the switch GLB, the socket GLB and the collar geometry share.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { KeycapProfile, KeyNode, SwitchType } from '@/types/keyboardTypes';
import { keySwitchSeatMm, resolveKeyPart, resolveKeySocket, type BoardSocketSelection } from '../../keyModels/keyModels.keyPart';
import { switchGeometrySpecOf, socketModelHeightMmOf } from '@/data/switchGeometry';
import { resolveSocketSeatAboveMm } from '@/data/socketVariants';
import {
  SocketCollarDimensions,
  SocketCriticalPoints3D,
  CANONICAL_PLATE_TOP_Z,
} from './socketSolid.types';

/**
 * Resolves the outer collar dimensions of a socket using authoritative manufacturer registry specs.
 */
function socketCollarDimensions(
  switchType: SwitchType,
  aspect: number = 1.0
): SocketCollarDimensions {
  const spec = switchGeometrySpecOf(switchType);

  // Use the physical outer body dimension of the socket 3D model asset when available.
  // This places topCollar corners at the actual visible edge of the GLB model in the viewport.
  // The switch housing's flange (`flangeWidthXMm`) where the family's record carries no socket collar.
  const baseCollarW = spec.socketCollarOuterWidthMm || spec.flangeWidthXMm;
  const baseCollarL = spec.socketCollarOuterLengthMm || spec.flangeLengthYMm;

  // Adjust for non-1U aspect ratios (e.g. 1.25U, 1.5U, 2U)
  const effAspect = aspect > 0 ? aspect : 1.0;
  const collarWidth = baseCollarW * Math.max(1, effAspect);
  const collarLength = baseCollarL * Math.max(1, 1 / effAspect);

  return { collarWidth, collarLength };
}

/** The switch `node`'s collar is drawn for and, when the board's profile is given, the cap it wears. */
function keySwitchCapOf(
  node: KeyNode, board: BoardSocketSelection & { keycapProfile?: KeycapProfile },
): { switchType: SwitchType; keycapProfile?: KeycapProfile } {
  if (board.keycapProfile === undefined) {
    const held = resolveKeySocket(node, board);
    return { switchType: held.kind === 'switch' ? held.switchType : board.switchType };
  }
  const part = resolveKeyPart(node, { ...board, keycapProfile: board.keycapProfile });
  return part.kind === 'switch'
    ? { switchType: part.switchType, keycapProfile: part.keycapProfile }
    : { switchType: board.switchType, keycapProfile: board.keycapProfile };
}

/**
 * Computes rectangular 2D outer collar perimeter profile coordinates.
 * Generates an evenly spaced subdivided polygon strictly ordered Counter-Clockwise (CCW).
 */
export function getRectangularCollarProfile(
  width: number,
  height: number,
  resolution: number
): [number, number][] {
  const hw = width / 2;
  const hl = height / 2;
  const n = Math.max(1, Math.floor(resolution / 4));
  const pts: [number, number][] = [];
  // Bottom side: y = -hl, x from -hw to +hw
  for (let i = 0; i < n; i++) pts.push([-hw + (i / n) * (2 * hw), -hl]);
  // Right side: x = +hw, y from -hl to +hl
  for (let i = 0; i < n; i++) pts.push([hw, -hl + (i / n) * (2 * hl)]);
  // Top side: y = +hl, x from +hw to -hw
  for (let i = 0; i < n; i++) pts.push([hw - (i / n) * (2 * hw), hl]);
  // Left side: x = -hw, y from +hl to -hl
  for (let i = 0; i < n; i++) pts.push([-hw, hl - (i / n) * (2 * hl)]);
  return pts;
}

/**
 * A key's frame from its `position` and `rotation` (a `KeyNode`'s): its translation, then its
 * turn (Euler XYZ). For flat planar keys (rx = ry = 0 AND kz = 0), the plate elevation datum is entirely governed by
 * plateZOffset (socketMountZ), so kz should not add an extra parasitic Z offset. For 3D sculpted/curved keys, or an
 * unrotated key that is genuinely elevated (a Prebuilt board's stored pose can be unrotated but non-zero in z, e.g.
 * dactyl-manuform-4x6 `L_M1C0`/`R_M6C5`), kz and full 6-DOF orientation are applied. Requiring both zero tilt AND zero
 * kz -- rather than tilt alone -- keeps a zero-tilt key with real height on its own datum instead of snapping it to the
 * shared plate Z.
 */
function keyFrameOf(
  [kx, ky, kz]: readonly [number, number, number], [rx, ry, rz]: readonly [number, number, number],
): { isFlatKey: boolean; euler: THREE.Euler; worldMatrix: THREE.Matrix4 } {
  const isFlatKey = Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4 && Math.abs(kz) < 1e-4;
  const euler = new THREE.Euler(rx, ry, rz, 'XYZ');
  const worldMatrix = new THREE.Matrix4().makeTranslation(kx, ky, isFlatKey ? 0 : kz)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(euler));
  return { isFlatKey, euler, worldMatrix };
}

/**
 * Computes the 3D top and bottom critical corner points and authentic collar loops for a switch socket.
 *
 * Points layout convention:
 * 0: bottom-left (-X, -Y)
 * 1: bottom-right (+X, -Y)
 * 2: top-right (+X, +Y)
 * 3: top-left (-X, +Y)
 *
 * Canonical vertical stackup datums, in the socket's frame (`worldMatrix`: the key's frame, the switch's, lowered by the
 * socket's seat, `switchSeatMm`):
 * Z_plate_top = plateZOffset (the socket's top face, the plate's top; the switch's base `switchSeatMm` over it)
 * Z_collar_bottom = Z_plate_top - sleeveDepth
 *
 * The collar is the key's own switch's (`resolveKeySocket` against the board-wide `board`; a rotary key keeps the
 * board's switch, its own socket asset redrawn over it by `withKeySocketAsset`). Given the board's keycap profile, the
 * record also carries the cap the key wears (`resolveKeyPart`; a rotary key the board's): the sculpted plate's lean and
 * web clip read it. The flat engine reads no cap and gives none.
 */
export function computeSocketCriticalPoints(
  node: KeyNode,
  board: BoardSocketSelection & { keycapProfile?: KeycapProfile },
  plateZOffset: number = CANONICAL_PLATE_TOP_Z,
  resolution: number = 16
): SocketCriticalPoints3D {
  const { switchType, keycapProfile } = keySwitchCapOf(node, board);
  const aspect = node.unitWidth || 1.0;
  const dims = socketCollarDimensions(switchType, aspect);
  const halfColW = dims.collarWidth / 2;
  const halfColL = dims.collarLength / 2;

  const [kx, ky] = node.position;
  const { isFlatKey, euler, worldMatrix: keyMatrix } = keyFrameOf(node.position, node.rotation);
  // THE SEAT: the key's frame is the switch's; its socket's frame stands the socket's seat under it along the key's
  // own z (`keySwitchSeatMm`: the MX inset's top face 1 mm over the switch's base, its shoulder in the recess).
  const switchSeatMm = keySwitchSeatMm(resolveKeySocket(node, board));
  const worldMatrix = keyMatrix.multiply(new THREE.Matrix4().makeTranslation(0, 0, -switchSeatMm));

  // The collar's top is the socket's top face (zTop = plateZOffset = socketMountZ in the socket's frame); its bottom
  // is the switch standard's plate-to-PCB gap under it (`socketModelHeightMmOf` with no socket).
  const zTop = plateZOffset;
  const zBot = zTop - socketModelHeightMmOf(undefined, switchType);

  const transformPoint = (x: number, y: number, z: number): THREE.Vector3 => {
    return new THREE.Vector3(x, y, z).applyMatrix4(worldMatrix);
  };

  const topCollar: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] = [
    transformPoint(-halfColW, -halfColL, zTop),
    transformPoint(halfColW, -halfColL, zTop),
    transformPoint(halfColW, halfColL, zTop),
    transformPoint(-halfColW, halfColL, zTop),
  ];

  const botCollar: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] = [
    transformPoint(-halfColW, -halfColL, zBot),
    transformPoint(halfColW, -halfColL, zBot),
    transformPoint(halfColW, halfColL, zBot),
    transformPoint(-halfColW, halfColL, zBot),
  ];

  // Rectangular collar boundary loops
  const collar2D = getRectangularCollarProfile(dims.collarWidth, dims.collarLength, resolution);
  const topCollarLoop = collar2D.map(([x, y]) => transformPoint(x, y, zTop));
  const botCollarLoop = collar2D.map(([x, y]) => transformPoint(x, y, zBot));

  return {
    keyId: node.keyId,
    isThumb: Boolean(node.isThumb),
    worldPosition: isFlatKey ? new THREE.Vector3(kx, ky, zTop - switchSeatMm) : new THREE.Vector3().setFromMatrixPosition(worldMatrix),
    worldRotation: euler,
    worldMatrix,
    switchSeatMm,
    topCollar,
    botCollar,
    topCollarLoop,
    botCollarLoop,
    switchType,
    ...(keycapProfile ? { keycapProfile } : {}),
    unitWidth: node.unitWidth,
    unitHeight: node.unitHeight,
    ...(node.handTent ? { handTent: node.handTent } : {}),
    ...(node.matrixCell ? { matrixCell: node.matrixCell } : {}),
    ...(node.kind ? { kind: node.kind } : {}),
    ...(node.part ? { part: node.part } : {}),
    ...(node.socket ? { socket: node.socket } : {}),
  };
}

/** The frame of the switch a socket holds: the socket's frame (`worldMatrix`, its top face at z 0) raised by the
 * socket's seat (`switchSeatMm`), the switch's base at z 0. The cap's swept box and the switch's envelope are read in it. */
export function switchFrameOf(socket: Pick<SocketCriticalPoints3D, 'worldMatrix' | 'switchSeatMm'>): THREE.Matrix4 {
  const seat = socket.switchSeatMm ?? 0;
  return seat === 0 ? socket.worldMatrix : socket.worldMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, seat));
}

/**
 * Extracts the top collar perimeter loop as an array of 3D Vector3 points.
 */
export function extractSocketCollarLoop(socket3D: SocketCriticalPoints3D): THREE.Vector3[] {
  return (socket3D.topCollarLoop && socket3D.topCollarLoop.length >= 4)
    ? socket3D.topCollarLoop
    : [...socket3D.topCollar];
}

/**
 * The single canonical Z datum shared by the switch GLB, the socket GLB, and the faceplate's
 * per-key collar geometry -- the local Z offset
 * along a key node's own normal, on top of `node.position`/`node.rotation`, at which all three
 * are placed:
 *
 * - The switch GLB (keyModels.switchAndKeycap.tsx `switchZOffset`): its GLB origin (Z=0) is the
 *   plate-seating-flange datum.
 * - The socket GLB (same file, same offset, less the socket's seat, `keySwitchSeatMm`): its GLB origin (Z=0) is its
 *   collar-top face (its accessor bounds run from Z 0 down).
 * - The flat engine's sockets (`computeSocketCriticalPoints`'s `plateZOffset` param above, fed from
 *   `useEnclosureGeometries.perimeter.hook.ts`'s `switchBaseZ`): each collar top (`zTop`) stands its socket's seat
 *   under this value. The flat plate's own top is the board socket's (`resolvePlateTopDatumZ`).
 *
 * In Custom Flat / Sculpted mode this is 0 -- the switch flange and socket collar top both sit at
 * the key node's own local Z=0, no PCB-thickness or plate-delta term involved. In PCB
 * mode it is the switch's `glbModelOriginOffsetZMm` (the switch is raised off the PCB top surface
 * by that amount). `plateZDeltaMm` is the user's "Plate Z Offset" slider
 * (`SwitchPlateSubtab.tsx`) -- always additive on top, per its own info text ("fine-tunes ...
 * relative to the board-derived canonical height").
 *
 * Every call site above calls this one function rather than re-deriving the formula, so they never
 * drift apart.
 */
export function resolveSwitchSocketSharedDatumZ(
  useStandardPcb: boolean,
  switchType: SwitchType,
  plateZDeltaMm: number = 0
): number {
  const switchZOffset = useStandardPcb
    ? switchGeometrySpecOf(switchType).glbModelOriginOffsetZMm
    : 0.0;
  return switchZOffset + plateZDeltaMm;
}

/**
 * THE FLAT PLATE'S TOP, the board socket's top face: the switch's base (`resolveSwitchSocketSharedDatumZ`, where the
 * sockets are made from their keys and the cap rules stand) less the board socket's seat (`resolveSocketSeatAboveMm`:
 * on the MX inset 1 mm over the switch's base). The slab, the rim, the walls, the fasteners and the gizmos' plate top
 * read this; a key's own socket stands at its own top (`socketTopFrameOf`), and one off this plane is named
 * (`flatPlate.build.ts`).
 */
export function resolvePlateTopDatumZ(
  useStandardPcb: boolean,
  switchType: SwitchType,
  socketVariant: string | null | undefined,
  plateZDeltaMm: number = 0,
): number {
  return resolveSwitchSocketSharedDatumZ(useStandardPcb, switchType, plateZDeltaMm) - resolveSocketSeatAboveMm(socketVariant);
}

/**
 * A socket's frame at its own top face: `worldMatrix` raised by the datum its record was made at
 * (`computeSocketCriticalPoints`'s `plateZOffset`, read back off its top corners, never re-derived). The sculpted
 * records' datum is 0 (`worldMatrix` itself); a flat record's is the switch's base, so this frame stands at the socket's
 * own top face, the seat under the switch's base.
 */
export function socketTopFrameOf(socket: Pick<SocketCriticalPoints3D, 'worldMatrix' | 'topCollar'>): THREE.Matrix4 {
  const zTop = socket.topCollar[0].clone().applyMatrix4(new THREE.Matrix4().copy(socket.worldMatrix).invert()).z;
  return Math.abs(zTop) < 1e-9 ? socket.worldMatrix : socket.worldMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, zTop));
}
