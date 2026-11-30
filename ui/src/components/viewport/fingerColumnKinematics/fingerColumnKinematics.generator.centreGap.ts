/**
 * The centre gap of a one-body board's two hands. Each hand is posed on its own from its pointer home, which
 * re-spaces its columns and drops the file's spacing at the centre line, so the two hands' inner keys can run into
 * each other. After it is posed, each hand is moved rigidly outward by as far as its innermost posed point
 * came toward the centre line past its innermost point in the file: the gap the file asks holds by construction.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeyNode } from '@/stores/keyboardStore';
import type { LykillSwitch } from '@/types/lykillBoard';

/**
 * `nodes` (one posed hand) moved outward along x, away from the centre line (x = 0 of the body's frame), by how far
 * the hand's innermost posed key stands nearer the centre line than its innermost key in the file (`fileSeats`, the
 * same keys). Fingers and thumbs move as one piece. Nothing moves when no key came inward.
 */
export function holdingCentreGap(nodes: readonly KeyNode[], fileSeats: ReadonlyMap<string, LykillSwitch>): KeyNode[] {
  const pairs = nodes.flatMap((n) => {
    const seat = fileSeats.get(n.keyId);
    return seat ? [{ posedX: n.position[0], fileX: seat.x }] : [];
  });
  if (pairs.length === 0) return [...nodes];
  // The hand's side of the centre line, from where the file puts its keys: outward is away from x = 0.
  const outward = pairs.reduce((sum, p) => sum + p.fileX, 0) < 0 ? -1 : 1;
  const innermost = (xs: number[]): number => Math.min(...xs.map((x) => x * outward));
  const inward = innermost(pairs.map((p) => p.fileX)) - innermost(pairs.map((p) => p.posedX));
  if (inward <= 0) return [...nodes];
  return nodes.map((n) => ({ ...n, position: [n.position[0] + outward * inward, n.position[1], n.position[2]] }));
}
