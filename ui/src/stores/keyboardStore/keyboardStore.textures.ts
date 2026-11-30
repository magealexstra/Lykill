/**
 * The textures a board is opened and saved with. The five texture fields (`caseMaterial`, `plateMaterial`,
 * `baseplateMaterial`, `wristRestMaterial`, `tentingWedgeTexture`) are project fields; a board open puts them back at the
 * app's defaults (`initialKeyboardState.ts`) and then lays the board file's `textures` block on them (`LykillTextures`), so a
 * board wears what it was saved with and nothing of the board opened before it. The header's Save writes the pieces that
 * differ from the default back into the file.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillTextures } from '@/types/lykillBoard.textures';
import { INITIAL_KEYBOARD_STATE } from '../initialKeyboardState';
import type { KeyboardState } from './types';

/** The store fields that hold a piece's texture. */
type TextureFields = Pick<KeyboardState, 'caseMaterial' | 'plateMaterial' | 'baseplateMaterial' | 'wristRestMaterial' | 'tentingWedgeTexture'>;

const DEFAULT_TEXTURES: TextureFields = {
  caseMaterial: INITIAL_KEYBOARD_STATE.caseMaterial,
  plateMaterial: INITIAL_KEYBOARD_STATE.plateMaterial,
  baseplateMaterial: INITIAL_KEYBOARD_STATE.baseplateMaterial,
  wristRestMaterial: INITIAL_KEYBOARD_STATE.wristRestMaterial,
  tentingWedgeTexture: INITIAL_KEYBOARD_STATE.tentingWedgeTexture,
};

/** The five texture fields at the app's defaults: what a board open writes before anything of the board's own. */
export function texturesAtDefault(): TextureFields {
  return { ...DEFAULT_TEXTURES };
}

/** The fields a board file's `textures` block sets (none for an absent block, and none for a piece it does not name). */
export function texturesOfFile(textures: LykillTextures | undefined): Partial<TextureFields> {
  if (!textures) return {};
  return {
    ...(textures.case !== undefined ? { caseMaterial: textures.case } : {}),
    ...(textures.plate !== undefined ? { plateMaterial: textures.plate } : {}),
    ...(textures.baseplate !== undefined ? { baseplateMaterial: textures.baseplate } : {}),
    ...(textures.wristRest !== undefined ? { wristRestMaterial: textures.wristRest } : {}),
    ...(textures.tentingWedge !== undefined ? { tentingWedgeTexture: textures.tentingWedge } : {}),
  };
}

/** The `textures` block a save writes: the pieces as they stand that differ from the default; `{}` when none does. */
export function texturesToSave(state: TextureFields): LykillTextures {
  return {
    ...(state.caseMaterial !== DEFAULT_TEXTURES.caseMaterial ? { case: state.caseMaterial } : {}),
    ...(state.plateMaterial !== DEFAULT_TEXTURES.plateMaterial ? { plate: state.plateMaterial } : {}),
    ...(state.baseplateMaterial !== DEFAULT_TEXTURES.baseplateMaterial ? { baseplate: state.baseplateMaterial } : {}),
    ...(state.wristRestMaterial !== DEFAULT_TEXTURES.wristRestMaterial ? { wristRest: state.wristRestMaterial } : {}),
    ...(state.tentingWedgeTexture !== DEFAULT_TEXTURES.tentingWedgeTexture ? { tentingWedge: state.tentingWedgeTexture } : {}),
  };
}
