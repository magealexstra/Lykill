/**
 * Which socket GLB a key takes: the path resolver for the board's socket variant (read by the viewport, the
 * enclosure and sculpted solids, the hardware gauge and the validators, none of which draw it). The path comes from the
 * folder that declares the variant for the switch (`findSocketModelEntry`), by the LED side the registry's
 * `resolveEffectiveLedOrientation` gives (the switch model turns by the same). An encoder key's own socket
 * is `keyModels.rotaryParts.ts`'s.
 * Pure data and rules, no React or three.js, apart from the component that draws the socket
 * (`keyModels.socketLoader.tsx`).
 *
 * Strictly zero emojis. Pure ASCII.
 */

import { SocketVariant, SwitchType } from '@/types/keyboardTypes';
import { resolveEffectiveLedOrientation } from '@/data/switchGeometry';
import { findSocketModelEntry } from '@/data/socketVariants';

/** The web path of the socket GLB `socketVariant` mounts on `switchType` for a half of `side`; '' where the catalog
 * declares no model for the pair (an unknown variant, the direct-solder socket on MX, a blank socket). */
export const resolveSocketModelPath = (
  socketVariant: SocketVariant | string,
  switchType: SwitchType,
  side: 'left' | 'right' | string = 'left',
  ledOrientation: 'auto_hand' | 'north' | 'south' = 'auto_hand'
): string => {
  const model = findSocketModelEntry(socketVariant, switchType);
  if (!model) return '';
  return model.ledSides ? model.ledSides[resolveEffectiveLedOrientation(side, ledOrientation)] : model.path;
};
