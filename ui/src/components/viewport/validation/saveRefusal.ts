/**
 * saveRefusal.ts -- what the last Save or Save As of a board tells the collisions bar. Two stores, one per kind of
 * line. The refusal: why the save was refused or failed; the header's save publishes the lines (one per failed check,
 * or the reason the file was not written) and clears them when a save of that board goes through; the bar lists each as
 * an amber line (`save_refused`, `useViewportValidation`) while that board is shown, and nothing was written when a
 * line stands. The warning: what the file a save DID write holds that the app cannot work from (an assignment the
 * well cannot be posed from); the same save publishes or clears it, and the bar lists each line as an amber line
 * (`save_warned`) that stops nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { createRefusalStore } from './refusalStore';

const store = createRefusalStore();
const warnings = createRefusalStore();

/** The reasons the save was refused; `null`, or a refusal with no lines, clears them. */
export const publishSaveRefusal = store.publish;

/** The last save's refusal, following it as it changes. */
export const useSaveRefusal = store.useRefusal;

/** What the last save wrote that the well cannot be posed from; `null`, or a warning with no lines, clears it. */
export const publishSaveWarning = warnings.publish;

/** The last save's warning, following it as it changes. */
export const useSaveWarning = warnings.useRefusal;
