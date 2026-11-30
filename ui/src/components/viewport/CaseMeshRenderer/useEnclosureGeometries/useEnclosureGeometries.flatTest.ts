/**
 * useEnclosureGeometries.flatTest -- the flat plate's plane test: a flat board's keys all lie on one plane parallel to
 * the datum. The test never routes a half to an engine (the user's mode does that, `useEnclosureGeometries.halfEngine.ts`);
 * it is the reading of the plate's refusal: a key off the plane fails the plate build and the bar names it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { KeyNode } from '@/types/keyboardTypes';

/**
 * A key sits on the plane when it is within these of the first key's Z and of zero pitch and roll.
 * Rotations are KeyNode Euler angles in radians (renderer contract Section 5).
 */
const COPLANAR_Z_TOLERANCE_MM = 0.25;
const COPLANAR_PITCH_TOLERANCE_RAD = 0.02;
const COPLANAR_ROLL_TOLERANCE_RAD = 0.02;

const RAD_TO_DEG = 180 / Math.PI;

/** Why the flat plate cannot be built, and the keys the message names (the bar's line links and lights them). */
export interface PlaneRefusal {
  message: string;
  keyIds: string[];
}

/** One key's reading against the plane, with its axis, amount and tolerance, and the key it names besides itself (the
 * one it is read against, for a height); null when it sits on the plane. */
function readingOf(node: KeyNode, first: KeyNode): { text: string; against: string | null } | null {
  const dz = node.position[2] - first.position[2];
  const pitch = node.rotation[0];
  const roll = node.rotation[1];
  if (!(Math.abs(dz) < COPLANAR_Z_TOLERANCE_MM)) {
    return { text: `z ${dz.toFixed(2)} mm against ${first.keyId} (tolerance ${COPLANAR_Z_TOLERANCE_MM.toFixed(2)} mm)`, against: first.keyId };
  }
  if (!(Math.abs(pitch) < COPLANAR_PITCH_TOLERANCE_RAD)) {
    return { text: `pitch ${(pitch * RAD_TO_DEG).toFixed(2)} deg (tolerance ${(COPLANAR_PITCH_TOLERANCE_RAD * RAD_TO_DEG).toFixed(2)} deg)`, against: null };
  }
  if (!(Math.abs(roll) < COPLANAR_ROLL_TOLERANCE_RAD)) {
    return { text: `roll ${(roll * RAD_TO_DEG).toFixed(2)} deg (tolerance ${(COPLANAR_ROLL_TOLERANCE_RAD * RAD_TO_DEG).toFixed(2)} deg)`, against: null };
  }
  return null;
}

/**
 * Why the flat plate cannot be built from these evaluated key nodes: the first key (in node order) that is off the first
 * key's Z by the tolerance or more, or tilted past a tolerance, with its axis and amount, and how many more keys are off;
 * null when every key sits on the plane. An empty half passes. `keyIds` are the keys the message names: the key that is
 * off and, for a height, the key it is read against.
 */
export function flatPlaneRefusal(nodes: KeyNode[]): PlaneRefusal | null {
  if (nodes.length === 0) return null;
  let first: { keyId: string; reading: { text: string; against: string | null } } | null = null;
  let failingCount = 0;
  for (const node of nodes) {
    const reading = readingOf(node, nodes[0]);
    if (reading === null) continue;
    failingCount += 1;
    if (first === null) first = { keyId: node.keyId, reading };
  }
  if (first === null) return null;
  const more = failingCount > 1 ? `, and ${failingCount - 1} more keys` : '';
  return {
    message: `${first.keyId} is off the board's plane: ${first.reading.text}${more}`,
    keyIds: first.reading.against === null ? [first.keyId] : [first.keyId, first.reading.against],
  };
}
