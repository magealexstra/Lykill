/**
 * Part Picker Modal, opened from the viewport toolbar's blue button.
 *
 * A pop-over over the app: a search field (not auto-focused, 18 px, the overlay refusing pinch so a phone does not
 * zoom to the field), the CATEGORY chips, and the cards of what the key or the board can take, each with its
 * pre-rendered thumbnail. The chips are the catalog's categories (`partCatalog.categories.ts`) and All; a category with
 * no part has no chip. THE ALL VIEW (the picker opens on it) is one card per category: the category's image and, below
 * it, a dropdown naming every part in it (a one-part category is a plain card); a size set (the lemon's wired and
 * wireless, the KF128's pin counts) is named once, by its main name, and picked, the side panel offers its sizes in
 * their own dropdown. A CATEGORY CHIP shows every part in it as its own card; a size set is one card with its dropdown
 * of sizes, in the order the folder declares them. A part may stand under several categories (the PCB add-ons are every
 * part set on a PCB but a microcontroller). The Key switches chip carries a second row, the switch standards. THE
 * SEARCH reads across every category: with text in the field the cards are every part that matches, whatever chip is
 * lit. The sockets are never cards: they sit in the side panel (below).
 * A TAP SELECTS, NEVER APPLIES: a part tapped is outlined; when it changes the keys, its default socket for the board's
 * mode is preselected (on a PCB board in PCB mode the PCB socket leads). Changing a chip clears the selection. APPLY
 * commits what differs from what the keys hold, in one undo step, and leaves the picker open; each of a part with its
 * socket, a socket alone, a cap size alone and a cap style alone is enough (MIXED counts as differing), its reason in
 * the button's title. THE PICKER STAYS OPEN until the user closes it: the close X, Cancel or Escape, none of which
 * changes anything.
 * WHICH KEYS (`partPicker.selection.ts`): the keys selected in the viewport, and under Both their twins; with none
 * selected, a tap on the part the board uses means every key on the board that holds it, and the boxes read MIXED where
 * those keys differ. The keys' controls (a part card's tap, the socket, cap style and cap size tiles, what Apply commits
 * for the keys) are `PartPickerModal.keyPick.ts`'s, the same the key edit window mounts on its pinned keys.
 * THE SOCKET sits in the info panel beside its part, the same for every part (`PartPickerModal.info.tsx`): the panel
 * shows the part selected (what the keys hold when nothing is selected) and the socket it sits in, and a tap on the
 * socket's image opens a strip of that part's sockets beneath it (`PartPickerModal.sockets.tsx`, the entries
 * `partPicker.sockets.ts`'s: only the sockets the board's mode lists); a tap on an entry selects it and closes the
 * strip. The panel is a strip above Apply on a phone. A part the board's mode has no socket for is greyed in the grid,
 * its reason on its info popover. The picker raises no warning: a part that collides is named by the collisions bar.
 * The panel's tiles run switch, socket, CAP STYLE, CAP SIZE (`PartPickerModal.cap.tsx`): the last two open a sideways
 * strip as the socket does (the size's with Horizontal / Vertical on top), offered under every selection (none, keys, a
 * part tapped) but a rotary one. Under a switch the panel also carries the "Use switch spacing" checkbox
 * (`PartPickerModal.spacing.tsx`), the project's remap flag, applied with the rest by Apply. The foot is Cancel (backs away), Add and Apply.
 * THE BOARD'S PARTS (`partPicker.wallParts.ts`): the MCU, the TRRS, the USB-C breakouts, the power switch and the like are kinds here too, their cards
 * the kinds' registries; a board holds as many of each as fit. A wall part's socket slot holds its one mount (the power
 * switch's, its socket) and takes no cap; a rotary part's holds every socket it takes, the one it is made for first and
 * the instance's own pick set by Apply. ADD always places a NEW one of the part tapped, at its kind's landing point, on the
 * half the selector names, whatever is selected in the viewport (two encoders on one half are two Adds); it is greyed for
 * a socket on keys and for a PCB board's encoder records. A SWITCH tapped, Add puts a new key of it, in the socket shown,
 * in the `neither` group of each hand the header's half selector names, above the outermost column
 * (`keyboardStore.offPcbSwitches.neitherPick.ts`); greyed, its reason in its title, where it cannot (no assignment). APPLY edits a placed part: it puts the part tapped IN THE
 * PLACE of the one selected in the viewport; with none selected, of the board's only part of that kind; it is greyed, its
 * reason in its title, when the board holds none ("use Add") or several and none is selected ("select which one").
 * REMOVE, beside them while a placed part is selected (or, with none selected, a part the board holds is tapped), takes it
 * off the board. A FOOTPRINT ZONE of a PCB board selected in the viewport is the place instead (`partPicker.footprint.ts`):
 * Add puts the new part on it, Apply and Remove act on the part standing on it, one part a face. Beside Add, a LEFT / BOTH / RIGHT selector names the half the
 * part goes to (Both only on a board of one body), and two toggles say how it mounts: MOUNT (Top / Bottom, a PCB
 * board's MCU) and FACE (Up / Down). An MCU that fits a PCB board's controller bay carries a green border; no part is
 * ever refused. The picker opens on All, or on the category of a placed part selected in the viewport, or on CREATE HOLE
 * with a hole selected. The CREATE HOLE chip, after the categories, shows the Cutter's card (`PartPickerModal.hole.tsx`)
 * in place of the cards, on the source's hole seam where it hands one (a craft's chosen panel). A PCB board's encoder records
 * take the sockets of the encoder tapped, the one made for the PCB marked green in the strip. On a hand-wired board with
 * no key selected a rotary card is a part of the board like the joystick: its sockets in the strip, the halves
 * and the Body toggle beside Add, which adds it (with keys selected it is the keys' part).
 * THE SOURCE (`source`, `partPicker.selection.ts` `PickerSource`): a caller other than the keyboard (a craft) hands the
 * five seams whole: its own keys (a craft's: the switch selected on its panel), its own parts with Add, Apply and Remove,
 * no MCU fit, no spacing, no board. The cards are the ones it lists (a craft's: the parts a faceplate takes and the
 * switches), the summary names its place, and there are no halves and no placement toggles; the cap tiles show only
 * with a key selected, and Add with a switch tapped is the source's (`PickerSource.addKey`). With no source the picker
 * reads the keyboard's stores. A part whose mount has a
 * second face takes THE FACE SELECTOR (`PartPickerModal.corner.tsx`): Face, and on a place with corners Corner, its
 * choice carried to Add and Apply in the placement (`PlacementView.corner`); a keyboard shows a line pointing to the
 * Cutter instead.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import React, { useEffect, useMemo, useState } from 'react';
import { pickerPartOf, type PickerPart } from './partPicker.parts';
import { PICKER_LISTS, entryMatches, isWallCategory, type PickerCategory, type PickerEntry } from './partPicker.categories';
import { describeSelection } from './partPicker.info';
import { usePickerSelection, type PickerPick, type PickerSource } from './partPicker.selection';
import { categoryCardOf, entryCardOf, type EntryState } from './PartPickerModal.entries';
import { useKeyPick, useKeyTap } from './PartPickerModal.keyPick';
import { NO_PLACEMENT, partNameOn, type BoardPartKind } from '@/data/wallPartKinds';
import { encoderRecordsOf, isPcbBoardFile } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { useBoardStore } from '@/stores/boardStore';
import {
  WALL_PICKER_GROUPS, describeWallPart, firstCategoryOf, partInCategory, useWallPartSelection, wallPartRefusal, wallPickerPartOf, useBoardMcuFit, partFitsBoard, heldInstanceOf, noMcuFitLine, placementViewOf, placementChipsOf,
  bodyOf, isRotaryCardKind, ROTARY_PART_KIND, wallSocketOf, choosesMountings, type WallPickerGroup,
} from './partPicker.wallParts';
import type { SizesPick } from './PartPickerModal.info';
import { useSpacingPick } from './PartPickerModal.spacing';
import { cornerPickDiffers, cornerPickOf, type CornerPick } from './partPicker.corner';
import { encoderRecordChoices, rotarySocketSlot, wallMountChoices, type SocketSlot } from './partPicker.sockets';
import { drawnMountOf, footprintRefusal, footprintReplaceOf, occupantsOf, useFootprintTarget } from './partPicker.footprint';
import type { SwitchFamily } from '@/types/keyboardTypes.catalogEnums';
import type { PartComponents, PartHalves, PartMount } from '@/types/keyboardTypes.partSeat';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';
import type { PartBody } from '@/data/wallParts';
import type { WallPartPickId, WallPickerPart } from './partPicker.wallParts.types';
import { addPickedNeitherKeys, pickedNeitherPlan } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches.neitherPick';
import { HOLE_CHIP, PartPickerView } from './PartPickerModal.view';
import { addTitleOf, applyTitleOf } from './PartPickerModal.titles';

interface PartPickerModalProps {
  onClose: () => void;
  /** The five seams of a caller other than the keyboard; absent, the keyboard's stores. */
  source?: PickerSource;
}

export const PartPickerModal: React.FC<PartPickerModalProps> = ({ onClose, source }) => {
  // The selection, not yet applied: the part tapped, and the socket it will sit in where that is chosen
  // (`PartPickerModal.keyPick.ts`, the controls the key edit window shares). Changing a tab clears it.
  const keyTap = useKeyTap();
  const selPart = keyTap.part;
  // The five seams: the source's where one is handed, else the keyboard's stores (every hook runs either way).
  const keyboardSelection = usePickerSelection(selPart);
  const selection = source?.selection ?? keyboardSelection;
  const { mode } = selection;
  const keyboardWall = useWallPartSelection();
  const wall = source?.wall ?? keyboardWall;
  const keyboardMcuFit = useBoardMcuFit();
  const mcuFit = source ? source.mcuFit : keyboardMcuFit;
  const noMcuFit = noMcuFitLine(mcuFit);
  // The categories and the cards the source lists: each card narrowed to the parts its place takes, a category left
  // with none dropped.
  // The lists are read in the board's mode: its lead part's card first in each category (a PCB board in PCB mode leads
  // the TRRS category with the PJ-320A).
  const lists = PICKER_LISTS[mode.pcb ? 'pcb' : 'handWired'];
  const categories = useMemo(() => (source
    ? lists.categories.map((c) => ({ ...c, entries: c.entries.flatMap((e) => source.lists(e) ?? []) })).filter((c) => c.entries.length > 0)
    : lists.categories), [source, lists]);
  const allEntries = useMemo(() => (source ? lists.allEntries.flatMap((e) => source.lists(e) ?? []) : lists.allEntries), [source, lists]);
  const [query, setQuery] = useState('');
  // The picker opens on the category of a wall part selected in the viewport (no key selected), else on All (a rotary part
  // stands under Rotary, not under a chip of its own).
  const [category, setCategory] = useState<string>(() => ((source ? source.holes?.selected : useKeyboardStore.getState().selectedHole) ? HOLE_CHIP : selection.count === 0 && wall.selected && !isRotaryCardKind(wall.selected.kind) ? firstCategoryOf(wall.selected.kind, wall.selected.type) ?? 'all' : 'all'));
  // The wall part tapped, not yet applied.
  const [selWall, setSelWall] = useState<WallPartPickId | null>(null);
  // The placement toggles the user has set for the wall part tapped, not yet applied; null: not set.
  const [selHalves, setSelHalves] = useState<PartHalves | null>(null);
  // The halves the viewport shows: a part added while one half is shown goes to that half unless the user picks otherwise.
  const shownHalves = useKeyboardStore((s) => s.boardHalves);
  const [selMount, setSelMount] = useState<PartMount | null>(null);
  const [selComponents, setSelComponents] = useState<PartComponents | null>(null);
  const [selBody, setSelBody] = useState<PartBody | null>(null);
  const [selCorner, setSelCorner] = useState<CornerPick | null>(null);
  // The socket tapped for the encoder records, not yet applied; null: not set.
  const [selEncSocket, setSelEncSocket] = useState<LykillKeySocket | null>(null);
  // The socket tapped for a rotary part of the board, not yet applied; null: not set.
  const [selWallSocket, setSelWallSocket] = useState<string | null>(null);
  const keyboardBoard = useBoardStore((s) => s.activeBoard);
  const board = source ? source.board : keyboardBoard;
  // The footprint zone selected in the viewport: the place Add and Apply put a part (`partPicker.footprint.ts`); a
  // source's place has none.
  const keyboardFootprint = useFootprintTarget();
  const footprint = source ? null : keyboardFootprint;
  const [standard, setStandard] = useState<'all' | SwitchFamily>('all');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // One card per rotary part: on a board whose file has encoder records it is the part of those records (`pcbEncoder`),
  // applied to the halves the selector names, whatever keys are selected; else it is the key's part. A PCB board with no
  // record and no key selected greys it with the reason (`wallPartRefusal`).
  const recordEncoders = isPcbBoardFile(board) && encoderRecordsOf(board).length > 0;
  const recordPickId = (id: string): WallPartPickId => `pcbEncoder:${id}`;
  // On a hand-wired board with no key selected a rotary card is the part of the board: added on the halves the selector
  // names, in the socket picked (else the one the part is made for) set in the faceplate or a wall, as any part of the board is.
  const boardRotary = !isPcbBoardFile(board) && selection.count === 0;
  const rotaryPickId = (id: string): WallPartPickId => `${ROTARY_PART_KIND}:${id}`;
  // The cards on show: with text in the search field, every part that matches whatever the chip; else the chip's category
  // (the Key switches chip narrowed by the standard row); All shows the categories themselves.
  const searching = query.trim() !== '';
  const shownEntries = useMemo((): readonly PickerEntry[] => {
    if (searching) return allEntries.filter((e) => entryMatches(e, query));
    const entries = categories.find((c) => c.id === category)?.entries ?? [];
    return category !== 'keySwitches' || standard === 'all' ? entries : entries.filter((e) => e.source === 'key' && e.part.standard === standard);
  }, [searching, category, standard, query, categories, allEntries]);
  // The variant a card of several shows, by the card (its folder): the dropdown's pick, else (below) the one the card is
  // selected on, the one the board holds, or the folder's first.
  const [variantPick, setVariantPick] = useState<Record<string, WallPartPickId>>({});
  // The part an All card of a category shows, by category: the dropdown's pick, else the one selected, else the first.
  const [entryPick, setEntryPick] = useState<Record<string, string>>({});
  const chosenWall = wallPickerPartOf(selWall);
  const wallRefusal = chosenWall ? wallPartRefusal(chosenWall, board) : null;
  const chips = chosenWall && !wallRefusal ? placementChipsOf(board, chosenWall) : { mount: false, body: false, face: false };
  // The registry values the board holds of each kind: one per instance (the encoder: the project's one pick).
  const heldOf = (k: BoardPartKind): string[] => (k === 'pcbEncoder'
    ? (wall.encoderType !== 'none' ? [wall.encoderType] : [])
    : wall.parts.filter((p) => p.kind === k).map((p) => p.type));
  // The placed part Apply edits: the one selected in the viewport (no key), else, with none selected, the board's only
  // part of the kind tapped; none: Apply is greyed with its reason. Remove takes out the selected part, else the board's
  // first instance of the part tapped. Add ignores both.
  // With a footprint zone selected, Apply and Remove take the part standing on it (`footprintReplaceOf`).
  const occupants = occupantsOf(board, wall.parts, footprint);
  const onFootprint = footprint ? footprintReplaceOf(occupants, footprint, selMount) : null;
  // Where a wall part would stand and what it would be set to: the instance it edits, the footprint it takes, the
  // placement view its toggles give, and where one part a face of a footprint refuses a new instance of it. The part
  // tapped has one, and with nothing tapped so does the card shown (Add acts on it).
  const seatOf = (pick: WallPickerPart | undefined) => {
    const placed = !!pick && pick.kind !== 'pcbEncoder';
    const ofKind = pick && placed ? wall.parts.filter((p) => p.kind === pick.kind) : [];
    const target = placed ? footprint : null;
    const replacing = placed ? (footprint ? onFootprint : wall.selected ?? (ofKind.length === 1 ? ofKind[0] : null)) : null;
    const heldPlacement = pick?.kind === 'pcbEncoder' ? wall.encoderPlacement : replacing ?? NO_PLACEMENT;
    const heldBody = replacing ? bodyOf(replacing) : null;
    const footprintView = target ? { id: target.id, drawn: drawnMountOf(target) } : null;
    const corner = pick && source?.corners ? cornerPickOf(pick, source.corners, selCorner) : null;
    const view = pick
      ? { ...placementViewOf(board, pick, heldPlacement, { halves: selHalves ?? (shownHalves === 'both' ? null : shownHalves), mount: selMount, components: selComponents }, { picked: selBody, held: heldBody }, footprintView), ...(corner ? { corner } : {}) }
      : null;
    const heldView = pick ? placementViewOf(board, pick, heldPlacement, NO_PLACEMENT, { picked: null, held: heldBody }, footprintView) : null;
    const addRefusal = pick && view ? footprintRefusal(board, wall.parts, pick, view.halves, view.mount, target?.id ?? null, null) : null;
    return { ofKind, target, replacing, corner, view, heldView, addRefusal };
  };
  const { ofKind, target, replacing, corner: cornerPick, view, heldView } =seatOf(chosenWall);
  const removable = selection.count === 0 ? (footprint ? onFootprint : wall.selected ?? (chosenWall ? heldInstanceOf(wall.parts, chosenWall) : null)) : null;
  // Where Apply would move the part it edits.
  const applyPlaceRefusal = chosenWall && view && replacing
    ? footprintRefusal(board, wall.parts, chosenWall, view.halves, view.mount, target?.id ?? replacing.footprint ?? null, replacing) : null;
  // Apply edits the placed part (`replacing`) while its part, placement or socket would change, and the encoder's pick
  // while it, its socket or its halves would change; Add places a new instance of any part of the board tapped.
  const placementDiffers = view?.halves !== heldView?.halves || view?.mount !== heldView?.mount || view?.components !== heldView?.components
    || view?.body !== heldView?.body || cornerPickDiffers(cornerPick, source?.corners?.held ?? null);
  // The socket a rotary part of the board is set in: the one tapped, else the one the replaced instance holds, else the part's own.
  const wallSocket = chosenWall ? selWallSocket ?? wallSocketOf(chosenWall, replacing) : undefined;
  const wallApplies = !!chosenWall && !wallRefusal && (
    chosenWall.kind === 'pcbEncoder'
      ? wall.encoderType !== chosenWall.option.value || wall.encoderPlacement.halves === null || placementDiffers
        || (selEncSocket !== null && selEncSocket !== wall.encoderSocket)
      : !!replacing && !applyPlaceRefusal && (replacing.kind !== chosenWall.kind || replacing.type !== chosenWall.option.value || placementDiffers
        || wallSocket !== wallSocketOf(chosenWall, replacing) || (!!target && replacing.footprint !== target.id))
  );
  const oneBody = !(board?.topology.bodies.includes('left') && board.topology.bodies.includes('right'));
  const replacingName = replacing ? partNameOn(wall.parts, replacing.id, 'center') : '';
  // With nothing tapped and no key selected: the placed part selected in the viewport, else the board's first part of
  // the chip's category.
  const boardPart = selection.count === 0 && wall.selected ? wall.selected : isWallCategory(category) ? wall.parts.find((p) => partInCategory(p.kind, p.type, category)) : undefined;
  const boardWall = boardPart ? wallPickerPartOf(`${boardPart.kind}:${boardPart.type}`) : undefined;

  // What Apply changes, each only where it differs from what the keys hold (MIXED counts as differing), and each on its
  // own: a part (with the socket it sits in), a socket alone, a cap size alone, a cap style alone (`useKeyPick`); a
  // tap on a key's part or socket lets go of a part of the board tapped, a second tap on the part clears everything.
  const keyPick = useKeyPick(keyTap, selection, (cleared) => (cleared ? clearSelection() : setSelWall(null)));
  const { chosenPart, heldPart, heldSocket, infoPart, infoSocket, cap } = keyPick;
  // The part the info panel shows: the one tapped, else (no key part tapped) the board's part of the chip's category.
  const shownInfoWall = chosenWall ?? (chosenPart ? undefined : boardWall);
  // Add acts on the part tapped; with none tapped it acts on the card shown (the one with the frame), seated as a tap
  // on it would seat it.
  const addSeat = seatOf(shownInfoWall);
  const addWallRefusal = shownInfoWall ? wallPartRefusal(shownInfoWall, board) : null;
  const addWallSocket = shownInfoWall ? selWallSocket ?? wallSocketOf(shownInfoWall, addSeat.replacing) : undefined;
  const wallAdds = !!shownInfoWall && !addWallRefusal && shownInfoWall.kind !== 'pcbEncoder' && !addSeat.addRefusal;
  const spacing = useSpacingPick(source && !source.spacing ? undefined : infoPart);
  // What the buttons' titles call the place the parts stand on.
  const placeName = source?.holder ?? 'the board';

  // The picker opens with nothing selected (to browse): Apply needs keys to set, the selected ones or, with none selected,
  // every key holding the part tapped.
  const differs = chosenWall ? wallApplies : keyPick.differs || (spacing.offered && spacing.toApply !== null);
  const applyTitle = applyTitleOf({ source, placeName, selection, selPart, chosenWall, wallRefusal, wallApplies, differs, replacing, replacingName, applyPlaceRefusal, target, ofKind });

  // A switch tapped with no part of the board: Add puts a new key of it in the `neither` group of each hand the header's
  // half selector names, above the outermost column (`keyboardStore.offPcbSwitches.neitherPick.ts`); on a source that
  // adds keys (a craft's panel), a new switch on its place (`PickerSource.addKey`).
  const keyAddPick = (!source || source.addKey) && !chosenWall && chosenPart?.kind === 'switch' && infoSocket ? { part: chosenPart.id, socket: infoSocket.id } : null;
  const keyAddPlan = keyAddPick && !source ? pickedNeitherPlan(useKeyboardStore.getState(), keyAddPick) : null;
  const adds = wallAdds || keyAddPlan?.ok === true || (!!source && keyAddPick !== null);
  const addTitle = addTitleOf({ source, placeName, selPart, chosenPart, keyAddPick, keyAddPlan, shownInfoWall, wallAdds, addWallRefusal, addSeat });

  const info = shownInfoWall
    ? describeWallPart(shownInfoWall, heldOf(shownInfoWall.kind), mcuFit, board,
      shownInfoWall === chosenWall ? view?.mount : heldInstanceOf(wall.parts, shownInfoWall)?.mount,
      shownInfoWall === chosenWall ? view?.body : bodyOf(heldInstanceOf(wall.parts, shownInfoWall) ?? {}))
    : infoPart ? describeSelection(infoPart, infoSocket, mode, selection.board, cap.sizeName) : null;
  const infoHeading = chosenWall || chosenPart ? 'Selected' : shownInfoWall ? 'The board holds' : source ? 'The switch holds' : 'The keys hold';

  const socketSlot = ((): SocketSlot | null => {
    if (shownInfoWall) {
      // An encoder for the PCB's records takes any socket of its part; a rotary part of the board any socket it is set in
      // (the picked one in effect); every other wall part holds its one mount.
      const encoder = shownInfoWall.kind === 'pcbEncoder' ? pickerPartOf(shownInfoWall.option.value as LykillKeyPart) : undefined;
      if (shownInfoWall.option.socketOptions) {
        return rotarySocketSlot(shownInfoWall, (shownInfoWall === chosenWall ? wallSocket : wallSocketOf(shownInfoWall, boardPart)) ?? null, (socket) => {
          if (!chosenWall) tapWall(shownInfoWall.id);
          setSelWallSocket(socket);
        });
      }
      if (!encoder) {
        return { owner: shownInfoWall.id, choices: wallMountChoices(shownInfoWall.option), value: shownInfoWall.option.value, onPick: () => undefined };
      }
      return {
        owner: shownInfoWall.id,
        choices: encoderRecordChoices(encoder),
        value: selEncSocket ?? wall.encoderSocket,
        onPick: (id) => {
          if (!chosenWall) tapWall(shownInfoWall.id);
          setSelEncSocket(id as LykillKeySocket);
        },
      };
    }
    return keyPick.socketSlot;
  })();

  // The cap style and the cap size are the keys' part's: no tiles for a part on a wall, nor on a source with no key
  // selected (a craft's panel with no switch selected: a new switch takes its standard's own cap).
  const capSlots = shownInfoWall || (source && selection.count === 0) ? [] : keyPick.capSlots;
  // The "Use switch spacing" checkbox follows the switch shown, never a part on a wall.
  const shownSpacing = !shownInfoWall && spacing.offered ? spacing : null;

  function clearSelection(): void {
    keyPick.clear();
    spacing.clear();
    setSelWall(null);
    setSelHalves(null);
    setSelMount(null);
    setSelComponents(null);
    setSelBody(null);
    setSelCorner(null);
    setSelEncSocket(null);
    setSelWallSocket(null);
  }
  const tapWall = (id: WallPartPickId) => {
    const next = selWall === id ? null : id;
    clearSelection();
    setSelWall(next);
  };
  const setWall = () => {
    if (!chosenWall || !wallApplies || !view) return;
    wall.apply(chosenWall, view, replacing, selEncSocket ?? wallSocket, target?.id);
  };
  const addWall = () => {
    if (keyAddPick) {
      if (source?.addKey) source.addKey(keyAddPick);
      else addPickedNeitherKeys(keyAddPick);
      return;
    }
    if (!shownInfoWall || !wallAdds || !addSeat.view) return;
    wall.apply(shownInfoWall, addSeat.view, null, addWallSocket, addSeat.target?.id);
  };
  const removeWall = () => {
    if (removable) wall.remove(removable, selHalves);
    clearSelection();
  };
  // The part a card of variants stands for: the one tapped, else the dropdown's pick, else the one the board holds (the
  // selected one first), else the folder's first.
  const variantOf = (group: WallPickerGroup): WallPickerPart => {
    const tapped = group.parts.find((p) => p.id === selWall);
    const picked = group.parts.find((p) => p.id === variantPick[group.id]);
    const held = (boardPart ? group.parts.find((p) => p.id === `${boardPart.kind}:${boardPart.type}`) : undefined)
      ?? group.parts.find((p) => heldOf(p.kind).includes(p.option.value));
    return tapped ?? picked ?? held ?? group.parts[0];
  };
  const pickVariant = (group: WallPickerGroup, id: string) => {
    setVariantPick((prev) => ({ ...prev, [group.id]: id as WallPartPickId }));
    // A card already selected moves its selection to the variant chosen: the placement toggles stay as they are.
    if (group.parts.some((p) => p.id === selWall)) setSelWall(id as WallPartPickId);
  };
  const chooseCategory = (next: string) => {
    setCategory(next);
    setQuery('');
    clearSelection();
  };
  const chooseStandard = (next: 'all' | SwitchFamily) => {
    setStandard(next);
    clearSelection();
  };
  // What the card of a part a key takes shows and does: a PCB board's encoder records and a hand-wired board's rotary part
  // of the board are parts of the board (a wall pick), every other is the keys' part (`keyPick.cardOf`).
  const keyState = (p: PickerPart): EntryState => {
    const records = recordEncoders && p.kind !== 'switch';
    const ofBoard = !records && boardRotary && p.kind !== 'switch' && !!wallPickerPartOf(rotaryPickId(p.id));
    const recordPart = p.kind !== 'switch' ? wallPickerPartOf(recordPickId(p.id)) : undefined;
    if (!records && !ofBoard) {
      const card = keyPick.cardOf(p);
      const noRecord = recordPart && isPcbBoardFile(board) && selection.count === 0 && !selection.boardParts.has(p.id)
        ? wallPartRefusal(recordPart, board) : null;
      return { ...card, thumbPath: p.thumbPath, selected: selWall === null && card.selected, reason: noRecord ?? card.reason, fits: false };
    }
    const tapped = records ? selWall === recordPickId(p.id) : selWall === rotaryPickId(p.id);
    return {
      thumbPath: p.thumbPath,
      tapped,
      selected: records ? tapped || (selWall === null && selPart === null && wall.encoderType === p.id) : tapped,
      current: records ? wall.encoderType === p.id : heldOf(ROTARY_PART_KIND).includes(p.id),
      reason: null,
      fits: records && partFitsBoard(recordPart as WallPickerPart, mcuFit, board) === true,
      onPick: () => tapWall(records ? recordPickId(p.id) : rotaryPickId(p.id)),
    };
  };
  // The same for the card of a part of the board, or of a size set: its part is the size the card shows (`variantOf`).
  const wallState = (g: WallPickerGroup): EntryState & { part: WallPickerPart } => {
    const part = variantOf(g);
    return {
      part,
      thumbPath: part.thumbPath,
      tapped: g.parts.some((q) => q.id === selWall),
      selected: selWall === null && selPart === null ? g.parts.some((q) => q.id === boardWall?.id) : g.parts.some((q) => q.id === selWall),
      current: g.parts.some((q) => heldOf(q.kind).includes(q.option.value)),
      reason: wallPartRefusal(part, board),
      fits: partFitsBoard(part, mcuFit, board) === true,
      onPick: () => tapWall(part.id),
    };
  };
  const stateOf = (e: PickerEntry): EntryState => (e.source === 'key' ? keyState(e.part) : wallState(e.group));

  // A category's card in the All view has a dropdown of its parts that selects the part picked.
  const pickEntry = (c: PickerCategory, id: string) => {
    setEntryPick((prev) => ({ ...prev, [c.id]: id }));
    const entry = c.entries.find((e) => e.id === id);
    if (!entry) throw new Error(`picker: category ${c.id} holds no card ${id}`);
    const s = stateOf(entry);
    if (!s.tapped && s.reason === null) s.onPick();
  };

  // The sizes of the size set selected, in the panel: in the All view a set is named once and has no dropdown of its own.
  const sizeGroup = chosenWall && category === 'all' && !searching ? WALL_PICKER_GROUPS.find((g) => g.parts.some((q) => q.id === chosenWall.id)) : undefined;
  const sizes: SizesPick | null = chosenWall && sizeGroup && sizeGroup.parts.length > 1 && !choosesMountings(sizeGroup)
    ? {
      name: sizeGroup.name,
      value: chosenWall.id,
      choices: sizeGroup.parts.map((q) => ({ value: q.id, label: q.option.group?.variantLabel ?? q.name })),
      onPick: (id) => pickVariant(sizeGroup, id),
    }
    : null;

  // The faces the part tapped is mounted by, where its card holds several (the bar's Mounting entries): choosing one is
  // choosing that part of the card.
  const mountingGroup = chosenWall ? WALL_PICKER_GROUPS.find((g) => g.parts.some((q) => q.id === chosenWall.id)) : undefined;
  const mountings = chosenWall && mountingGroup && choosesMountings(mountingGroup)
    ? {
      options: mountingGroup.parts.map((q) => ({ value: q.id, label: q.option.group?.variantLabel ?? q.name })),
      value: chosenWall.id,
      onChange: (id: string) => pickVariant(mountingGroup, id),
    }
    : undefined;

  const apply = () => {
    if (chosenWall) { setWall(); return; }
    if (!differs) return;
    const pick: PickerPick = {
      ...keyPick.pickOf(),
      ...(spacing.offered && spacing.toApply !== null ? { spacing: spacing.toApply } : {}),
    };
    selection.pick(pick);
  };

  return (
    <PartPickerView
      onClose={onClose}
      source={source}
      selection={selection}
      heldPart={heldPart}
      heldSocket={heldSocket}
      placeName={placeName}
      wall={wall}
      query={query}
      setQuery={setQuery}
      searching={searching}
      category={category}
      chooseCategory={chooseCategory}
      categories={categories}
      standard={standard}
      chooseStandard={chooseStandard}
      noMcuFit={noMcuFit}
      shownEntries={shownEntries}
      entryCard={(e) => entryCardOf(e, keyState, wallState, pickVariant)}
      categoryCard={(c) => categoryCardOf(c, stateOf, entryPick, pickEntry)}
      info={info}
      infoHeading={infoHeading}
      socketSlot={socketSlot}
      capSlots={capSlots}
      shownSpacing={shownSpacing}
      sizes={sizes}
      chosenWall={chosenWall}
      wallRefusal={wallRefusal}
      placementView={view}
      chips={chips}
      mountings={mountings}
      onMount={setSelMount}
      onBody={setSelBody}
      onComponents={setSelComponents}
      cornerPick={cornerPick}
      onCorner={setSelCorner}
      shownHalves={shownHalves}
      oneBody={oneBody}
      onHalves={setSelHalves}
      adds={adds}
      addWall={addWall}
      addTitle={addTitle}
      differs={differs}
      apply={apply}
      applyTitle={applyTitle}
      removable={removable}
      removeWall={removeWall}
    />
  );
};
