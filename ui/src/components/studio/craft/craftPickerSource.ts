/**
 * craftPickerSource.ts -- the one part picker's source on a craft's chosen panel, handed to `PartPickerModal` through
 * its source prop, its five seams (`partPicker.selection.ts` `PickerSource`). Its keys are the switches of the selection
 * set on the chosen panel (`craftKeySelectionOf`, `craftGroupIdsOf`); the chosen panel's other parts, the selected one among them; no MCU fit
 * yet; no switch spacing (a craft has no key pitch); no board. The cards are the catalog parts a faceplate takes (the
 * button sockets among them, a rotary part as a part of the panel) and the switch standards. A SWITCH tapped, Add puts a
 * new switch of it in the socket shown on the chosen panel with its standard's own cap at 1u (`addCraftSwitch`), and
 * Apply (Change Switch) makes every switch of the set the standard, socket, cap style and cap size picked
 * (`pickCraftSwitches`), one undo step. ADD puts the part picked on the chosen panel at its
 * centre, unturned, and selects it; APPLY makes the selected part the part and socket picked, where it stands; REMOVE
 * takes it off. Each is one undo step of the craft's history. A part whose mount has a second face takes the face
 * selector's choice (`partPicker.corner.ts`): the chosen panel's corners are the seam's, a box's wall panel's two, with
 * the corner rule's upright face at each (`cornerUprightFaceOf`), and Add and Apply write the corner and the primary
 * face picked, the part then seated and held at its corner. The CREATE HOLE card's
 * seam (`PickerHoleSeam`) is the chosen panel's: its one face that panel, Place Hole a new hole at its centre, selected,
 * the shape and size and Remove on the selected hole, each one undo step (`craftPlacing.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { SMID_CORNERS_OF, isSmidSwitch, type SmidBoxFace, type SmidPart, type SmidSwitchPart } from '@/types/lykillSmid';
import { NO_PLACEMENT } from '@/data/wallPartKinds';
import { switchPitchMm } from '@/data/keyPitch';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { LykillKeySocket } from '@/types/lykillBoard.keyPart';
import { sharedField } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';
import {
  NO_KEYS_SELECTION, type PickerSelection, type PickerSource,
} from '@/components/viewport/PartPickerModal/partPicker.selection';
import { STANDARD_ORDER, type PickerMode } from '@/components/viewport/PartPickerModal/partPicker.parts';
import { capOfValue, capValue } from '@/components/viewport/PartPickerModal/partPicker.caps';
import { ROTARY_PART_KIND, wallPickerPartOf } from '@/components/viewport/PartPickerModal/partPicker.wallParts';
import type { PickerEntry } from '@/components/viewport/PartPickerModal/partPicker.categories';
import { takesFaceplate } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import { cornerUprightFaceOf } from '@/components/viewport/CraftCanvas/craftPanel.corner';
import { panelOf, withPartRemoved, withPartReplaced } from './craftPartEdits';
import {
  addCraftHole, addCraftPart, addCraftSwitch, choiceOf, cornerPickHeld, deleteSelectedCraftHole, panelNameOf, pickCraftSwitches,
  shapeCraftHole,
} from './craftPlacing';

/** A craft's part as the picker reads the parts of a place: set in the faceplate of a place with one body. */
function asInstance(part: SmidPart): PartInstance {
  return {
    id: part.id, kind: part.kind, type: part.type, ...(part.socket !== undefined ? { socket: part.socket } : {}),
    halves: 'both', mount: 'top', components: 'up', cut: true, faceplate: true,
  };
}

/** A card as a craft lists it: narrowed to the parts a faceplate takes (a rotary part as a part of the panel), or null;
 * a switch's card as it is. */
function faceplateEntryOf(entry: PickerEntry): PickerEntry | null {
  if (entry.source === 'wall') {
    const parts = entry.group.parts.filter((p) => takesFaceplate(p.option));
    if (parts.length === 0) return null;
    return parts.length === entry.group.parts.length ? entry : { ...entry, group: { ...entry.group, parts } };
  }
  if (entry.part.kind === 'switch') return entry;
  const rotary = wallPickerPartOf(`${ROTARY_PART_KIND}:${entry.part.id}`);
  return rotary && takesFaceplate(rotary.option) ? entry : null;
}

/** What a craft lets a switch take: every switch standard, no PCB, and no key pitch to hold a socket to, so no socket is
 * refused for its pitch (as `socketVariantForMode` reads a board with none). */
const CRAFT_KEY_MODE: PickerMode = { pcb: false, standards: STANDARD_ORDER, boardPitchMm: Infinity };

/** The picker's keys on panel `face`: the switches `switches` of the selection set there, every one a pick sets
 * (`pickCraftSwitches`), read as a keyboard's selected keys are (the standard, socket, cap and style each shared or
 * MIXED; the fit read against the first, the set's anchor where it is a switch); with none, no key, every standard
 * offered. */
function craftKeySelectionOf(face: SmidBoxFace, switches: readonly SmidSwitchPart[]): PickerSelection {
  const first = switches[0];
  if (first === undefined) return { ...NO_KEYS_SELECTION, mode: CRAFT_KEY_MODE };
  const caps = switches.map(capValue);
  return {
    count: switches.length,
    targetCount: switches.length,
    boardParts: new Set(),
    part: sharedField(switches.map((sw) => sw.type)),
    socket: sharedField(switches.map((sw) => sw.socket as LykillKeySocket)),
    cap: sharedField(caps),
    heldCaps: [...new Set(caps)].map(capOfValue),
    style: sharedField(switches.map((sw) => sw.keycapProfile)),
    mode: CRAFT_KEY_MODE,
    board: { switchType: first.type, socketVariant: first.socket, keycapProfile: first.keycapProfile },
    pitch: switchPitchMm(first.type),
    pick: (pick) => pickCraftSwitches(face, switches.map((sw) => sw.id), pick),
  };
}

/**
 * The picker's source while a craft is open, on its chosen panel (no parts while its file loads or was refused);
 * undefined with no craft open, where the picker reads the keyboard. The Edit menu's Change Switch and the edit bar's
 * hand it to the one picker.
 */
export function useCraftPickerSource(): PickerSource | undefined {
  const kind = useCraftStore((s) => s.open?.kind ?? null);
  const file = useCraftStore((s) => s.open?.file ?? null);
  const face = useCraftStore((s) => s.chosenPanel);
  const selectedId = useCraftStore((s) => s.selectedPartId);
  const setIds = useCraftStore(useShallow(craftGroupIdsOf));
  const selectedHoleId = useCraftStore((s) => s.selectedHoleId);
  const holeDraft = useCraftStore((s) => s.holeDraft);
  return useMemo(() => {
    if (kind === null) return undefined;
    const own = file === null ? [] : panelOf(file, face).parts;
    // The switches are the picker's keys; the panel's other parts its parts.
    const parts = own.filter((p) => !isSmidSwitch(p)).map(asInstance);
    const selectedOwn = own.find((p) => p.id === selectedId);
    // The keys a pick sets: every switch of the selection set, in its order.
    const switches = setIds.flatMap((id) => own.filter((p): p is SmidSwitchPart => p.id === id && isSmidSwitch(p)));
    const hole = file === null ? null : panelOf(file, face).cutter?.find((h) => h.id === selectedHoleId) ?? null;
    const holder = panelNameOf(kind, face);
    return {
      selection: craftKeySelectionOf(face, switches),
      addKey: (pick) => { addCraftSwitch(pick); },
      wall: {
        parts,
        selected: parts.find((p) => p.id === selectedId) ?? null,
        encoderType: 'none',
        encoderPlacement: NO_PLACEMENT,
        encoderSocket: '',
        // A craft's part takes no placement but the face selector's: it stands in the faceplate of a place with one body.
        apply: (part, placement, target, socket) => {
          const store = useCraftStore.getState();
          const choice = choiceOf(part, socket, placement.corner);
          if (target) {
            store.editOpenFile((f) => withPartReplaced(f, face, target.id, choice));
            return;
          }
          addCraftPart(choice);
        },
        remove: (target) => {
          const store = useCraftStore.getState();
          store.editOpenFile((f) => withPartRemoved(f, face, target.id));
          if (store.selectedPartId === target.id) store.choosePanel(face, null);
        },
      },
      mcuFit: null,
      spacing: false,
      board: null,
      lists: faceplateEntryOf,
      holder,
      corners: {
        corners: kind === 'box' ? SMID_CORNERS_OF[face] : [],
        held: selectedOwn === undefined ? null : cornerPickHeld(selectedOwn),
        uprightFace: (option, corner) => (file === null ? null : cornerUprightFaceOf(file, face, corner, option)),
      },
      holes: {
        faces: [{ id: face, label: holder.replace(/^the /, '').replace(/^./, (c) => c.toUpperCase()) }],
        face,
        chooseFace: () => undefined,
        selected: hole,
        draft: holeDraft,
        setShape: shapeCraftHole,
        place: () => { addCraftHole(); },
        remove: deleteSelectedCraftHole,
      },
    };
  }, [kind, file, face, selectedId, setIds, selectedHoleId, holeDraft]);
}
