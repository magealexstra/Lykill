/**
 * PCB-Column Generator.
 *
 * Builds the freestanding standoff column the PCB stands on with the baseplate mount: it rises from the baseplate's top
 * to the PCB's underside, the screw entering from above through the PCB into the insert at the column's top. With the
 * faceplate mount (`pcbMountDestination`, where the switch's stack holds the insert, `pcbMountedToFaceplate`) the PCB
 * hangs from the plate on the plate's own columns (`flat/flatPlate/flatPlate.insertColumns.ts`) and none is built here.
 *
 * Unlike the wall-embedded boss (`enclosure/wallBossGenerator/`), this column has no wall interaction -- it is freestanding
 * between the baseplate and the PCB, so its height is the real, full gap. Its cavity is the heat-set insert's
 * installation hole from `shell/shellCavity` (`insertHoleProfile`: the catalog's pocket and melt chamber, at the shared
 * facet count), the same hole both engines' wall bosses and the hardware gauge cut, never shortened: the height floor
 * (`underPcbClearanceMinFor`) is a whole insert column under the PCB.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { ScrewHardwareSpec } from '@/data/hardwareCatalog';
import { holeRadiusMm, insertHoleProfile } from '../shell/shellCavity';
import { mergeNonIndexedGeometries } from './wallBossGenerator';
import type { RenderedPcbDatum } from './baseplateZDatums';
import type { PcbMountDestination } from '@/types/keyboardTypes';

/**
 * Builds a single watertight PCB-standoff column from (x, y, startZ) -- the baseplate's top, a full, solid-capped
 * end -- up to (x, y, targetZ) -- the PCB's underside, where the insert opens.
 */
function buildPcbColumnGeometry(
  x: number,
  y: number,
  startZ: number,
  targetZ: number,
  spec: ScrewHardwareSpec
): THREE.BufferGeometry {
  const hCol = targetZ - startZ;
  if (hCol < 1e-6) {
    return new THREE.BufferGeometry();
  }

  const cavity = insertHoleProfile(spec);
  const segments = cavity.segments;
  const rOuter = spec.bossOuterDiameter / 2;
  const rPilot = holeRadiusMm(cavity.outerRadiusMm);
  const zBlind = targetZ - cavity.depthMm;

  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addVertex = (px: number, py: number, pz: number): number => {
    positions.push(px, py, pz);
    return vertOffset++;
  };
  const addQuad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };

  const outerRing0: number[] = [];
  const outerRing1: number[] = [];
  const pilotOpening: number[] = [];
  const pilotBlind: number[] = [];

  for (let s = 0; s < segments; s++) {
    const theta = (s / segments) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    outerRing0.push(addVertex(x + rOuter * cosT, y + rOuter * sinT, startZ));
    outerRing1.push(addVertex(x + rOuter * cosT, y + rOuter * sinT, targetZ));
    pilotOpening.push(addVertex(x + rPilot * cosT, y + rPilot * sinT, targetZ));
    pilotBlind.push(addVertex(x + rPilot * cosT, y + rPilot * sinT, zBlind));
  }

  const capCenter = addVertex(x, y, startZ);
  const pilotCeilingCenter = addVertex(x, y, zBlind);

  for (let s = 0; s < segments; s++) {
    const sNext = (s + 1) % segments;

    // 1. Full cap on the baseplate
    indices.push(capCenter, outerRing0[sNext], outerRing0[s]);
    // 2. Outer wall, full column height
    addQuad(outerRing0[s], outerRing0[sNext], outerRing1[sNext], outerRing1[s]);
    // 3. Annular rim under the PCB
    addQuad(outerRing1[s], outerRing1[sNext], pilotOpening[sNext], pilotOpening[s]);
    // 4. The insert hole's wall (blind, not a through-hole)
    addQuad(pilotOpening[s], pilotOpening[sNext], pilotBlind[sNext], pilotBlind[s]);
    // 5. The hole's blind end
    indices.push(pilotCeilingCenter, pilotBlind[s], pilotBlind[sNext]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * The one entry point that decides whether PCB standoff columns exist and where they end.
 *
 * - `pcbDatum === null` means no PCB is rendered (`selectIsPcbRendered` false: Custom Ergonomic,
 *   Flat or Ergonomic key well). No column is built; the baseplate carries none.
 * - `'faceplate'` mount (as built: the caller passes it only where the switch's stack holds the insert): none here,
 *   the plate carries the PCB's columns.
 * - `'baseplate'` mount: each column rises from `floorZ` to the rendered PCB underside
 *   (`pcbDatum.undersideZ`, the Z `RealisticPCBSubstrate` mounts the PCB mesh at).
 *
 * Callers must never pass synthesized hole positions: a board with no real mounting-hole data builds no column and
 * the bar names it (`mountingHolesMissing`). Every Z is in the half frame (the frame `KeyboardHalfMesh` and
 * `RealisticPCBSubstrate` share).
 */
export function buildPcbStandoffColumnsGeometry(options: {
  pcbDatum: RenderedPcbDatum | null;
  holes: Array<{ x: number; y: number }> | undefined;
  mountDestination: PcbMountDestination | undefined;
  floorZ: number;
  spec: ScrewHardwareSpec;
}): THREE.BufferGeometry {
  const { pcbDatum, holes, mountDestination, floorZ, spec } = options;
  if (!pcbDatum || !holes || holes.length === 0 || mountDestination === 'faceplate') {
    return new THREE.BufferGeometry();
  }
  if (pcbDatum.undersideZ - floorZ <= 1e-6) {
    return new THREE.BufferGeometry();
  }
  return mergeNonIndexedGeometries(holes.map((h) => buildPcbColumnGeometry(h.x, h.y, floorZ, pcbDatum.undersideZ, spec)));
}
