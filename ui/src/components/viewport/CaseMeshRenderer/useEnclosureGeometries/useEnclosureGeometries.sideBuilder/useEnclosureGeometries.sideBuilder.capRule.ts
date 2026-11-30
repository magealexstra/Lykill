/**
 * useEnclosureGeometries.sideBuilder.capRule.ts -- THE CAP RULE of a flat half, read at the walls step: a keycap
 * never strikes the case, by construction. The plate is level and every body the case
 * builds beside it stands at or under it: the rim is flush with the plate's top, the head pads hang from its underside
 * and the bolsters stand against the wall, which tops at that underside. So the highest point the case reaches is the
 * highest of those three, and a key's swept cap box (`capBoxFloorZ`: the skirt at full press, less the buffer) clears
 * it when its floor is over that point. One comparison per key; no boolean, no solid.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode, KeycapProfile, SwitchType } from '@/types/keyboardTypes';
import { socketTopFrameOf, switchFrameOf, type SocketCriticalPoints3D } from '../../../shell/socketSolid';
import { capBoxFloorZ } from '../../../shell/shellChecks';
import { resolveKeyPart } from '../../../keyModels/keyModels.keyPart';

/** One key's swept cap box floor in the half's frame, mm (z up). */
export interface KeyCapFloor {
  keyId: string;
  floorZ: number;
}

/** A key whose cap box reaches into the case, and by how much. */
export interface CapRuleStrike {
  keyId: string;
  depthMm: number;
}

/** The tops of what the case builds beside the plate, mm (the half's frame). */
export interface CaseTops {
  /** The plate's rim: flush with the plate's top. */
  rimZ: number;
  /** The head pads under the screws, hanging from the plate's underside; none: `-Infinity`. */
  padZ: number;
  /** The bolsters against the wall, which tops at the plate's underside. */
  bolsterZ: number;
}

/** Each key's cap box floor: its own switch's (`resolveKeyPart`), over the switch's base at the key (its socket's top,
 * `socketTopFrameOf`, raised by its seat, `switchFrameOf`); a key holding no cap (a rotary part) has none. */
export function keyCapFloorsOf(
  sockets: readonly SocketCriticalPoints3D[], nodes: readonly KeyNode[],
  board: { switchType: SwitchType; socketVariant: string; keycapProfile: KeycapProfile },
): KeyCapFloor[] {
  const nodeOf = new Map(nodes.map((node) => [node.keyId, node]));
  return sockets.flatMap((socket) => {
    const node = nodeOf.get(socket.keyId);
    const part = node ? resolveKeyPart(node, board) : null;
    if (!part || part.kind !== 'switch') return [];
    const switchBase = switchFrameOf({ worldMatrix: socketTopFrameOf(socket), switchSeatMm: socket.switchSeatMm });
    return [{ keyId: socket.keyId, floorZ: switchBase.elements[14] + capBoxFloorZ(part.switchType) }];
  });
}

/** The keys whose cap box floor is not over the highest of the case's tops. */
export function capRuleStrikes(floors: readonly KeyCapFloor[] | null | undefined, tops: CaseTops): CapRuleStrike[] {
  const caseTopZ = Math.max(tops.rimZ, tops.padZ, tops.bolsterZ);
  return (floors ?? []).filter((f) => f.floorZ <= caseTopZ).map((f) => ({ keyId: f.keyId, depthMm: caseTopZ - f.floorZ }));
}
