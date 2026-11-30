/**
 * sculptedShell.mesh.tsx -- one sculpted half on screen and at the export gate.
 *
 * Mounted by `CaseMeshRenderer` on a half whose engine is `sculpted` (`sculptedShell.engine.ts`
 * `isSculptedEngineBoard`: a board declaring `geometrySource: "generator"`, or a half the well pose places). It draws
 * what `useSculptedShell` displays, with the case texture's material (`caseMaterials.useTextureMaterial`, handed
 * down as `material`). The builds run in the sculpted build's worker; this component and its hook hold only the
 * geometries made from their arrays.
 *
 * The screen and the print part ways. While the user edits, the case drawn is its PARTS, a mesh each under the one
 * material: the plate with its sockets' holes, the walls' own triangles, each boss. They overlap where the printed
 * case is one piece, and so look joined; none is a solid to export (the walls are an open surface the plate closes).
 * Each part is a mesh of its own under its own key, so a part whose geometry changes is the only one uploaded again.
 * The export's solid, once an export has made it, is drawn alone in their place: one solid, the triangles the export
 * writes.
 *
 * What binds to the gate (`shell/shellExport`) is the export's solid only, as the half's one body, which ships as one
 * file per half, named `sculpted_case`: the exact `BufferGeometry` drawn and its stamp; the bar lists what the
 * tripwire found of it. The parts never bind: an export makes the solid first
 * (`studio/production/production.finishBeforeExport.ts`). The current stamp is published beside it, so a bound mesh the
 * inputs have moved past is refused. Visibility is display-only, as on the flat engine.
 *
 * The baseplate (flange off) is its own solid and its own file per half, as on the flat board: drawn with the
 * baseplate material under the Baseplate visibility toggle, and bound to the gate's `bottom_plate` slot
 * (`bindDisplayedCaseComponent`) only while the bound shell of the current stamp is bound and the baseplate has passed
 * its fit against it (0 mm3 shared with the shell). A baseplate that fails is not bound but withheld
 * (`setWithheldCaseComponent`): the first export of that state refuses and names it, a second one exports the rest
 * without it.
 *
 * The plate's two modes (`sculptedShell.composite.ts`): below Hardware, and while a key moves, the plate drawn is the
 * slab (a hole per socket, every key's own socket GLB drawn whole in it by the key models: the composite); the
 * export's solid, which Hardware draws once an export has made it and the export binds, is full (the whole GLBs
 * unioned in). The half publishes
 * `plateHoldsSocketBodies{Side}` true exactly while a full case is drawn (the flag the flat plate publishes too), so
 * the models hide only while the case holds them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import type * as THREE from 'three';
import { useGeometryStore } from '@/stores/geometryStore';
import type { KeyNode } from '@/types/keyboardTypes';
import { bindDisplayedCaseComponent, bindDisplayedPlateMesh, setCurrentPlateStamp, setWithheldCaseComponent } from '../../shell/shellExport';
import { solidFailuresOf } from '../../validation/caseFailures';
import { useSculptedShell } from './sculptedShell.hook';
import { usePublishCaseLowestZ } from '../../KeyboardCanvas/KeyboardCanvas.validation';
import { HardwareMeshes, useWelledRubberFeet } from '../../CaseMeshRenderer/HardwareMeshes';

interface SculptedHalfMeshProps {
  side: 'left' | 'right';
  nodes: KeyNode[];
  boardId: string;
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale?: [number, number, number];
  };
  material: THREE.Material;
  /** Display only: the Switch Plate and Case Walls toggles both show the whole case, its parts or the export's solid. */
  visible: boolean;
  /** The baseplate's material and its display toggle (the Baseplate visibility switch). */
  baseplateMaterial: THREE.Material;
  baseplateVisible: boolean;
  /** The hardware renderer's display toggle (the Hardware visibility switch) and its materials: the bumpons under the
   * baseplate (`HardwareMeshes`, the flat engine's renderer). */
  hardwareVisible: boolean;
  brassMat: THREE.Material;
  rubberFootMat: THREE.Material;
}

export const SculptedHalfMesh: React.FC<SculptedHalfMeshProps> = ({
  side, nodes, boardId, transform, material, visible, baseplateMaterial, baseplateVisible, hardwareVisible, brassMat, rubberFootMat,
}) => {
  const shell = useSculptedShell({ side, nodes, boardId });
  // The drawn export solid; `null` while the parts are drawn.
  const { bound, stamp } = shell;
  const baseplateGeometry = shell.baseplate?.geometry ?? null;
  const baseplateStamp = shell.baseplate?.stamp ?? null;

  useEffect(() => {
    setCurrentPlateStamp(side, stamp);
  }, [side, stamp]);

  useEffect(() => {
    if (!bound) {
      bindDisplayedPlateMesh(side, null);
      return;
    }
    bindDisplayedPlateMesh(side, {
      geometry: bound.geometry, stamp: bound.stamp, bodyKey: 'sculpted_case',
      failures: solidFailuresOf(side, bound.tripwire, bound.baseplateVerdict, bound.checks),
    });
  }, [side, bound]);

  useEffect(() => {
    const current = bound && bound.stamp === stamp && baseplateStamp === bound.stamp;
    bindDisplayedCaseComponent(side, 'bottom_plate', current && bound.baseplateVerdict?.pass ? baseplateGeometry : null);
    const failed = current && bound.baseplateVerdict && !bound.baseplateVerdict.pass ? bound.baseplateVerdict : null;
    setWithheldCaseComponent(side, 'bottom_plate', failed && bound ? { stamp: bound.stamp, reason: failed.issues.join('; ') || 'see the console' } : null);
  }, [side, bound, stamp, baseplateStamp, baseplateGeometry]);

  // Leaving the half clears its side of the gate, so no other engine's export reads this mesh.
  useEffect(() => () => {
    bindDisplayedPlateMesh(side, null);
    bindDisplayedCaseComponent(side, 'bottom_plate', null);
    setWithheldCaseComponent(side, 'bottom_plate', null);
    setCurrentPlateStamp(side, null);
  }, [side]);

  // The desk lift stands the lowest body this half built on the grid: the case's outside, which is the export's solid,
  // or the plate and the walls (the bosses stand inside them and over the walls' foot, so none is the lowest), and the
  // baseplate. Always three places, shown or hidden. The bumpons never count: they are drawn, not part of the board's
  // height.
  const built = shell.displayed;
  const rubberFeetGeometry = useWelledRubberFeet(side);
  const bumpons = baseplateGeometry ? rubberFeetGeometry : undefined;
  usePublishCaseLowestZ(side, [built?.parts ? built.parts.plate : built?.finished, built?.parts?.walls, baseplateGeometry], transform);

  const drawn = visible ? built : null;
  // The flag follows what is drawn, not the visibility toggle (the socket models go with the Face toggle themselves), as
  // the flat plate's does (`KeyboardHalfMesh`): no pop.
  const holdsBodies = shell.holdsSocketBodies;
  useEffect(() => {
    useGeometryStore.setState(side === 'right' ? { plateHoldsSocketBodiesRight: holdsBodies } : { plateHoldsSocketBodiesLeft: holdsBodies });
    return () => {
      useGeometryStore.setState(side === 'right' ? { plateHoldsSocketBodiesRight: false } : { plateHoldsSocketBodiesLeft: false });
    };
  }, [side, holdsBodies]);

  return (
    <group position={transform.position} rotation={transform.rotation} scale={transform.scale}>
      {drawn?.finished && <mesh key="finished" geometry={drawn.finished} material={material} castShadow receiveShadow />}
      {drawn?.parts && <mesh key="plate" geometry={drawn.parts.plate} material={material} castShadow receiveShadow />}
      {drawn?.parts?.walls && <mesh key="walls" geometry={drawn.parts.walls} material={material} castShadow receiveShadow />}
      {/* A boss's place in the build's list is its name: the list is index for index with the build's bosses. */}
      {drawn?.parts?.bosses.map((boss, i) => (
        <mesh key={`boss ${i}`} geometry={boss} material={material} castShadow receiveShadow />
      ))}
      {baseplateVisible && baseplateGeometry && (
        <mesh geometry={baseplateGeometry} material={baseplateMaterial} castShadow receiveShadow />
      )}
      {hardwareVisible && bumpons && (
        <HardwareMeshes baseplate={{ rubberFeetGeometry: bumpons }} brassMat={brassMat} rubberFootMat={rubberFootMat} />
      )}
    </group>
  );
};
