/**
 * useEnclosureGeometries.union.hook -- the final union stage: the joined enclosure (`useEnclosureGeometries.wallsJoin.hook.ts`)
 * with its screw bosses dropped once the drilled baseplate carries them (or the baseplate's build or drill failed,
 * which shows no baseplate).
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { type ManifoldModule, vertexCountOf } from '../../manifold';
import type { HalfBaseplateStage } from './useEnclosureGeometries.baseplate.hook';
import type { HalfWallsJoin } from './useEnclosureGeometries.wallsJoin.hook';

export type HalfUnion = ReturnType<typeof useHalfUnion>;

export function useHalfUnion(
  wallsJoin: HalfWallsJoin,
  baseplate: HalfBaseplateStage,
  mfModule: ManifoldModule | null,
) {
  const { unionedEnclosure } = wallsJoin;
  const { drilledBaseplateGeometry, baseplateFailed } = baseplate;

  // Two memos (the join and this), so the drilled baseplate's landing does not union the sidewall and the bolsters
  // again. The union is of the enclosure alone; only the screw bosses depend on the drill. The screw bosses go once
  // the drilled baseplate carries them, and with a baseplate whose build or drill failed.
  const manifoldEnclosure = useMemo(() => {
    const bosses = unionedEnclosure.screwBossesGeometry;
    if (mfModule && vertexCountOf(bosses) > 0 && (drilledBaseplateGeometry || baseplateFailed)) {
      return { ...unionedEnclosure, screwBossesGeometry: new THREE.BufferGeometry() };
    }
    return unionedEnclosure;
  }, [unionedEnclosure, mfModule, drilledBaseplateGeometry, baseplateFailed]);

  return { unionedEnclosure, manifoldEnclosure };
}
