/**
 * keymapRefusal.ts -- why the last keymap edit was refused, for the collisions bar. The keymap edit (the pick dropped
 * on a keycap, a layer added, removed or moved, a layout chosen) publishes its reason when it writes nothing and clears
 * it when an edit of that board goes through; the bar lists the line as an amber one (`keymap_refused`,
 * `useViewportValidation`) while that board is shown. The log carries the same line (`keyboardStore.keymapEdit.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { createRefusalStore } from './refusalStore';

const store = createRefusalStore();

/** The reason a keymap edit wrote nothing; `null`, or a refusal with no lines, clears it. */
export const publishKeymapRefusal = store.publish;

/** The last keymap edit's refusal, following it as it changes. */
export const useKeymapRefusal = store.useRefusal;
