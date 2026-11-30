/**
 * The keycap models drawn on every key: the GLB of the board's keycap profile, row and width (Cherry, OEM, DSA,
 * XDA, MA, SA, MT3, DES, ChocV1), in a low-glare matte PBT material coloured and lit by the key's state.
 *
 * Strictly zero emojis.
 */

import React, { useMemo, useEffect } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { KeycapProfile } from '@/types/keyboardTypes';
import { isKnownKeycapProfile } from './keyModels.keyPart';
import { flatShadeIfNoNormals } from './keyModels.flatNormals';
import { capSpanMm } from '@/data/keyPitch';
import { getKeycapBaseWidth, getKeycapProfileHeight, getKeycapTopWidth } from '@/data/switchGeometry.figures';
import { FrustumFallback, ModelLoadBoundary } from './keyModels.loadBoundary';

interface KeycapModelProps {
  profile: KeycapProfile;
  row: number;
  aspect: number;
  /** The switch standard's pitch along the cap's long axis, mm: what each unit of `aspect` over 1 adds. */
  pitchMm: number;
  color: string;
  emissiveColor: string;
  emissiveIntensity: number;
}

/** The matte PBT finish: rough and non-metallic, so the cap does not wash out under the viewport's lights. */
const KEYCAP_ROUGHNESS = 0.88;
const KEYCAP_METALNESS = 0.03;

/** The asset folder of a profile whose lowercased name is not its folder's: ChocV1's is `choc_v1`, and its files
 * are named `key-choc-v1-<aspect>.glb` (the folder with its underscore a hyphen). */
const ASSET_FOLDER_OF_PROFILE: Readonly<Record<string, string>> = { chocv1: 'choc_v1' };

/** The GLB of a known profile's cap for the key's row and width. The profile is the `KeycapProfile` union's: a key
 * whose profile is not one draws no cap (`resolveKeyPart`'s `capRefusal`) and never reaches here. */
const resolveKeycapModelPath = (profile: KeycapProfile, row: number, aspect: number): string => {
  const normalized = profile.toLowerCase();

  const isUniform = ['dsa', 'xda', 'ma', 'chocv1'].includes(normalized);
  const aspectStr = aspect >= 1.8 ? '2' : aspect >= 1.4 ? '1.5' : aspect >= 1.2 ? '1.25' : '1';
  const rowNum = Math.min(5, Math.max(0, Math.round(row)));
  const folder = ASSET_FOLDER_OF_PROFILE[normalized] ?? normalized;
  const fileStem = folder.replace('_', '-');

  return isUniform
    ? `/assets/peripherals/keycaps/${folder}/caps/key-${fileStem}-${aspectStr}.glb`
    : `/assets/peripherals/keycaps/${folder}/caps/key-${fileStem}-${rowNum}-${aspectStr}.glb`;
};

const KeycapGLTF: React.FC<KeycapModelProps> = ({
  profile,
  row,
  aspect,
  color,
  emissiveColor,
  emissiveIntensity,
}) => {
  const modelPath = resolveKeycapModelPath(profile, row, aspect);
  const { scene } = useGLTF(modelPath);

  const { cloned, materials } = useMemo(() => {
    const mats: THREE.MeshStandardMaterial[] = [];
    const c = scene.clone(true);
    c.traverse((child: THREE.Object3D) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        flatShadeIfNoNormals(mesh);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mat = new THREE.MeshStandardMaterial({
          color,
          emissive: emissiveColor,
          emissiveIntensity,
          roughness: KEYCAP_ROUGHNESS,
          metalness: KEYCAP_METALNESS,
        });
        mesh.material = mat;
        mats.push(mat);
      }
    });
    return { cloned: c, materials: mats };
  }, [scene, color, emissiveColor, emissiveIntensity]);

  useEffect(() => {
    return () => {
      materials.forEach((mat) => mat.dispose());
    };
  }, [materials]);

  return <primitive object={cloned} />;
};

/** A cap whose model does not load, drawn as the frustum the keep-out plans: the profile's skirt and top widths (the
 * cap strike's getters), one pitch longer along the cap for each unit over 1, and the profile's height, on the skirt. */
const KeycapBox: React.FC<KeycapModelProps> = ({ profile, aspect, pitchMm, emissiveColor, emissiveIntensity }) => {
  const skirt = getKeycapBaseWidth(profile);
  const top = getKeycapTopWidth(profile);
  return (
    <FrustumFallback
      skirtX={capSpanMm(skirt, pitchMm, aspect)}
      skirtY={skirt}
      topX={capSpanMm(top, pitchMm, aspect)}
      topY={top}
      heightMm={getKeycapProfileHeight(profile)}
      glow={{ color: emissiveColor, intensity: emissiveIntensity }}
    />
  );
};

/** A key's cap on `side`'s half, whose collisions bar names a cap model that does not load, the cap drawn as its box;
 * `report` takes that line in place of the half's bar (`ModelLoadBoundary`). */
export const KeycapModelLoader: React.FC<KeycapModelProps & { side: 'left' | 'right'; report?: (line: string | null) => void }> = ({ side, report, ...props }) => (
  <ModelLoadBoundary
    side={side}
    report={report}
    subject={`the ${props.profile} keycap model ${resolveKeycapModelPath(props.profile, props.row, props.aspect)}`}
    fallback={() => <KeycapBox {...props} />}
  >
    <KeycapGLTF {...props} />
  </ModelLoadBoundary>
);

/** Starts loading the open board's keycap family: the profile's home-row 1u cap (`keyModels.boardPreload.ts`; the other rows and widths load as the keys draw them). A profile outside the app's has no family to load; the collisions bar names it. */
export const preloadKeycapModels = (profile: string): void => {
  if (!isKnownKeycapProfile(profile)) return;
  useGLTF.preload(resolveKeycapModelPath(profile, 2, 1));
};
