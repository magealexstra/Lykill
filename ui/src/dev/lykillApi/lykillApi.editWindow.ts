/**
 * lykillApi.editWindow -- the viewport's right-click Edit window, headless: opened on keys, a part of the board, or the
 * selected mark, as the right-click menu's Edit entry opens it, or closed as its close does (`openWindow`,
 * `closeWindow`); alone, a read of what it shows.
 *
 *   editWindow keys <id...>             the window on those keys
 *   editWindow part <id> left|right     the window on a part (the part is selected first, as the menu's pick does)
 *   editWindow zone                     the window on the selected mark
 *   editWindow close                    its close
 *   editWindow                          the read: what it shows, or null
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useKeyEditWindowStore } from '@/components/viewport/KeyEditWindow';
import type { CommandOutcome } from './lykillApi.types';

const readOf = (): CommandOutcome => ({ window: useKeyEditWindowStore.getState().window });

export const EDIT_WINDOW_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  editWindow: (args) => {
    const [what, ...rest] = args;
    const win = useKeyEditWindowStore.getState();
    if (what === undefined) return readOf();
    if (what === 'close' && rest.length === 0) { win.closeWindow(); return readOf(); }
    if (what === 'zone' && rest.length === 0) {
      if (useKeyboardStore.getState().selectedZone === null) return { error: 'editWindow zone: no mark is selected' };
      win.openWindow({ kind: 'zone' });
      return readOf();
    }
    if (what === 'keys' && rest.length > 0) { win.openWindow({ kind: 'keys', keys: rest }); return readOf(); }
    const [id, side] = rest;
    if (what === 'part' && rest.length === 2 && id !== undefined && (side === 'left' || side === 'right')) {
      if (!useKeyboardStore.getState().parts.some((p) => p.id === id)) return { error: `editWindow part: the project holds no part \`${id}\`` };
      useKeyboardStore.getState().selectPart({ id, side });
      win.openWindow({ kind: 'part', id, side });
      return readOf();
    }
    return { error: 'editWindow takes keys <id...>, part <id> left|right, zone, close, or nothing' };
  },
};
