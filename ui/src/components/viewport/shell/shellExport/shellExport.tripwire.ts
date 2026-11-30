/**
 * shellExport.tripwire.ts -- the one reading a flat half's export makes of its plate: ONE BODY and GENUS against the
 * expected count, for KERNEL FAULTS ONLY (a boolean that fails inside Manifold, a broken weld, a torn solid: faults
 * that break no rule of ours). It is not a check of the cuts. The expected genus counts what the plate's own cuts opened,
 * read off the cut itself (`flatPlate.build.ts`), so a cut that breaks out or opens a tunnel it was not meant to
 * raises both sides: a cut's own tunnels are not read here. Nothing else of
 * the plate is checked, live or at export. The mesh read is the bound one, the very
 * object the STL is written from, welded back into a solid; a failure goes to the collisions bar as a broken solid
 * (`validation/caseFailures.ts`, `solidFailuresOf`), which the export then asks, and the next plate bound clears it. The
 * walls as they print are read beside it (`shellExport.finalWalls.ts`); a sculpted case's solid is read where it is made.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { publishCaseFailures, solidFailuresOf } from '../../validation/caseFailures';
import type { FreshRead } from '../../validation/exportRule';
import type { ClearanceCollisionType } from '../../validation/types';
import { checkTopology, type TopologyCheckResult } from '../shellChecks';
import {
  getPlateBinding, isPlateExportable,
  type DisplayedPlateBinding, type DisplayedPlateSide,
} from './shellExport.gate';

/** A mesh as a Manifold: its vertices welded at 1e-4 mm (the non-indexed mesh the viewport holds repeats each vertex per
 * triangle). The caller owns the result. */
export function weldedManifoldOf(mf: ManifoldToplevel, geometry: THREE.BufferGeometry): Manifold {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const vertexOfKey = new Map<string, number>();
  const vertices: number[] = [];
  const triangles: number[] = [];
  const vertexOf = (i: number): number => {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let v = vertexOfKey.get(key);
    if (v === undefined) { v = vertices.length / 3; vertexOfKey.set(key, v); vertices.push(x, y, z); }
    return v;
  };
  const count = index ? index.count : position.count;
  for (let k = 0; k < count; k++) triangles.push(vertexOf(index ? index.getX(k) : k));
  return new mf.Manifold(new mf.Mesh({ numProp: 3, vertProperties: new Float32Array(vertices), triVerts: new Uint32Array(triangles) }));
}

/** The tripwire's reading of `geometry`: its bodies and its genus against `expectedGenus`. */
export function exportTripwireOf(mf: ManifoldToplevel, geometry: THREE.BufferGeometry, expectedGenus: number): TopologyCheckResult {
  const solid = weldedManifoldOf(mf, geometry);
  try {
    return checkTopology(mf, solid, expectedGenus);
  } finally {
    solid.delete();
  }
}

/** The kinds a sculpted case's solid can fail (`solidFailuresOf`). */
const SOLID_FAILURE_KINDS: readonly ClearanceCollisionType[] = ['broken_solid', 'baseplate_fit', 'thin_wall', 'cap_against_case'];

/** What the tripwire found for each bound build, so one build is read once. */
const read = new WeakMap<DisplayedPlateBinding, TopologyCheckResult>();

/** The export's step before it asks the bar: each half of `sides` with a current plate that carries an expected genus
 * has the tripwire read once for that build, and what it fails is in the bar. The reads, for the export to count
 * (`blockingBarFailureCount`): the bar learns of the lines a render later, the export does not wait for it. */
export function settleTripwire(mf: ManifoldToplevel, sides: DisplayedPlateSide[]): FreshRead[] {
  const reads: FreshRead[] = [];
  for (const side of sides) {
    const binding = getPlateBinding(side);
    if (!binding || !isPlateExportable(side)) continue;
    // A sculpted case's solid was read where it was made: its failures ride on the binding, each kind of the solid's
    // counted, none included.
    if (binding.failures) {
      for (const kind of SOLID_FAILURE_KINDS) reads.push({ side, kind, count: binding.failures.filter((f) => f.kind === kind).length });
      continue;
    }
    if (binding.expectedGenus === undefined) continue;
    let tripwire = read.get(binding);
    if (!tripwire) {
      tripwire = exportTripwireOf(mf, binding.geometry, binding.expectedGenus);
      read.set(binding, tripwire);
    }
    const lines = solidFailuresOf(side, tripwire, null);
    publishCaseFailures(side, lines);
    reads.push({ side, kind: 'broken_solid', count: lines.length });
  }
  return reads;
}

/** A half's tripwire and final-walls lines cleared: its plate left, or a new one is bound. */
export function clearTripwire(side: DisplayedPlateSide): void {
  publishCaseFailures(side, []);
  publishCaseFailures(side, [], 'finalWalls');
}
