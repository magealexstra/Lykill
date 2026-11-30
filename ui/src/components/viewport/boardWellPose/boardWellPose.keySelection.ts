/**
 * boardWellPose.keySelection.ts -- a key's own keep-out selection, read off its part (`keyModels.keyPart.ts`). Kept
 * beside the body (`boardWellPose.bodies.ts`) so the body itself reads no part catalog.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { resolveKeySwitchCap, type KeyPartFields } from '../keyModels/keyModels.keyPart';
import type { KeepOutSelection } from './boardWellPose.bodies';

/**
 * A key's own keep-out selection: its box is its own switch and cap (`resolveKeySwitchCap`,
 * `keyModels.keyPart.ts`), over the board's `selection`; a key naming no part with a profile of its own wears that
 * cap on the board's switch. `selection` itself where the key's are the board's, and for a rotary key (the registry
 * holds no rotary part's box; it keeps the board switch's).
 */
export function keepOutSelectionOfKey(key: KeyPartFields, selection: KeepOutSelection): KeepOutSelection {
  const own = resolveKeySwitchCap(key, selection);
  if (!own || (own.switchType === selection.switchType && own.keycapProfile === selection.keycapProfile)) return selection;
  return { ...selection, ...own };
}
