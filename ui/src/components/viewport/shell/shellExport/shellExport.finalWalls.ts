/**
 * shellExport.finalWalls.ts -- the export's reading of a flat half's walls as they print: the walls with every part's body
 * set into its sleeve (`mountToWall.export.ts`, after every other boolean), and the plate against them.
 *
 * The walls are one body (a body set in that touches nothing, or a join that cuts the walls apart, is a second one) and
 * the plate shares no volume with them but the mating faces' noise. A failure goes to the collisions bar as a broken
 * solid under its own source (`validation/caseFailures.ts`, `publishCaseFailures`), which a new walls binding or a new
 * plate clears (`shellExport.gate.ts`, `clearTripwire`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import { bufferGeometryToManifold } from '../../manifold';
import { publishCaseFailures } from '../../validation/caseFailures';
import type { CaseFailure } from '../../validation/types';
import type { FreshRead } from '../../validation/exportRule';
import { checkTopology } from '../shellChecks';
import { halfName } from '../../validation/halfName';
import {
  getDisplayedCaseComponent, getPlateBinding, isPlateExportable,
  type DisplayedPlateSide, type ExportBodyAdjust,
} from './shellExport.gate';

/** The plate may share this much volume with the walls, mm3: the mating faces' noise. */
const PLATE_IN_WALLS_MAX_MM3 = 0.01;

/** The failures of `walls` (the walls as they print) against `plate`: the bodies they come to and the volume the plate
 * shares with them. */
function finalWallsFailuresOf(
  mf: ManifoldToplevel, side: DisplayedPlateSide, walls: THREE.BufferGeometry, plate: THREE.BufferGeometry,
): CaseFailure[] {
  const wallsSolid = bufferGeometryToManifold(walls, mf);
  const plateSolid = bufferGeometryToManifold(plate, mf);
  const lines: CaseFailure[] = [];
  try {
    const bodies = checkTopology(mf, wallsSolid, 0).components;
    if (bodies !== 1) lines.push({ kind: 'broken_solid', message: `${halfName(side)}: the walls with the parts set in are ${bodies} bodies, expected 1`, keyIds: [] });
    const shared = plateSolid.intersect(wallsSolid);
    try {
      const sharedMm3 = shared.getProperties().volume;
      if (sharedMm3 >= PLATE_IN_WALLS_MAX_MM3) {
        lines.push({ kind: 'broken_solid', message: `${halfName(side)}: the plate stands ${sharedMm3.toFixed(3)} mm3 inside the walls`, keyIds: [] });
      }
    } finally {
      shared.delete();
    }
  } finally {
    wallsSolid.delete();
    plateSolid.delete();
  }
  return lines;
}

/** The export's step after the parts are set in (`adjust`): each half of `sides` with a current flat plate and bound walls
 * has the walls as they print read against the plate, and what it fails is in the bar. The reads, for the export to count
 * (`blockingBarFailureCount`). */
export function settleFinalWalls(mf: ManifoldToplevel, sides: DisplayedPlateSide[], adjust: ExportBodyAdjust): FreshRead[] {
  const reads: FreshRead[] = [];
  for (const side of sides) {
    const binding = getPlateBinding(side);
    const walls = getDisplayedCaseComponent(side, 'case_walls');
    if (!binding || binding.expectedGenus === undefined || !walls || !isPlateExportable(side)) continue;
    const lines = finalWallsFailuresOf(mf, side, adjust(walls, side, 'case_walls'), binding.geometry);
    publishCaseFailures(side, lines, 'finalWalls');
    reads.push({ side, kind: 'broken_solid', count: lines.length });
  }
  return reads;
}
