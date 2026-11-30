/**
 * A thumb cluster hand as it is written to a file: every number to a millionth (the files' precision, no negative
 * zero) and the primary exactly at the identity pose. Plain numbers on `ThumbClusterHand`; nothing is changed in
 * place.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ThumbClusterHand } from '@/types/thumbCluster';

/** Millimetres and degrees to a millionth, with no negative zero. */
const round6 = (v: number): number => Math.round(v * 1e6) / 1e6 + 0;

/** The hand as it is written to a file: numbers to a millionth, the primary exactly at the identity pose, each lean
 * field (`leanXDeg`, `leanYDeg`, `leanZDeg`) written only where it turns. */
export function tidyThumbClusterHand(hand: ThumbClusterHand): ThumbClusterHand {
  const lean = ([['leanXDeg', hand.leanXDeg], ['leanYDeg', hand.leanYDeg], ['leanZDeg', hand.leanZDeg]] as const)
    .flatMap(([field, deg]) => { const v = round6(deg ?? 0); return v === 0 ? [] : [[field, v] as const]; });
  return {
    primaryKeyId: hand.primaryKeyId,
    ...Object.fromEntries(lean),
    keys: hand.keys.map((k) => (k.keyId === hand.primaryKeyId
      ? { ...k, position: [0, 0, 0], rotationDeg: 0, tiltXDeg: 0, tiltYDeg: 0 }
      : {
        ...k,
        position: [round6(k.position[0]), round6(k.position[1]), round6(k.position[2])],
        rotationDeg: round6(k.rotationDeg),
        tiltXDeg: round6(k.tiltXDeg),
        tiltYDeg: round6(k.tiltYDeg),
      })),
  };
}
