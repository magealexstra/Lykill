/**
 * The QMK key catalog: the overlay's tabs.
 *
 * The 100% board first, then the rest as QMK groups them (`docs/keycodes.md` section order).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { QmkTab } from './qmk.types';

export const QMK_TABS: readonly QmkTab[] = [
  { id: 'board', label: '100% Board' },
  { id: 'extra', label: 'More Basic Keys' },
  { id: 'shifted', label: 'US Shifted Symbols' },
  { id: 'media', label: 'Media and System' },
  { id: 'layers', label: 'Layers' },
];
