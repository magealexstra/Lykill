/**
 * The titles of the Part Picker's Apply and Add buttons: what the button does when it can, the reason when it cannot.
 * Pure text over the picker's state (`PartPickerModal.tsx` computes the state).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { BOARD_PART_SPECS } from '@/data/wallPartKinds';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { PickerPart, PickerSocket } from './partPicker.parts';
import type { PickerSelection, PickerSource } from './partPicker.selection';
import type { WallPickerPart } from './partPicker.wallParts.types';
import type { KeyTap } from './PartPickerModal.keyPick';
import type { pickedNeitherPlan } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches.neitherPick';

interface ApplyTitleState {
  source: PickerSource | undefined;
  placeName: string;
  selection: Pick<PickerSelection, 'count' | 'targetCount'>;
  selPart: KeyTap['part'];
  chosenWall: WallPickerPart | undefined;
  wallRefusal: string | null;
  wallApplies: boolean;
  differs: boolean;
  replacing: PartInstance | null;
  replacingName: string;
  applyPlaceRefusal: string | null;
  /** The footprint zone Apply would put the part on. */
  target: { name: string } | null;
  /** The board's parts of the kind tapped. */
  ofKind: readonly PartInstance[];
}

/** The Apply button's title. */
export function applyTitleOf(s: ApplyTitleState): string {
  const { source, placeName, selection, selPart, chosenWall, replacing, target, ofKind } = s;
  const wallName = chosenWall ? BOARD_PART_SPECS[chosenWall.kind].name : '';
  const applyRefusal = ((): string => {
    if (!chosenWall) return '';
    if (chosenWall.kind === 'pcbEncoder') return `Apply: the PCB's encoders already take this ${wallName} as chosen`;
    if (replacing) return s.applyPlaceRefusal ?? `Apply: the ${s.replacingName} already is this ${wallName} as chosen`;
    if (target) return `Apply: nothing stands on ${target.name} yet; use Add`;
    return ofKind.length === 0
      ? `Apply: ${placeName} holds no ${wallName} to edit; use Add`
      : `Apply: ${placeName} holds ${ofKind.length} of this kind; select which one in the viewport`;
  })();
  return chosenWall
    ? s.wallRefusal ?? (s.wallApplies
      ? (chosenWall.kind === 'pcbEncoder' ? `Set the PCB's encoders to this ${wallName}` : `Put this ${wallName} in the place of the selected ${s.replacingName}`)
      : applyRefusal)
    : s.differs ? (source ? 'Apply the changes to the selected switch' : 'Apply the changes to the keys')
    : selection.targetCount === 0
    ? (source ? `Apply changes a switch: select one on ${placeName}` : selection.count === 0 && selPart !== null
      ? 'Apply: no key on the board holds this part; select keys in the viewport to change them to it'
      : 'Apply changes keys: select keys in the viewport, or tap the part the board uses')
    : source ? 'Apply: the switch already is this' : 'Apply: the keys already hold this';
}

interface AddTitleState {
  source: PickerSource | undefined;
  placeName: string;
  selPart: KeyTap['part'];
  chosenPart: PickerPart | undefined;
  /** The switch tapped and its socket, where Add puts a new key of it. */
  keyAddPick: { part: PickerPart['id']; socket: PickerSocket['id'] } | null;
  keyAddPlan: ReturnType<typeof pickedNeitherPlan> | null;
  /** The wall part the info panel shows, which Add acts on. */
  shownInfoWall: WallPickerPart | undefined;
  wallAdds: boolean;
  addWallRefusal: string | null;
  addSeat: { target: { name: string } | null; addRefusal: string | null };
}

/** The Add button's title. */
export function addTitleOf(s: AddTitleState): string {
  const { source, placeName, chosenPart, keyAddPick, keyAddPlan, shownInfoWall, wallAdds, addSeat } = s;
  if (keyAddPick && source && chosenPart) return `Add a new ${chosenPart.name} on ${placeName}, nearest its centre clear of the parts already there, with its standard's own cap at 1u`;
  if (keyAddPlan && chosenPart) {
    return keyAddPlan.ok
      ? `Add a new ${chosenPart.name} key to the board as a neither key, above the outermost column (xpi, else pi), on the halves the header names`
      : `Add: ${keyAddPlan.reason}`;
  }
  const addName = shownInfoWall ? BOARD_PART_SPECS[shownInfoWall.kind].name : '';
  if (wallAdds && source) return `Add a new ${addName} on ${placeName}, nearest its centre clear of the parts already there`;
  if (wallAdds) return addSeat.target ? `Add a new ${addName} on ${addSeat.target.name}, on the halves chosen` : `Add a new ${addName} to the board, at its landing point, on the half chosen`;
  if (shownInfoWall) return s.addWallRefusal ?? addSeat.addRefusal ?? 'Add: a PCB board\'s encoders are the PCB\'s records and take one pick; use Apply';
  return s.selPart !== null ? 'Add places a part of the board; a switch or socket on keys is set with Apply' : 'Add: tap a part of the board first';
}
