/**
 * PartPickerModal.corner -- THE FACE SELECTOR (`partPicker.corner.ts`) for a part whose mount has a second face: Face,
 * the face flush in its panel (the end face, the Pi 4's side, where no corner takes the other), and on a panel with corners Corner, the
 * panel it is seated against (None: the panel alone). Chip groups as the placement toggles are; the values are the
 * picker's own until Add or Apply. In a corner the two follow each other by the corner rule (`cornerPickChanged`). On a keyboard, which takes no corner seat, one line says the part mounts by its end
 * face and points to the Cutter for its other ports.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { TONE_FRAME, TOOL_THEME } from '@/components/common/toneSteps';
import { Toggle } from './PartPickerModal.placement';
import { cornerPickChanged, hasSecondFace, type CornerPick, type PickerCornerSeam } from './partPicker.corner';
import { mountFaceNameOf, type MountFaceChoice } from '../mountToWall/mountToWall.corner';
import type { SmidBoxFace } from '@/types/lykillSmid';
import type { WallPickerPart } from './partPicker.wallParts.types';

/** A name as a chip reads it: its first letter up. */
const titled = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

/** The corner chip `None`'s value. */
const NO_CORNER = 'none';

interface CornerSelectorProps {
  part: WallPickerPart;
  /** The place's corner seam; null on a keyboard. */
  seam: PickerCornerSeam | null;
  pick: CornerPick | null;
  onChange: (pick: CornerPick) => void;
}

/** The Face and Corner chips of a part with a second face, or the keyboard's line; nothing for a part with one face. */
export const CornerSelector: React.FC<CornerSelectorProps> = ({ part, seam, pick, onChange }) => {
  const spec = part.option.mount;
  if (!spec || !hasSecondFace(part)) return null;
  const endName = mountFaceNameOf(spec, 'end');
  const secondName = mountFaceNameOf(spec, 'second');
  if (seam === null || pick === null) {
    return (
      <div className={`shrink-0 border-t ${TONE_FRAME[TOOL_THEME.frame].card} px-3.5 py-2 text-xs text-wool`}>
        On a keyboard this part mounts by its {endName} face alone. To reach the ports on its {secondName} face, cut a hole
        for the wires with Create Hole (the Cutter).
      </div>
    );
  }
  const faces: readonly { value: MountFaceChoice; label: string }[] = [
    { value: 'end', label: titled(endName) }, { value: 'second', label: titled(secondName) },
  ];
  const corners: readonly { value: string; label: string }[] = [
    ...seam.corners.map((c) => ({ value: c, label: titled(c) })), { value: NO_CORNER, label: 'None' },
  ];
  return (
    <div className={`shrink-0 border-t ${TONE_FRAME[TOOL_THEME.frame].card} px-3.5 pt-3 flex flex-wrap items-center gap-x-4 gap-y-2`}>
      <Toggle
        label="Face"
        info={`The face of the part flush in its panel, its ports cut through it. ${titled(endName)} by default; ${secondName} as the choice. In a corner the part stands upright with one face primary: picking the other face moves it to the panel's other corner.`}
        options={faces}
        value={pick.face}
        onChange={(face) => onChange(cornerPickChanged(part, seam, pick, { face }))}
      />
      {seam.corners.length > 0 && (
        <Toggle
          label="Corner"
          info="The panel the part's other face meets: the part snaps into that corner, its other face flush on that panel's outside and both panels cut for their ports, with the face that stands it upright there primary. It slides up and down the corner between the corner blocks. None: the part stands in its own panel alone."
          options={corners}
          value={pick.corner ?? NO_CORNER}
          onChange={(corner) => onChange(cornerPickChanged(part, seam, pick, { corner: corner === NO_CORNER ? null : corner as SmidBoxFace }))}
        />
      )}
    </div>
  );
};
