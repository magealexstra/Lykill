/**
 * CaseMeshRenderer.halfWristRest -- one half's wrist rest, set in the desk frame: flush with the desk whatever the
 * tenting (`deskRotation` leaves it out). The rest is built from the half's walls' bottom outer loop and stands on
 * the floor the half was built on, in both engines.
 *
 * A one-body board with two rests (`pair`) mounts the same rest twice in the body's frame, the body's own slot and the
 * other slot of the board: the same mesh component, worker lane, export slot and selection as a split board's two
 * halves, the left slot's rest standing under the case's left half and the right slot's under its right.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import type * as THREE from 'three';
import { WristRestMesh } from './WristRestMesh';

export interface HalfWristRestProps {
  side: 'left' | 'right';
  transform: { position: [number, number, number]; deskRotation: [number, number, number] };
  /** The bottom outer loop of the half's walls; absent while the half has handed over none. */
  footprint: ReadonlyArray<{ x: number; y: number }> | undefined;
  floorDatumZ: number;
  material: THREE.Material;
  isEnabled: boolean;
  isVisible: boolean;
  /** The body is a one-body board's and the board builds two rests: this slot's and the other's. */
  pair?: boolean;
}

export const HalfWristRest: React.FC<HalfWristRestProps> = ({
  side, transform, footprint, floorDatumZ, material, isEnabled, isVisible, pair = false,
}) => {
  const slots: Array<'left' | 'right'> = pair ? [side, side === 'left' ? 'right' : 'left'] : [side];
  return (
  <group position={transform.position} rotation={transform.deskRotation}>
    {slots.map((slot) => (
      <WristRestMesh
        key={slot}
        side={slot}
        footprint={footprint}
        floorDatumZ={floorDatumZ}
        material={material}
        isEnabled={isEnabled}
        isVisible={isVisible}
        pair={pair}
      />
    ))}
  </group>
  );
};
