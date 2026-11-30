/**
 * KeyboardHalfMesh.tsx -- mounts one half's bodies in the viewport and binds them to the export gate.
 *
 * Three bodies, each its own mesh: the plate (the flat engine's one solid, slab plus socket bodies,
 * `flat/flatPlate`, through `manifoldToThree`), the walls (with the bolster and the port cutouts) and the
 * baseplate (with the PCB columns), then the hardware (`HardwareMeshes`) and the tenting wedge.
 * The plate, the walls and the baseplate are bound to the export gate (`shell/shellExport`) as the very
 * objects this component holds (the wedge by its own hook, `CaseMeshRenderer.tentBody.ts`), so the STL is written
 * from the mesh on screen: the plate with its expected genus and its input stamp (a plate the export's tripwire
 * fails still renders and simply cannot be exported), the walls with the stamp of their inputs and part reports, the
 * baseplate with none. Every component ships
 * as its own file. Visibility toggles are display-only and gate none of this.
 * Because the socket bodies are inside a full plate, the per-key socket GLBs are not drawn on a half whose
 * plate is full; over a slab they are the plate's sockets (the live plate is a composite, both with the
 * plate's Face toggle): this component publishes which plate it holds per side
 * (`geometryStore.plateHoldsSocketBodies{Side}`) and `SocketModelLoader` reads it. Keycaps and
 * switches are untouched (`keyModels.switchAndKeycap.tsx`).
 *
 * A half with no flat plate (a prebuilt board outside the flat engine) renders keys and sockets only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import type * as THREE from 'three';
import { HardwareMeshes } from './HardwareMeshes';
import { vertexCountOf } from '../manifold';
import type { useEnclosureGeometries } from './useEnclosureGeometries';
import { bindDisplayedCaseComponent, bindDisplayedPlateMesh, clearTripwire, setCurrentPlateStamp, setCurrentWallsInputs } from '../shell/shellExport';
import { useGeometryStore } from '@/stores/geometryStore';
import type { TentBodyMeshes } from './CaseMeshRenderer.tentBody';
import { usePublishCaseLowestZ } from '../KeyboardCanvas/KeyboardCanvas.validation';

export interface KeyboardHalfMeshProps {
  side: 'left' | 'right';
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    deskRotation: [number, number, number];
    scale?: [number, number, number];
  };
  geometries: ReturnType<typeof useEnclosureGeometries>;
  materials: {
    activePlateMat: THREE.Material;
    activeCaseMat: THREE.Material;
    activeBaseplateMat: THREE.Material;
    activeWedgeMat: THREE.Material;
    brassMat: THREE.Material;
    rubberFootMat: THREE.Material;
  };
  visibility: {
    showPlate: boolean;
    showWalls: boolean;
    showBase: boolean;
    showHardware: boolean;
    showTentingWedge: boolean;
  };
  /** The tenting wedge the half stands on (`useHalfTentBody`), `null` without a tent. */
  tentBody: TentBodyMeshes | null;
}

export const KeyboardHalfMesh: React.FC<KeyboardHalfMeshProps> = ({
  transform,
  geometries,
  materials,
  visibility,
  side,
  tentBody,
}) => {
  const {
    enclosure,
    baseplate,
    flatPlate,
    fullPlate,
    flatPlateStamp,
    wallsStamp,
    currentWallsInputs,
  } = geometries;

  const {
    activePlateMat,
    activeCaseMat,
    activeBaseplateMat,
    activeWedgeMat,
    brassMat,
    rubberFootMat,
  } = materials;

  const {
    showPlate,
    showWalls,
    showBase,
    showHardware,
    showTentingWedge,
  } = visibility;

  // The plate mesh this half built, and the one it draws. They differ only by the Switch Plate
  // visibility toggle, which is display-only: a plate that passed its checks is
  // exportable whether it is shown or hidden, because hiding a body to look under it says nothing
  // about what to print. What "what you see is what you print" binds is the object identity -- the
  // exact mesh this component holds, never a clone or a rebuild.
  const plateGeometry = flatPlate?.geometry ?? null;
  const drawnPlateGeometry = showPlate ? plateGeometry : null;

  // The gate binding: the last full build of the plate (a slab on screen is never bound), the genus it stands at
  // and the stamp of its inputs, with the current inputs' stamp published beside it, so a mesh the inputs have moved
  // past cannot be exported (`shell/shellExport`). The export's tripwire reads it against that genus for kernel faults
  // only (the genus counts the cuts' own tunnels), and a plate bound in its place clears the line.
  useEffect(() => {
    if (!fullPlate) {
      bindDisplayedPlateMesh(side, null);
      return;
    }
    bindDisplayedPlateMesh(side, { geometry: fullPlate.geometry, expectedGenus: fullPlate.expectedGenus, stamp: fullPlate.stamp });
    return () => {
      bindDisplayedPlateMesh(side, null);
      clearTripwire(side);
    };
  }, [side, fullPlate]);

  useEffect(() => {
    setCurrentPlateStamp(side, flatPlateStamp ?? null);
  }, [side, flatPlateStamp]);

  const effectiveCaseWallGeometry = enclosure.sidewallGeometry;
  const effectiveBaseplateGeometry = baseplate.baseplateGeometry;

  // The case's other two bodies go to the export the same way, with no verdict of their own (nothing
  // checks the wall or baseplate generators). Every component ships as its own file: the plate with its
  // sockets, the walls, the baseplate.
  // The walls bind with the stamp of what they were built from; the inputs they ask now are published beside it, so
  // walls the inputs or the part reports have moved past cannot be exported (`shell/shellExport`).
  useEffect(() => {
    bindDisplayedCaseComponent(side, 'case_walls', effectiveCaseWallGeometry, wallsStamp);
    return () => { bindDisplayedCaseComponent(side, 'case_walls', null); };
  }, [side, effectiveCaseWallGeometry, wallsStamp]);

  useEffect(() => {
    setCurrentWallsInputs(side, currentWallsInputs);
    return () => { setCurrentWallsInputs(side, null); };
  }, [side, currentWallsInputs]);

  useEffect(() => {
    bindDisplayedCaseComponent(side, 'bottom_plate', effectiveBaseplateGeometry);
    return () => { bindDisplayedCaseComponent(side, 'bottom_plate', null); };
  }, [side, effectiveBaseplateGeometry]);

  // The desk lift stands the lowest body this half built on the grid, or the tenting wedge's bottom where the half
  // stands on one. The bumpons never count: they are drawn, not part of the board's height.
  usePublishCaseLowestZ(side, [
    plateGeometry, effectiveCaseWallGeometry, enclosure.bolsterGeometry,
    effectiveBaseplateGeometry, enclosure.screwBossesGeometry, baseplate.tripodBossGeometry,
  ], transform, tentBody?.deskZ ?? null);

  // The socket bodies are inside a full plate, so the per-key socket GLB is not drawn where one is
  // drawn (`keyModels.socketLoader.tsx`). A slab has no bodies in it: the GLBs are drawn over it as the plate's sockets.
  // It does NOT follow the visibility toggle: the socket models go with the Face toggle themselves
  // (`keyModels.switchAndKeycap.tsx`), so hiding the plate never flips this flag. The GLBs render while a plate is
  // still building or has failed to build. Published rather than derived in the loader, because only this
  // component knows what it holds.
  const heldPlateHoldsBodies = plateGeometry !== null && flatPlate?.mode === 'full';
  useEffect(() => {
    useGeometryStore.setState(
      side === 'right'
        ? { plateHoldsSocketBodiesRight: heldPlateHoldsBodies }
        : { plateHoldsSocketBodiesLeft: heldPlateHoldsBodies }
    );
    return () => {
      useGeometryStore.setState(
        side === 'right' ? { plateHoldsSocketBodiesRight: false } : { plateHoldsSocketBodiesLeft: false }
      );
    };
  }, [side, heldPlateHoldsBodies]);
  return (
    <>
    <group
      position={transform.position}
      rotation={transform.rotation}
      scale={transform.scale}
    >
      {/* The switch plate -- one solid, slab plus socket bodies (`flat/flatPlate`).
          The material is the plate's texture (`caseMaterials.useTextureMaterial`), never a
          literal. A half with no flat plate has none. */}
      {drawnPlateGeometry && (
        <mesh
          geometry={drawnPlateGeometry}
          material={activePlateMat}
          castShadow
          receiveShadow
        />
      )}

      {/* The walls, with the bolster and the port cutouts. */}
      {showWalls && (
        <mesh
          geometry={effectiveCaseWallGeometry}
          material={activeCaseMat}
          castShadow
          receiveShadow
        />
      )}

      {showWalls && vertexCountOf(enclosure.bolsterGeometry) > 0 && (
        <mesh
          geometry={enclosure.bolsterGeometry}
          material={activeCaseMat}
          castShadow
          receiveShadow
        />
      )}

      {/* The baseplate, with the PCB columns. */}
      {showBase && (
        <mesh
          geometry={effectiveBaseplateGeometry}
          material={activeBaseplateMat}
          receiveShadow
        />
      )}
      {showBase && vertexCountOf(enclosure.screwBossesGeometry) > 0 && (
        <mesh geometry={enclosure.screwBossesGeometry} material={activeBaseplateMat} castShadow receiveShadow />
      )}

      {/* The hardware: the feet and the tripod boss. */}
      {showHardware && (
        <HardwareMeshes
          baseplate={baseplate}
          brassMat={brassMat}
          rubberFootMat={rubberFootMat}
        />
      )}
    </group>

    {/* The tenting wedge: the ring and lip the tilted half sits in, so it renders under
        `deskRotation` (the split angle alone), never the tent-inclusive `transform.rotation` above. The body is
        built in that frame (`enclosure/tentBody`), and turning its group by the tent too would tilt it twice and lift
        it off the desk. */}
    {showWalls && showTentingWedge && tentBody && (
      <group position={transform.position} rotation={transform.deskRotation}>
        <mesh geometry={tentBody.body} material={activeWedgeMat} castShadow receiveShadow />
      </group>
    )}
    </>
  );
};
