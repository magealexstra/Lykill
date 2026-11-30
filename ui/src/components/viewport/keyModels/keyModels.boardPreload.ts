/**
 * The key models the open board will draw, fetched ahead of its keys. Nothing is preloaded
 * when the app starts: when a board becomes the active one, or what its keys hold changes (the board's switch
 * standard, keycap profile, socket variant or LED side, or a key's own part, socket or profile), the loaders start
 * every switch GLB, keycap GLB and socket GLB the keys hold (each key's own, `resolveKeyPart` over `keyPartFieldsOf`),
 * and each rotary part's only when a key holds one (`resolveRotaryFit`, the part the key draws). A Choc v2 switch model
 * (1.4 MB) is therefore fetched only on a board with a key drawn with Choc v2. A model nothing preloaded still loads
 * when its key first draws (the loaders' own Suspense).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { SwitchType } from '@/types/keyboardTypes';
import { preloadKeycapModels } from './keyModels.keycapLoader';
import { preloadSocketModels } from './keyModels.socketLoader';
import { preloadSwitchModels } from './keyModels.switchLoader';
import { keyPartFieldsOf, resolveKeyPart } from './keyModels.keyPart';
import { resolveRotaryFit } from './keyModels.rotarySockets';

/** The open board's models as the stores name them now; started only when the set they name has changed. */
function preloadModelsOfOpenBoard(lastNamed: { value: string }): void {
  const board = useBoardStore.getState().activeBoard;
  if (!board) return;
  const { switchType, defaultKeycapProfile, socketVariant, ledOrientation, keyOverrides } = useKeyboardStore.getState();
  const selection = { switchType, socketVariant, keycapProfile: defaultKeycapProfile };
  const switches = new Set<SwitchType>();
  const profiles = new Set<string>();
  const sockets = new Map<string, { switchType: SwitchType; socketVariant: string }>();
  const encoderFamilies = new Set<string>();
  for (const sw of board.switches) {
    const fields = keyPartFieldsOf(sw, keyOverrides[sw.id]);
    const part = resolveKeyPart(fields, selection);
    if (part.kind === 'rotary') {
      encoderFamilies.add(resolveRotaryFit(fields).family);
      continue;
    }
    switches.add(part.switchType);
    profiles.add(part.keycapProfile);
    sockets.set(`${part.switchType}|${part.socketVariant}`, { switchType: part.switchType, socketVariant: part.socketVariant });
  }
  const sides = [...new Set(board.switches.map((s) => s.side))];
  const named = [board.id, ...switches, ...profiles, ...sockets.keys(), ...encoderFamilies, ledOrientation].join('|');
  if (named === lastNamed.value) return;
  lastNamed.value = named;

  // The rotary parts' models go with the first switch's (a board of rotary keys alone: with the board's switch).
  (switches.size > 0 ? [...switches] : [switchType]).forEach((held, i) => preloadSwitchModels(held, i === 0 ? [...encoderFamilies] : []));
  for (const profile of profiles) preloadKeycapModels(profile);
  for (const held of sockets.values()) preloadSocketModels(held.socketVariant, held.switchType, sides, ledOrientation || 'auto_hand');
}

/** Subscribes to the board and keyboard stores once; the unsubscribe is for a hot update of this module. */
export function startBoardModelPreloads(): () => void {
  const lastNamed = { value: '' };
  const check = (): void => preloadModelsOfOpenBoard(lastNamed);
  const unsubscribeBoard = useBoardStore.subscribe(check);
  const unsubscribeKeyboard = useKeyboardStore.subscribe(check);
  check();
  return () => {
    unsubscribeBoard();
    unsubscribeKeyboard();
  };
}
