// lykillBoard.textures.ts
// The board file's `textures` block: the texture each piece of the board wears when it is opened.

import type { TextureId } from './keyboardTypes.texture';

/**
 * What the board wears when it is opened, one optional texture per piece (`TEXTURES` in `keyboardTypes.texture.ts` is the
 * one list). A piece the block does not name wears the app's default (`initialKeyboardState.ts`: the plate FR4 Black, the
 * case Slate Nylon, the baseplate Frosted Acrylic, the wrist rest Walnut Wood, the tenting wedge following the case).
 * The block is state, never a log: the header's Save writes the pieces that differ from the default, as they stand, and
 * takes the block out when none differs. A file without it opens every piece at its default.
 */
export interface LykillTextures {
  case?: TextureId;
  plate?: TextureId;
  baseplate?: TextureId;
  wristRest?: TextureId;
  tentingWedge?: TextureId;
}

/** The block's keys, in the order the store's texture fields are listed (`keyboardStore.textures.ts`). */
export const LYKILL_TEXTURE_KEYS = ['case', 'plate', 'baseplate', 'wristRest', 'tentingWedge'] as const satisfies ReadonlyArray<keyof LykillTextures>;
