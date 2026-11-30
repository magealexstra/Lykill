/**
 * pcbBoundaryExtractor.ts -- one body's PCB boundary off the board file: its contour (`geometry.contours[side]`, in
 * the body's own frame, CCW) and its mounting holes; and the one filter (`withBuiltHoles`) that cuts the holes to the
 * ones the user builds.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillBoard } from '@/types/lykillBoard';
import { ensureCCW } from './baseplatePolygonUtils';

export const DEFAULT_PCB_THICKNESS_MM = 1.6;

interface PcbPoint2D {
  x: number;
  y: number;
}

interface PcbMountingHole {
  /** The njosn id of the hole's record in the board file, which the project's built state names it by. */
  njosn?: string;
  x: number;
  y: number;
}

export interface PcbBoundaryResult {
  centeredContour2D: PcbPoint2D[];
  /** The mounting holes of the body: every hole of the board file from `extractPcbBoundary`, the built ones after `withBuiltHoles`. */
  mountingHoles: PcbMountingHole[];
  /** How many mounting holes the board file lists for the body, built or not, and the user has added (`withBuiltHoles`). */
  mountingHolesInFile: number;
}

interface PcbBoundaryExtractorOptions {
  side?: 'left' | 'right';
  boardMetadata?: LykillBoard | null;
}

/**
 * Extracts the 2D PCB boundary polygon and mounting holes of one body.
 *
 * The contour is read from the board file (`geometry.contours[side]`, else its `center`); when the file has none, the
 * contour is empty (a flat board with no contour follows its sockets), and a board with no mounting holes has none
 * (the consumers read empty as "cannot build").
 *
 * @param options The body's side and the board file.
 * @returns The contour (CCW, in the body's own frame) and the mounting holes.
 */
export function extractPcbBoundary(options: PcbBoundaryExtractorOptions): PcbBoundaryResult {
  const { side = 'left', boardMetadata = null } = options;

  let rawContour: PcbPoint2D[] = [];
  let mountingHoles: PcbMountingHole[] = [];

  if (boardMetadata) {
    // The KiCad edge-cut outline written at import, already in the body's own frame: read as it is.
    const boardContour = boardMetadata.geometry.contours?.[side] ?? boardMetadata.geometry.contours?.center;
    if (boardContour && boardContour.length >= 3) {
      rawContour = boardContour.map(([x, y]) => ({ x, y }));
    }

    // The file's mounting holes, each in its body's frame, are one list with a `side` per entry: this body's and the
    // centre's.
    const boardMountingHoles = boardMetadata.geometry.mountingHoles;
    if (boardMountingHoles && boardMountingHoles.length > 0) {
      mountingHoles = boardMountingHoles
        .filter((h) => h.side === side || h.side === 'center')
        .map((h) => ({ njosn: h.njosn, x: h.x, y: h.y }));
    }
  }

  // The drawn edge as the file holds it, so the case follows it: only coincident consecutive points go and the winding
  // is made counter-clockwise. `cleanPolygon2D` is not used: its dedupe and collinear pass turn a gentle curve into a
  // chord, which stands off the drawn edge. Rounded to the micrometre.
  const vec2Contour = rawContour.map((p) => new THREE.Vector2(p.x, p.y));
  const deduped = vec2Contour.filter((p, i) => p.distanceTo(vec2Contour[(i + 1) % vec2Contour.length]) > 1e-6);
  const orderedContour = deduped.length >= 3 ? ensureCCW(deduped) : [];
  const finalContour: PcbPoint2D[] = orderedContour.map((v) => ({
    x: Math.round(v.x * 1000) / 1000,
    y: Math.round(v.y * 1000) / 1000,
  }));

  return {
    centeredContour2D: finalContour,
    mountingHoles,
    mountingHolesInFile: mountingHoles.length,
  };
}

/**
 * THE ONE READ POINT of the holes the engines build: `boundary` with its mounting holes cut to the ones not set not
 * built (`unbuilt`: the njosn ids of the body's holes set not built, `unbuiltHolesByBoard`) and the holes the file does
 * not list that the user set built added (`added`, `addedHolesByBoard`). Every consumer of `mountingHoles` (the
 * baseplate's drill, the faceplate's columns, the stage keys) reads the boundary this hands back,
 * so a hole not built makes no mount, no boss and no cut, and a hole added makes all three. A hole with no njosn id is
 * always built. The added holes count among the body's listed holes (`mountingHolesInFile`): the save lists them. The
 * contour is the boundary's own, by identity.
 */
export function withBuiltHoles(
  boundary: PcbBoundaryResult, unbuilt: readonly string[] | undefined, added: readonly PcbMountingHole[] | undefined,
): PcbBoundaryResult {
  const cut = unbuilt && unbuilt.length > 0;
  const joined = added && added.length > 0;
  if (!cut && !joined) return boundary;
  const kept = cut ? boundary.mountingHoles.filter((h) => h.njosn === undefined || !unbuilt.includes(h.njosn)) : boundary.mountingHoles;
  return {
    ...boundary,
    mountingHoles: joined ? [...kept, ...added] : kept,
    mountingHolesInFile: boundary.mountingHolesInFile + (joined ? added.length : 0),
  };
}
