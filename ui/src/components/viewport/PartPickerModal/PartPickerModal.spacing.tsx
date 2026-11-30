/**
 * PartPickerModal.spacing -- the "Use switch spacing" checkbox of the Selected panel, shown when a switch is the part
 * shown. It is the project's `remapToSwitchPitch` flag: on, the layout is scaled to the chosen switch's pitch,
 * as if the board had been designed for it; off (the default), every key stays where the board puts it. Like the rest
 * of the picker it changes nothing until Apply, which writes the flag in the pick's undo step. A save then bakes the
 * switch change into the file (`partPicker.rescale.ts`). A PCB-tier board never scales, so it has no checkbox; a board
 * whose file sets the pose shows it greyed, with its reason on the popover.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { isPcbTierBoard } from '@/data/boardLoader';
import { useBoardStore } from '@/stores/boardStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { fileSetsPose } from '@/types/lykillBoard';
import type { PickerPart } from './partPicker.parts';

const SPACING_INFO =
  "Scale the layout to the chosen switch's pitch, as if the board had been designed for it; off, every key stays where the board puts it. "
  + 'It applies to the whole board, and it takes effect when you press Apply.';
const SPACING_OFF_INFO =
  `${SPACING_INFO} It is off on this board: its file sets where every key stands, so there is no layout to scale.`;

/** The checkbox's reading and the choice made in it. */
export interface SpacingPick {
  /** Whether the checkbox is offered: a switch is shown and the board is not a PCB-tier one. */
  offered: boolean;
  /** Whether the file sets the pose (nothing to scale): the checkbox is greyed. */
  disabled: boolean;
  /** The state shown: what was chosen, else the project's flag. */
  checked: boolean;
  /** The state to apply when it differs from the project's flag; null otherwise. */
  toApply: boolean | null;
  set: (on: boolean) => void;
  /** Forgets what was chosen. */
  clear: () => void;
}

/** The checkbox's state over the project's flag; `part` is the part the Selected panel shows. */
export function useSpacingPick(part: PickerPart | undefined): SpacingPick {
  const board = useBoardStore((s) => s.activeBoard);
  const held = useKeyboardStore((s) => s.remapToSwitchPitch);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const disabled = Boolean(board && fileSetsPose(board));
  const checked = disabled ? held : chosen ?? held;
  return {
    offered: part?.kind === 'switch' && Boolean(board) && !isPcbTierBoard(board?.id),
    disabled,
    checked,
    toApply: !disabled && chosen !== null && chosen !== held ? chosen : null,
    set: setChosen,
    clear: () => setChosen(null),
  };
}

/** The checkbox with its description on an info popover. */
export const SpacingToggle: React.FC<{ spacing: SpacingPick }> = ({ spacing }) => (
  <div className="flex items-center justify-between gap-2">
    <label htmlFor="picker-use-switch-spacing" className="flex items-center gap-2 font-mono text-2xs text-wool cursor-pointer">
      <input
        id="picker-use-switch-spacing"
        name="useSwitchSpacing"
        type="checkbox"
        checked={spacing.checked}
        disabled={spacing.disabled}
        onChange={(e) => spacing.set(e.target.checked)}
        className="accent-cobalt disabled:opacity-30 disabled:cursor-not-allowed"
      />
      <span>Use switch spacing</span>
    </label>
    <InfoPopover title="Use switch spacing" content={spacing.disabled ? SPACING_OFF_INFO : SPACING_INFO} />
  </div>
);
