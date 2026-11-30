/**
 * The user's own key move (`keyOverrides`), laid over a key's placed pose as the last step of both
 * key node paths (the generator's and the stored pose's).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode } from '@/types/keyboardTypes';
import { adjustPose } from './fingerColumnKinematics.thumbAssembly';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';

/**
 * The user's own move on a key (`keyOverrides`), laid over its placed pose as the last
 * step, the way `applyThumbUserAdjustments` lays a thumb switch's delta: translation in the half
 * frame, rotation `turn * home` about the key's own centre (the gizmo reads a drag as
 * `end * start^-1` in the half frame). No solver sees it: the well, the column clearance walk and the
 * thumb clearance all place the authored key, so the move lands exactly and moves no other key. A
 * key with no move is returned untouched.
 */
export function applyKeyOverride(node: KeyNode, ov: KeyOverride | undefined): KeyNode {
  if (!ov) return node;
  const d = {
    offsetX: ov.offsetX || 0, offsetY: ov.offsetY || 0, offsetZ: ov.offsetZ || 0,
    rotX: ov.rotX || 0, rotY: ov.rotY || 0, rotZ: ov.rotZ || 0,
  };
  if (!d.rotX && !d.rotY && !d.rotZ) {
    if (!d.offsetX && !d.offsetY && !d.offsetZ) return node;
    const [x, y, z] = node.position;
    return { ...node, position: [x + d.offsetX, y + d.offsetY, z + d.offsetZ] };
  }
  return { ...node, ...adjustPose(node, d, node.position) };
}
