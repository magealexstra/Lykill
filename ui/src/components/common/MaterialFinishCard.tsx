/**
 * MaterialFinishCard -- the one card every piece that wears a texture uses (the plate, the baseplate, the walls, the
 * wrist rest, the tenting wedge): a slider card titled "Material and Finish", cobalt (a system edit), holding the one
 * texture dropdown (`TextureDropdown`) on the one texture list (`types/keyboardTypes.texture.ts`). A piece that can
 * follow the case's texture (the tenting wedge) passes the texture it follows and gets a leading "Follows the case" row;
 * picking it gives `undefined`. The card holds no state: the caller writes the pick to its own field and puts it back
 * on Reset. A texture is a look: no build reads it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Layers } from 'lucide-react';
import type { TextureId } from '@/types/keyboardTypes.texture';
import { SliderCard } from './SliderCard';
import { TextureDropdown } from './TextureDropdown';

const CARD_INFO =
  'The material the piece is shaded as: its colour, how rough or metallic it is, and whether light passes through it. A texture is a look only; nothing about the build changes. Reset returns the texture to a new board\'s.';

/** A piece with a texture of its own, or one that can also follow the case's (`follows`, the case's texture). */
type MaterialFinishPick =
  | { value: TextureId; onPick: (id: TextureId) => void; follows?: undefined }
  | { value: TextureId | undefined; onPick: (id: TextureId | undefined) => void; follows: TextureId };

type MaterialFinishCardProps = MaterialFinishPick & {
  /** What is particular to the piece, after the card's own description. */
  detail?: string;
  onReset: () => void;
};

export const MaterialFinishCard: React.FC<MaterialFinishCardProps> = (props) => {
  const pick = (id: TextureId | undefined): void => {
    if (props.follows !== undefined) props.onPick(id);
    else if (id !== undefined) props.onPick(id);
  };
  return (
    <SliderCard
      title="Material and Finish"
      icon={Layers}
      info={{ content: props.detail ? `${CARD_INFO} ${props.detail}` : CARD_INFO }}
      colorTheme="cobalt"
      onReset={props.onReset}
    >
      <TextureDropdown value={props.value} follows={props.follows} onPick={pick} />
    </SliderCard>
  );
};
