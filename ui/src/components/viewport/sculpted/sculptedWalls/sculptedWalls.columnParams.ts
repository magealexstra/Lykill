/**
 * sculptedWalls.columnParams.ts -- what a skin's columns are built with (`ColumnParams`) and what they report back
 * (`ProfileReport`), read by `sampleSkin` (`sculptedWalls.skins.ts`), and the samples along an edge's extension
 * across a jog (`extensionSamples`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';

export interface ColumnParams {
  /** The socket zone's depth (the band's), mm: the plate's own thickness at its edge, the end face's depth. */
  zoneMm: number;
  /** The wall's thickness, mm: the inner skin is drawn as the outer's offset by it and held at least that far under
   * the finished outer skin. */
  thicknessMm: number;
  /** The shoulder's radius (`sculptedWalls.profile.ts`), mm. */
  shoulderRadiusMm: number;
  /** Samples on the profile per column. */
  curveRows: number;
}

/** What a skin's profiles built, read only: the outer rounds' radii as fitted, least and most, mm. */
export interface ProfileReport {
  roundMm: [number, number];
  /** The inner skin's end faces: how far out along the plate their bottoms sit, least and most, mm, and the columns
   * whose bottom sits at or behind the socket's edge (`u <= 0`). */
  faceBottomMm: [number, number];
  /** Where the face bottom furthest back is: the nearest key and the edge. */
  faceBottomLeast: { keyId: string; at: Vec3 } | null;
  pulledBack: { j: number; keyId: string; uMm: number; at: Vec3 }[];
  /** The inner columns whose face bottom lands behind their foot on their line, so their curve starts at the foot. */
  behindFoot: { j: number; keyId: string; at: Vec3 }[];
}

/** The samples along an edge extended across a jog, mm out of the top: on top, half and all of the extension;
 * underneath, the extension's end. Empty where the edge is the top itself. */
export function extensionSamples(widthMm: number): { top: number[]; under: number[] } {
  if (!(widthMm > 0)) return { top: [], under: [] };
  return { top: [widthMm / 2, widthMm], under: [widthMm] };
}
