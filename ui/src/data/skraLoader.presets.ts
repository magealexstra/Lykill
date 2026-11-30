/**
 * skraLoader.presets -- the ids of the three shipped skra presets. Kept apart from the loader (which globs the files)
 * so the dev server's write endpoint (`vite.skraWrite`) can refuse a preset's name.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HandSizePreset } from '../types/keyboardTypes.handBiometrics';

/** The shipped presets, by id, in the list's order. */
export type SkraPresetId = Exclude<HandSizePreset, 'custom'>;

export const SKRA_PRESET_IDS: readonly SkraPresetId[] = ['small', 'medium', 'large'];

export const isSkraPresetId = (id: string): id is SkraPresetId => (SKRA_PRESET_IDS as readonly string[]).includes(id);
