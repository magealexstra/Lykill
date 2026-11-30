/**
 * A switch model as a key draws it: one clone of the loaded scene with every mesh dressed in the part material, and,
 * when its key is selected, colliding, short of its clearance or on a thin web, a tinted copy of that material that glows in the key
 * palette's colours (`useKeyPaletteTokens`), the same colours the cap above it wears. The part material is the
 * caller's to dispose; the tinted copies belong to the clone and are disposed with it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useKeyPaletteTokens, type KeyPaletteTokens } from './keyModels.paletteTokens';
import { flatShadeIfNoNormals } from './keyModels.flatNormals';

export interface ModelHighlight {
  isSelected: boolean;
  isColliding: boolean;
  /** Close to another body without touching it (amber). */
  isClearanceDeficit?: boolean;
  isThinWeb: boolean;
}

/** The glow a highlight casts on a model: its emissive colour and intensity. */
export interface ModelGlow {
  color: string;
  intensity: number;
}

/** Selected outranks colliding outranks short of clearance outranks thin web, in the glow's colour and its intensity;
 * `null` when none is set. */
export function highlightGlowOf(tokens: KeyPaletteTokens, { isSelected, isColliding, isClearanceDeficit = false, isThinWeb }: ModelHighlight): ModelGlow | null {
  if (isSelected) return { color: tokens.selected, intensity: 0.35 };
  if (isColliding) return { color: tokens.colliding, intensity: 0.7 };
  if (isClearanceDeficit) return { color: tokens.deficit, intensity: 0.6 };
  if (isThinWeb) return { color: tokens.thinWeb, intensity: 0.45 };
  return null;
}

export function useHighlightedScene(
  scene: THREE.Object3D,
  partMaterial: THREE.Material,
  { isSelected, isColliding, isClearanceDeficit = false, isThinWeb }: ModelHighlight,
): THREE.Object3D {
  const tokens = useKeyPaletteTokens();
  const { cloned, materials } = useMemo(() => {
    const mats: THREE.Material[] = [];
    const c = scene.clone(true);
    const glow = highlightGlowOf(tokens, { isSelected, isColliding, isClearanceDeficit, isThinWeb });
    const tinted = (mat: THREE.Material, { color, intensity }: ModelGlow): THREE.Material => {
      const m = mat.clone();
      if ('emissive' in m && m.emissive instanceof THREE.Color) {
        m.emissive = new THREE.Color(color);
        if ('emissiveIntensity' in m) (m as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
      }
      mats.push(m);
      return m;
    };

    c.traverse((child: THREE.Object3D) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mesh = child;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      flatShadeIfNoNormals(mesh);
      mesh.material = glow ? tinted(partMaterial, glow) : partMaterial;
    });
    return { cloned: c, materials: mats };
  }, [scene, partMaterial, isSelected, isColliding, isClearanceDeficit, isThinWeb, tokens]);

  useEffect(() => {
    return () => {
      materials.forEach((mat) => mat.dispose());
    };
  }, [materials]);

  return cloned;
}
