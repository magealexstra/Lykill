/**
 * PartPickerModal.cap -- the picker's cap tiles, in the Selected panel beside the socket's: the cap STYLE (the keycap
 * profile) and the cap SIZE (the sizes, the orientation selector on top of them), each opening a sideways strip as the
 * socket tile does and each reading MIXED where the keys an edit goes to differ. The sizes are the
 * models the profile has (`partPicker.caps.ts`): the selected part's cap, else, under a mixed selection, the board's
 * profile, the sizes the keys hold among them. The styles are the roster in `partPicker.profiles.ts`, a
 * style the PCB's pitch refuses left out. Nothing is written here: the hook gives the picks the modal commits, `capSlotsOf` the tiles.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useState } from 'react';
import { KEYCAP_PROFILES, capFitReason } from './partPicker.profiles';
import { isRotaryFamily } from '@/components/viewport/keyModels/keyModels.rotaryParts';
import type { KeycapProfile } from '@/types/keyboardTypes';
import {
  capAxisOf, capLabel, capOfAxis, capOfValue, capSizes, capUnitsOf, capValue, type CapAxis, type CapSize,
} from './partPicker.caps';
import type { PickerPart, PickerSocket } from './partPicker.parts';
import type { PickerSelection } from './partPicker.selection';
import type { SocketSlot } from './partPicker.sockets';

const CAP_SIZE_INFO =
  'The size of the keycap on the selected keys (with none selected, on every key of the part tapped). Only the sizes '
  + 'the cap profile has models for are listed, and the sizes the keys hold. A size grows along the row (Horizontal) or '
  + 'along the column (Vertical, as the dactyl thumbs): choose the orientation, then the size. A cap that strikes the '
  + 'case or a neighbour is named by the collisions bar.';

const CAP_STYLE_INFO =
  'The keycap profile. With keys selected, a style chosen here is those keys\' own; with none selected it sets every key '
  + 'on the board, and the board\'s default with them. On a PCB board a style whose cap would run into its neighbour at the PCB\'s '
  + 'pitch is not listed.';

/** The cap tiles' reading and the picks made in them. */
export interface CapPick {
  /** The units listed, ascending; empty when the part has no cap. */
  sizes: number[];
  /** The units shown ('' under MIXED) and the orientation shown. */
  shownUnits: string;
  axis: CapAxis;
  /** The size label the info panel shows (`Mixed` under MIXED); '' when there is no size to show. */
  sizeName: string;
  /** The size chosen in the dropdown when it differs from what the keys hold; null otherwise. */
  sizeToApply: CapSize | null;
  /** Whether the tiles are offered: not where the part or the keys are rotary, which wear no cap. */
  hasCap: boolean;
  /** Whether there is no key an edit would go to (nothing selected, no part of the board tapped). */
  noKeys: boolean;
  /** The style shown ('' under MIXED) and the roster offered. */
  shownStyle: KeycapProfile | '';
  styles: readonly { id: KeycapProfile; name: string }[];
  /** The style chosen when it differs from what the keys wear; null otherwise. */
  styleToApply: KeycapProfile | null;
  setUnits: (units: number) => void;
  setAxis: (axis: CapAxis) => void;
  setStyle: (style: KeycapProfile) => void;
  /** Forgets what was chosen. */
  clear: () => void;
}

/** The cap tiles' state over the keys' reading: `part` and `socket` are those shown in the info panel. */
export function useCapPick(selection: PickerSelection, part: PickerPart | undefined, socket: PickerSocket | undefined): CapPick {
  const [selCap, setSelCap] = useState<string | null>(null);
  const [selStyle, setSelStyle] = useState<KeycapProfile | null>(null);
  const [axisPick, setAxisPick] = useState<CapAxis>('horizontal');

  const sizes = capSizes(part?.id, socket?.id, selection.board, selection.heldCaps, selStyle ?? undefined);
  // A size chosen for another part or style that this one does not list is not carried over.
  const chosen = selCap !== null && sizes.includes(capUnitsOf(capOfValue(selCap))) ? selCap : null;
  const shown = chosen ?? (selection.cap.mixed ? '' : selection.cap.value ?? '');
  const shownSize = shown === '' ? null : capOfValue(shown);
  // The orientation: the shown size's axis; a 1u cap, or none shown (MIXED), keeps the one last chosen.
  const axis: CapAxis = shownSize === null || (shownSize.unitWidth === 1 && shownSize.unitHeight === 1) ? axisPick : capAxisOf(shownSize);
  const shownUnits = shownSize === null ? '' : String(capUnitsOf(shownSize));

  // The tiles are always offered; they are absent only where the keys it sets wear no cap (a rotary part, or rotary keys alone).
  const noKeys = selection.targetCount === 0;
  const hasCap = !(part !== undefined && isRotaryFamily(part.id))
    && (noKeys || selection.style.mixed || selection.style.value !== undefined);
  // The style the pick sets reads as the cap size does: the selected keys' (every key on the board's with none selected),
  // MIXED where they differ.
  const shownStyle = selStyle ?? (selection.style.mixed ? '' : selection.style.value ?? selection.board.keycapProfile);
  const styles = KEYCAP_PROFILES.filter((p) => p.id === shownStyle || !selection.mode.pcb || capFitReason(p.id, selection.pitch) === null);

  return {
    sizes,
    shownUnits,
    axis,
    sizeName: sizes.length === 0 || (noKeys && shownSize === null) ? '' : shownSize === null ? 'Mixed' : capLabel(shownSize),
    sizeToApply: chosen !== null && (selection.cap.mixed || selection.cap.value !== chosen) ? capOfValue(chosen) : null,
    hasCap,
    noKeys,
    shownStyle,
    styles,
    styleToApply: selStyle !== null && (selection.style.mixed || selection.style.value !== selStyle) ? selStyle : null,
    setUnits: (units) => setSelCap(capValue(capOfAxis(units, axis))),
    setAxis: (next) => {
      setAxisPick(next);
      if (shownUnits !== '' && Number(shownUnits) > 1) setSelCap(capValue(capOfAxis(Number(shownUnits), next)));
    },
    setStyle: setSelStyle,
    clear: () => {
      setSelCap(null);
      setSelStyle(null);
    },
  };
}

/** The two cap tiles of the Selected panel, the cap style then the cap size, as slots the socket tile's machinery draws
 * (the size's only where the part lists sizes); none where the keys wear no cap. */
export function capSlotsOf(cap: CapPick): SocketSlot[] {
  if (!cap.hasCap) return [];
  const slots: SocketSlot[] = [{
    owner: 'cap-style',
    choices: cap.styles.map((p) => ({ id: p.id, label: p.name, thumbPath: '', fits: false })),
    value: cap.shownStyle === '' ? null : cap.shownStyle,
    onPick: (id) => cap.setStyle(id as KeycapProfile),
    text: { label: 'Cap style', info: CAP_STYLE_INFO, blank: '', chips: [] },
  }];
  if (cap.sizes.length > 0) {
    slots.push({
      owner: 'cap-size',
      choices: cap.sizes.map((units) => ({ id: String(units), label: `${units}u`, thumbPath: '', fits: false })),
      value: cap.shownUnits === '' && !cap.noKeys ? null : cap.shownUnits,
      onPick: (id) => cap.setUnits(Number(id)),
      text: {
        label: 'Cap size',
        info: CAP_SIZE_INFO,
        blank: 'No keys',
        chips: (['horizontal', 'vertical'] as const).map((axis) => ({
          id: axis,
          label: axis === 'horizontal' ? 'Horizontal' : 'Vertical',
          title: axis === 'horizontal' ? 'The cap grows along the row' : 'The cap grows along the column',
          active: cap.axis === axis,
          onPick: () => cap.setAxis(axis),
        })),
      },
    });
  }
  return slots;
}
