/**
 * keyPitch.footprints -- each keycap profile's 1u footprint and the per-axis pitch type. A leaf with type imports
 * only: the Vite config loads it (through `boardLoader.validation.ts`) and cannot resolve `@/`
 * value imports.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeycapProfile } from '@/types/keyboardTypes.catalogEnums';

/** A pitch, a footprint or a scale, per board axis: `x` across the row, `y` along the column. */
export interface PitchMm {
  x: number;
  y: number;
}

/**
 * Each profile's 1u skirt footprint, mm: the bottom 0.5 mm slice of its 1u GLB:
 * cherry `key-cherry-0-1.glb` (every row alike), oem `key-oem-0-1.glb`, des `key-des-0-1.glb` (X) and
 * `key-des-3-1.glb` (Y), dsa `key-dsa-1.glb`, xda `key-xda-1.glb`, ma `key-ma-1.glb`, ChocV1 `key-choc-v1-1.glb` (the one Choc V1
 * profile), sa `key-sa-0-1.glb` (every row alike), mt3 `key-mt3-0-1.glb`.
 */
export const KEYCAP_FOOTPRINT_MM: Readonly<Record<KeycapProfile, PitchMm>> = {
  Cherry: { x: 17.775, y: 18.16 },
  OEM: { x: 17.452, y: 17.611 },
  DES: { x: 18.073, y: 18.094 },
  DSA: { x: 18.24, y: 18.24 },
  XDA: { x: 18.1, y: 18.1 },
  MA: { x: 18.15, y: 18.15 },
  ChocV1: { x: 17.45, y: 16.45 },
  SA: { x: 18.4, y: 18.4 },
  MT3: { x: 18.35, y: 18.6 },
};
