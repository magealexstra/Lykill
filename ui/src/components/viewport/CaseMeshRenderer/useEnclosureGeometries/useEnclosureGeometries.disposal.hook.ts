/**
 * useEnclosureGeometries.disposal.hook -- the disposal stage: each of the half's
 * geometries disposed when a new one takes its place, and only then.
 */
import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import {
  disposeBufferGeometry,
  disposeEnclosureGeometries,
  disposeBaseplateGeometries,
  enclosureGeometriesOf,
} from './useEnclosureGeometries.disposal';
import type { HalfWalls } from './useEnclosureGeometries.walls.hook';
import type { HalfPlateSolid } from './useEnclosureGeometries.plate.hook';
import type { HalfBaseplateStage } from './useEnclosureGeometries.baseplate.hook';
import type { HalfUnion } from './useEnclosureGeometries.union.hook';

export function useHalfDisposal(walls: HalfWalls, plate: HalfPlateSolid, baseplate: HalfBaseplateStage, union: HalfUnion): void {
  const { enclosure } = walls;
  const { flatPlate, fullPlate } = plate;
  const { rawBaseplate, drilledBaseplateGeometry } = baseplate;
  const { unionedEnclosure, manifoldEnclosure } = union;

  // Each geometry is disposed when a new one takes its place, and only then: a finished drill brings a new
  // baseplate and new screw bosses, not new walls. A side assembled again around steps kept under their keys
  // hands their geometries on: those the new side holds are its own and stay. The half leaving disposes them all.
  const leaving = useRef(false);
  useEffect(() => {
    leaving.current = false;
    return () => { leaving.current = true; };
  }, []);
  const shown = useRef<THREE.BufferGeometry[]>([]);
  shown.current = [...enclosureGeometriesOf(enclosure), ...enclosureGeometriesOf(unionedEnclosure)];
  useEffect(() => () => {
    const kept = new Set(leaving.current ? [] : shown.current);
    disposeEnclosureGeometries(enclosure, kept);
    if (unionedEnclosure !== enclosure) disposeEnclosureGeometries(unionedEnclosure, kept);
  }, [enclosure, unionedEnclosure]);
  useEffect(() => () => {
    if (manifoldEnclosure !== unionedEnclosure) disposeBufferGeometry(manifoldEnclosure.screwBossesGeometry);
  }, [manifoldEnclosure, unionedEnclosure]);
  useEffect(() => () => disposeBaseplateGeometries(rawBaseplate), [rawBaseplate]);
  useEffect(() => () => disposeBufferGeometry(drilledBaseplateGeometry), [drilledBaseplateGeometry]);
  // The plate's mesh is the one the gate bound and the STL is written from, so it is disposed
  // here with the rest of the half's geometry and nowhere else. The last full build is held
  // while a slab is on screen (it is what the gate binds), so it is disposed when the next full one is built.
  const plateGeometry = flatPlate?.geometry ?? null;
  const fullGeometry = fullPlate?.geometry ?? null;
  useEffect(() => () => disposeBufferGeometry(plateGeometry), [plateGeometry]);
  useEffect(() => () => disposeBufferGeometry(fullGeometry), [fullGeometry]);
}
