/**
 * selectionActions.mirrorPair -- THE key-pairing rule: which key on the other half is a key's twin. Every mirror of a
 * key (a Both-halves move, a reset or a part on the twin, a mirrored add) asks it. It reads the
 * board's own key positions (the generated slots, not the moved keys), so a pair survives the user's edits.
 *
 * Pure: no store. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from '@/types/lykillBoard';
import { SWITCH_PITCH_MM } from '@/data/keyPitch';

/** A key and the key it pairs with sit within this of each other's mirror image, mm: half a key pitch. */
const MIRROR_PAIR_MAX_MM = SWITCH_PITCH_MM.MX.x / 2;

/** The nearest key on the half opposite `from` (distance in the mirrored frame) that `accepts`, within the pairing cap. */
function nearestAcross(
  from: LykillSwitch, keys: readonly LykillSwitch[], accepts: (k: LykillSwitch) => boolean,
): LykillSwitch | null {
  const other = from.side === 'right' ? 'left' : 'right';
  let best: LykillSwitch | null = null;
  let bestMm = MIRROR_PAIR_MAX_MM;
  for (const k of keys) {
    if (k.side !== other || !accepts(k)) continue;
    const mm = Math.hypot(k.x + from.x, k.y - from.y);
    if (mm <= bestMm) { best = k; bestMm = mm; }
  }
  return best;
}

/**
 * The key on the other half that is `keyId`'s twin: the two are each other's nearest key across the
 * mirror, of the same kind (thumb or finger; with `thumbOnly` the twin must be a thumb key). The pairing
 * reads the board file's home positions and holds a pair to half a key pitch, not to a tight tolerance,
 * so a board whose halves differ by a millimetre or two (a thumb row a millimetre off) still pairs, and
 * a key with no counterpart (a deleted twin, a one-sided key) pairs with nothing instead of its neighbour.
 */
export function mirrorPartnerOf(
  keyId: string, keys: readonly LykillSwitch[], options: { thumbOnly?: boolean } = {},
): LykillSwitch | null {
  const key = keys.find((k) => k.id === keyId);
  if (!key) return null;
  const sameKind = (a: LykillSwitch, b: LykillSwitch) => (options.thumbOnly ? Boolean(b.isThumb) : Boolean(a.isThumb) === Boolean(b.isThumb));
  const twin = nearestAcross(key, keys, (k) => sameKind(key, k));
  return twin && nearestAcross(twin, keys, (k) => sameKind(twin, k) && (!options.thumbOnly || Boolean(key.isThumb)))?.id === key.id ? twin : null;
}
