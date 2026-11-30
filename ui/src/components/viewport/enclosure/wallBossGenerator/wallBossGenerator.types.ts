/**
 * wallBossGenerator.types.ts -- the flat wall bosses' shared shapes: which end of the wall a boss hangs
 * from, a fastener's place and style, a batch's result, and where a boss's 45-degree end rests on the wall.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { FastenerStyle } from '@/types/keyboardTypes.flatEdits';

export type WallBossAnchor = 'faceplate' | 'baseplate';

export interface CaseFastenerLocation {
  x: number;
  y: number;
  style: FastenerStyle;
}

export interface WallBossBatchResult {
  geometry: THREE.BufferGeometry;
  shiftedFasteners: CaseFastenerLocation[];
  /** Each boss on its own, for `unionWallBosses`. */
  parts: THREE.BufferGeometry[];
}

/** Where a boss's 45-degree end rests on the wall: a point in plan and its depth from the boss's opening
 * face (mm). */
export interface WallBossContact {
  x: number;
  y: number;
  depthMm: number;
}
