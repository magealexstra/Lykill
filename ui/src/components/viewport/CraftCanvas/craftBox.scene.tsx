/**
 * craftBox.scene.tsx -- what the craft scene draws of a box besides its panels: the baseplate (`craftBox.hook.ts`), a
 * body of its own at its frame (`craftBox.frames.ts`): assembled, inside the walls where it is built; in the net, beyond
 * the right panel, turned over. It is drawn in the keyboard's baseplate material (the keyboard store read, never written),
 * only at the box's Hardware stage, and the HUD's Base chip hides it. The corner blocks are the front's and the back's, drawn
 * with them (`craftPanel.scene.tsx`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useCraftStore } from '@/stores/craftStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { LykillSmid } from '@/types/lykillSmid';
import { useBaseplateTextureMaterial } from '../caseMaterials';
import { BASEPLATE_THICKNESS_MM } from '@/data/baseplateStack';
import { netBaseplateFrameOf } from './craftBox.frames';

/** A box's baseplate, in the net or assembled by the HUD's swap, once the header's Hardware pill is on; nothing before
 * it, and nothing for a Panel. */
export const CraftBoxNodes: React.FC<{ craft: LykillSmid; baseplate: THREE.BufferGeometry | null }> = ({ craft, baseplate }) => {
  const boxView = useCraftStore((s) => s.boxView);
  const hardware = useCraftStore((s) => s.stage === 'hardware');
  const isBaseShown = useCraftStore((s) => s.shown.base);
  const material = useBaseplateTextureMaterial(useKeyboardStore((s) => s.baseplateMaterial), BASEPLATE_THICKNESS_MM);
  const isFlat = boxView === 'flat';
  const frame = useMemo(() => (isFlat ? netBaseplateFrameOf(craft) : new THREE.Matrix4()), [craft, isFlat]);
  // A geometry replaced or unmounted is freed once the scene has stopped drawing it.
  useEffect(() => () => baseplate?.dispose(), [baseplate]);
  if (craft.kind !== 'box' || !hardware || baseplate === null) return null;
  return (
    <group matrixAutoUpdate={false} matrix={frame} visible={isBaseShown}>
      <mesh geometry={baseplate} material={material} castShadow receiveShadow />
    </group>
  );
};
