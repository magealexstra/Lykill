/**
 * CaseMeshRenderer.flatHalf -- one half the flat engine builds: it is mounted for a flat half only, so the flat hook
 * (`useEnclosureGeometries`) runs for no other. It draws the half's bodies (`KeyboardHalfMesh`) and its wrist rest.
 *
 * The half builds whether or not it is shown: a half out of the viewport is still read, for its part of the board's
 * screws (the right half's keep-outs, the left half's set) (`show` gates the drawing only; `geometryProps.inPlay` gates its plate). Leaving the engine
 * clears what the hook published for the half (`flatHalfDataCleared`). The tenting wedge is built after the hook, from
 * what it built (`useHalfTentBody`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import type * as THREE from 'three';
import { flatHalfDataCleared, useGeometryStore } from '@/stores/geometryStore';
import { KeyboardHalfMesh, type KeyboardHalfMeshProps } from './KeyboardHalfMesh';
import { HalfWristRest } from './CaseMeshRenderer.halfWristRest';
import { useEnclosureGeometries } from './useEnclosureGeometries';
import { useHalfTentBody, type HalfTent } from './CaseMeshRenderer.tentBody';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries/useEnclosureGeometries.types';

export interface FlatCaseHalfProps {
  geometryProps: UseEnclosureGeometriesProps;
  transform: KeyboardHalfMeshProps['transform'];
  materials: KeyboardHalfMeshProps['materials'] & { activeWristMat: THREE.Material };
  visibility: KeyboardHalfMeshProps['visibility'];
  /** The wedge's angles the half stands at; null with the wedge off. */
  tent: HalfTent | null;
  /** The half is drawn (its viewport side is on). */
  show: boolean;
  /** The board the keys are from is not yet the board asked for: the half's bodies are not drawn. */
  boardLoading: boolean;
  wristRest: { isEnabled: boolean; isVisible: boolean; pair: boolean };
}

export const FlatCaseHalf: React.FC<FlatCaseHalfProps> = ({
  geometryProps, transform, materials, visibility, tent, show, boardLoading, wristRest,
}) => {
  const { side, floorDatumZ } = geometryProps;
  const geometries = useEnclosureGeometries(geometryProps);
  // After the whole half: the tent is no input of any stage of it.
  const tentBody = useHalfTentBody(side, tent, geometries);
  useEffect(() => () => useGeometryStore.setState(flatHalfDataCleared(side)), [side]);
  if (!show) return null;
  return (
    <>
      {!boardLoading && (
        <KeyboardHalfMesh
          side={side}
          transform={transform}
          geometries={geometries}
          materials={materials}
          visibility={visibility}
          tentBody={tentBody}
        />
      )}
      {/* The rest stands on the floor the half was built on, lowered by any raise for its bosses. */}
      <HalfWristRest
        side={side}
        transform={transform}
        footprint={geometries.enclosure.bottomOuterContour}
        floorDatumZ={geometries.enclosure.floorDatumZ ?? floorDatumZ}
        material={materials.activeWristMat}
        isEnabled={wristRest.isEnabled}
        isVisible={wristRest.isVisible}
        pair={wristRest.pair}
      />
    </>
  );
};
