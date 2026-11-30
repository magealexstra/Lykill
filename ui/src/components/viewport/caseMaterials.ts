/**
 * The textures' materials, plus the brass insert and rubber foot materials.
 *
 * A texture (`TEXTURES`, `types/keyboardTypes.texture.ts`) is one material for every piece that wears it, built by
 * the one builder `textureMaterial` as three's physical material: its colour is a `--texture-*` token read off the
 * document root with `readGraphToken` (three.js cannot resolve `var(...)`), one colour on every theme; its roughness,
 * metalness, transmission and opacity are the row's; the colour is held down by its brightness so it lands near the
 * swatch under the studio's lights (`litColorOf`). A row with transmission 0 and opacity 1 draws as an opaque
 * finish. The transmission's depth (`thickness`) is the piece's own thickness in millimetres, passed by the piece.
 * The baseplate's variant draws its front face only and is offset away from the sidewall, so the two do not fight
 * over the same depth.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { textureOf, type TextureId } from '@/types/keyboardTypes.texture';
import { useThemeStore } from '@/stores/themeStore';
import { readGraphToken } from './caseMaterials.tokens';

/** The material of a texture on a piece `thicknessMm` thick: every row, opaque or clear, is one physical material. */
/**
 * How much of a texture's brightness the lit colour gives up: the studio's lights (`canvasShell.scene.tsx`) lift every
 * colour by about the same factor, which is what keeps a dark print readable and what pushes a light one past white.
 * The curve holds the lift for the dark tokens and takes it away in proportion to brightness, so a light token lands
 * near the swatch's colour under the same lights. One number: 0 is the token as it is, 1 holds a white token to black.
 */
const LIT_HOLD = 0.7;

/** The token's colour as the material wears it under the studio's lights (see `LIT_HOLD`). */
function litColorOf(token: string): THREE.Color {
  const color = new THREE.Color(readGraphToken(token));
  const luma = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  return color.multiplyScalar(1 - LIT_HOLD * luma);
}

function textureMaterial(id: TextureId, thicknessMm: number): THREE.MeshPhysicalMaterial {
  const row = textureOf(id);
  return new THREE.MeshPhysicalMaterial({
    color: litColorOf(row.colorToken),
    roughness: row.roughness,
    metalness: row.metalness,
    transmission: row.transmission,
    thickness: thicknessMm,
    opacity: row.opacity,
    transparent: row.opacity < 1,
    side: THREE.DoubleSide,
  });
}

/** The material of a texture: the case, the plate, the wrist rest and the tenting wedge wear it; `thicknessMm` is the
 * piece's own thickness. */
export function useTextureMaterial(id: TextureId, thicknessMm: number): THREE.Material {
  return useMemo(() => textureMaterial(id, thicknessMm), [id, thicknessMm]);
}

/** The baseplate's material of a texture; `thicknessMm` is the baseplate's own thickness. An opaque texture draws
 * its front face only, with a polygon offset against the sidewall; a clear one draws both faces, as the old frosted
 * acrylic did: the back face is the second tinted layer that gives the slab its depth of colour (front-side alone it
 * reads clear). */
export function useBaseplateTextureMaterial(id: TextureId, thicknessMm: number): THREE.Material {
  return useMemo(() => {
    const material = textureMaterial(id, thicknessMm);
    const row = textureOf(id);
    if (row.transmission === 0 && row.opacity === 1) {
      material.side = THREE.FrontSide;
      material.polygonOffset = true;
      material.polygonOffsetFactor = 1.0;
      material.polygonOffsetUnits = 1.0;
    }
    return material;
  }, [id, thicknessMm]);
}

/** The brass inserts; `--nordic-action-info` is theme-scoped, so the material is rebuilt on a theme change. */
export function useBrassMaterial(): THREE.Material {
  const theme = useThemeStore((s) => s.theme);
  return useMemo(() => {
    void theme;
    return new THREE.MeshStandardMaterial({
      color: readGraphToken('--nordic-action-info'),
      roughness: 0.25,
      metalness: 0.92,
      side: THREE.DoubleSide,
    });
  }, [theme]);
}

export function useRubberFootMaterial(): THREE.Material {
  return useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: readGraphToken('--key-default'),
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
  }, []);
}
