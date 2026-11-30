/**
 * Viewport Hardware Meshes: the anti-slip silicone bumpon feet and the 1/4-20 UNC camera tripod mounting boss. The one
 * renderer of both engines: a flat half hands it the generator's geometries (`KeyboardHalfMesh`), a welled half the
 * bumpons made from its baseplate's published feet (`useWelledRubberFeet`, `SculptedHalfMesh`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { resolveBumponCut } from '@/data/hardwareCatalog';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { sculptedRubberFeetOf } from '../sculpted/sculptedBaseplate';

export interface HardwareMeshesProps {
  baseplate: {
    rubberFeetGeometry?: THREE.BufferGeometry;
    tripodBossGeometry?: THREE.BufferGeometry;
  };
  brassMat: THREE.Material;
  rubberFootMat: THREE.Material;
}

/**
 * A welled half's silicone bumpons: the feet its baseplate was built with (published by the build, `publishFeet`, in
 * the half's frame, at the pocket where one slid) as the flat engine's display cones; undefined with no baseplate built
 * or no bumpon. The geometry is disposed when the feet change and when the half leaves.
 */
export function useWelledRubberFeet(side: 'left' | 'right'): THREE.BufferGeometry | undefined {
  const feet = useGeometryStore((g) => (side === 'right' ? g.feetRight : g.feetLeft));
  const frame = useGeometryStore((g) => (side === 'right' ? g.feetFrameRight : g.feetFrameLeft));
  const bumponDiameterMm = useKeyboardStore((s) => s.bumponDiameterMm);
  const geometry = useMemo(
    () => (feet && frame ? sculptedRubberFeetOf(feet, frame.floorZ, bumponDiameterMm ?? resolveBumponCut().widthMm) : undefined),
    [feet, frame, bumponDiameterMm],
  );
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

export const HardwareMeshes: React.FC<HardwareMeshesProps> = ({
  baseplate,
  brassMat,
  rubberFootMat,
}) => {
  return (
    <group>
      {baseplate.rubberFeetGeometry && (
        <mesh
          geometry={baseplate.rubberFeetGeometry}
          material={rubberFootMat}
          receiveShadow
        />
      )}
      {baseplate.tripodBossGeometry && (
        <mesh
          geometry={baseplate.tripodBossGeometry}
          material={brassMat}
          receiveShadow
        />
      )}
    </group>
  );
};
