/**
 * useEnclosureGeometries.wallsJoin.hook -- the join of the sidewall and the bolsters.
 *
 * The join is built before the baseplate stage, so the half's published state can read it failed. A join that throws
 * has nothing to show: the collisions bar names it (`setBuildFailures`, slot `wallsJoin`, the error kept as a
 * `console.debug` trace) and the half has neither the sidewall nor the bolsters. The line clears when the join builds
 * again and when the half leaves.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { type ManifoldModule, unionBufferGeometries, vertexCountOf } from '../../manifold';
import { buildFailureLine, errorText, setBuildFailures } from '../../validation/caseFailures';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import type { HalfWalls } from './useEnclosureGeometries.walls.hook';

export type HalfWallsJoin = ReturnType<typeof useHalfWallsJoin>;

/** The sidewall and the bolsters unioned into one body. A join that threw is the enclosure with an empty sidewall and
 * empty bolsters, and its message, which the collisions bar names. */
export function useHalfWallsJoin(props: UseEnclosureGeometriesProps, walls: HalfWalls, mfModule: ManifoldModule | null) {
  const { side } = props;
  const { enclosure } = walls;

  // THE JOIN's key is what it reads: the sidewall and the bolsters (each the side's, by identity) and the module. A
  // side assembled again around the same two keeps the join.
  const { sidewallGeometry, bolsterGeometry } = enclosure;
  const join = useMemo((): { geometry: THREE.BufferGeometry | null; failure: string | null } => {
    // If Manifold is not loaded yet, just return the raw geometries
    if (!mfModule) return { geometry: null, failure: null };

    // Union sidewall and bolsters
    if (vertexCountOf(bolsterGeometry) > 0) {
      try {
        const unioned = unionBufferGeometries(sidewallGeometry, bolsterGeometry, mfModule);
        // Per-face normals, the same reason as the plate's (`flat/flatPlate/flatPlate.build.ts`) and the
        // drilled baseplate's: `unionBufferGeometries` returns
        // `manifoldMeshToBufferGeometry`'s indexed mesh with smooth vertex normals, which creases a
        // hard-edged solid along its own 90-degree edges. `buildFlatSidewallGeometry` splits and
        // re-computes for exactly this reason.
        const combinedGeo = unioned.index ? unioned.toNonIndexed() : unioned;
        combinedGeo.computeVertexNormals();
        if (combinedGeo !== unioned) unioned.dispose();
        return { geometry: combinedGeo, failure: null };
      } catch (err) {
        console.debug(`wall and bolster join (${side}) failed:`, err);
        return { geometry: new THREE.BufferGeometry(), failure: errorText(err) };
      }
    }
    return { geometry: null, failure: null };
  }, [sidewallGeometry, bolsterGeometry, mfModule, side]);
  const joined = useMemo((): { enclosure: typeof enclosure; failure: string | null } => (join.geometry
    ? { enclosure: { ...enclosure, sidewallGeometry: join.geometry, bolsterGeometry: new THREE.BufferGeometry() }, failure: join.failure }
    : { enclosure, failure: null }), [enclosure, join]);
  const failure = joined.failure;
  useEffect(() => {
    setBuildFailures(side, 'wallsJoin', failure === null ? [] : [buildFailureLine(side, 'the join of the walls and the bolsters', failure)]);
  }, [side, failure]);
  useEffect(() => () => setBuildFailures(side, 'wallsJoin', []), [side]);

  return { unionedEnclosure: joined.enclosure, joinFailed: failure !== null };
}
