/**
 * TextureSwatch -- a rounded-edge square drawn in one texture (`types/keyboardTypes.texture.ts`): the row's token
 * colour, with the finish read off the row. An opaque row is flat; a metal row (metalness above `METAL_MIN`) carries
 * a soft highlight across its corner; a clear row (transmission above 0) is drawn at the row's opacity over a small
 * checker, so the checker shows through it. CSS only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { textureOf, type TextureId } from '@/types/keyboardTypes.texture';

/** Metalness above this reads as a metal finish. */
const METAL_MIN = 0.5;

/** One checker square's side, px. */
const CHECKER_SIZE_PX = 8;

/** The checker under a clear row: two squares of the type colours at low strength. */
const CHECKER_IMAGE =
  'repeating-conic-gradient(rgb(var(--nordic-pastel-rgb) / 0.5) 0% 25%, rgb(var(--nordic-wool-rgb) / 0.25) 0% 50%)';

interface TextureSwatchProps {
  textureId: TextureId;
  /** The square's side as a Tailwind size pair; the dropdown row's picture slot by default. */
  sizeClassName?: string;
}

export const TextureSwatch: React.FC<TextureSwatchProps> = ({ textureId, sizeClassName = 'w-10 h-10' }) => {
  const texture = textureOf(textureId);
  const clear = texture.transmission > 0;
  const metal = texture.metalness > METAL_MIN;
  return (
    <span
      aria-hidden="true"
      className={`relative block shrink-0 overflow-hidden rounded-lg border border-glacier/30 bg-forest ${sizeClassName}`}
      style={clear ? { backgroundImage: CHECKER_IMAGE, backgroundSize: `${CHECKER_SIZE_PX}px ${CHECKER_SIZE_PX}px` } : undefined}
    >
      <span className="absolute inset-0" style={{ backgroundColor: `var(${texture.colorToken})`, opacity: texture.opacity }} />
      {metal && <span className="absolute inset-0 bg-gradient-to-br from-pastel/40 via-transparent to-void/30" />}
    </span>
  );
};
