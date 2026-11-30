/**
 * How far a key's switch axis leans from the desk's up, and the limit past which a key may not build (the faceplate
 * holds a switch from above). One angle and one limit, read by the plus (a new key that would lean past it is not
 * offered, `AdjacencyOverlay.freeDirections.ts`) and by the collisions bar (a key already on the board past it is an
 * amber line naming it, `keyLeanFailures`). Both read the pose; nothing is built. The bar's line blocks nothing: a case
 * that builds sound at that lean exports, and one that does not is stopped by its own failure, the line saying why.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { Euler, Vector3 } from 'three';
import type { KeyNode } from '@/types/keyboardTypes';
import { deskTurnOf, turnedBy } from '../enclosure/tentBody/tentBody.build';
import { halfName } from './halfName';
import type { CaseFailure } from './types';

/** THE LEAN LIMIT, degrees: a key whose switch axis leans this far or more from the desk's up may not build. */
export const LEAN_LIMIT_DEG = 86;

/**
 * How far `node`'s switch axis leans from the desk's up, degrees: its axis (its frame's Z) in the half's frame, turned
 * as the half stands on the desk (`deskTurnOf`, the tent and tilt the half is turned by), against the world's Z. The
 * welled tent and tilt are in the node's own pose. The lean is never read from one Euler angle.
 */
export function leanFromDeskDeg(node: KeyNode, half: 'left' | 'right', tentDeg: number, tiltDeg: number): number {
  const axis = new Vector3(0, 0, 1).applyEuler(new Euler(node.rotation[0], node.rotation[1], node.rotation[2], 'XYZ'));
  const [, , up] = turnedBy(deskTurnOf(half, tentDeg, tiltDeg), [axis.x, axis.y, axis.z]);
  return (Math.acos(Math.min(1, Math.max(-1, up))) * 180) / Math.PI;
}

/** The bar's lines for the keys of a half already past the lean limit: one amber line a key, naming it and its lean,
 * the key lit. */
export function keyLeanFailures(
  side: 'left' | 'right', nodes: readonly KeyNode[], tentDeg: number, tiltDeg: number,
): CaseFailure[] {
  const failures: CaseFailure[] = [];
  for (const node of nodes) {
    const lean = leanFromDeskDeg(node, side, tentDeg, tiltDeg);
    if (lean < LEAN_LIMIT_DEG) continue;
    failures.push({
      kind: 'key_past_lean',
      message: `${halfName(side)}: ${node.keyId} leans ${Math.round(lean)} degrees from the desk, past ${LEAN_LIMIT_DEG}; if the case fails, this key is the first place to look`,
      keyIds: [node.keyId],
    });
  }
  return failures;
}
