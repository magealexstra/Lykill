/**
 * partPicker.selection -- what the keys an edit goes to hold, and the pick that sets it.
 *
 * WHICH KEYS. With keys selected in the viewport the edit goes to those keys alone (and, under Both, their twins). With
 * none selected and a part tapped, the user means the part the board uses: the edit goes to every key on the board that
 * holds it (the board's shown keys, `getEffectiveSwitches`), and no twin is added, the set already being every holder.
 * A switch other than the board's own, tapped with none selected, is a swap: the board's own switch changes and every
 * switch key takes it as its own part and socket (each key carries its own: a key naming a switch in its file would not
 * follow the board's alone), a rotary key kept. With "Use switch spacing" on, the switch change is also the bake a save
 * writes (`partPicker.rescale.ts`). With none selected and no part tapped there is no key to edit.
 * PINNED KEYS (the key edit window, `pinned`): the keys the window was opened on, never the live selection; the pick
 * goes to them and, under Both, their twins (`withTwinIds`, read at the pick, so the window follows the selector).
 *
 * WHAT THEY HOLD. Each key's part and socket are `resolveKeyPart`'s reading of its own choice (the app's, over the
 * board file's) against the board-wide switch. The picker marks the part, the socket, the cap size and the cap style
 * every one of those keys shares, and reads MIXED where they differ (`sharedField`); the cap size is read the same way
 * (the key's own override, else the board file's `unitWidth` / `unitHeight`). A pick is one undo step: part, socket and
 * cap size through the store's `setSelectionKeyPart`. The cap style follows the same scope: keys selected, it
 * is written as each key's own profile (`KeyOverride.profile`, through `setSelectionKeyPart`); nothing selected, it goes to
 * every key on the board, the board's default and each key's own profile.
 *
 * THE SOURCE. The picker reads the stores at five seams: this selection, the parts of the board
 * (`partPicker.wallParts.ts`), the MCU fit, the switch spacing and the board. A caller other than the keyboard (a craft)
 * hands all five in one `PickerSource`, and with it the cards it lists and the name of the place its parts stand on;
 * with none the picker reads the keyboard's stores as it always has. A place with no keys takes `NO_KEYS_SELECTION`; a
 * craft's selection is its selected switch, the one key a pick sets (`craftPickerSource.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { PickerHoleSeam } from './PartPickerModal.hole';
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore, selectIsPcbRendered } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { getEffectiveSwitches, pickEffectiveSwitchState } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { withTwinIds } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import { isPcbTierBoard } from '@/data/boardLoader';
import { defaultKeycapProfileOf, pcbSpacingStandardOf, pickableSwitchTypes } from '@/data/boardSwitchStandard';
import { switchPitchMm } from '@/data/keyPitch';
import { findSocketVariantOption } from '@/data/socketVariants';
import { keyPartFieldsOf, resolveKeyPart, type BoardPartSelection } from '@/components/viewport/keyModels/keyModels.keyPart';
import type { KeycapProfile, SocketVariant } from '@/types/keyboardTypes';
import type { LykillSwitch } from '@/types/lykillBoard';
import { pickerPartOf, type PickerMode } from './partPicker.parts';
import { capOfValue, capValue, type CapSize } from './partPicker.caps';
import { type PitchMm } from '@/data/keyPitch.footprints';
import { keyCapUnitsOf } from '@/components/viewport/boardWellPose/boardWellPose.bodies';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';
import type { LykillBoard } from '@/types/lykillBoard';
import { getDefaultSocketVariant } from '@/data/socketVariants';
import type { BoardMcuFit } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import type { WallPartSelection } from './partPicker.wallParts';
import type { PickerCornerSeam } from './partPicker.corner';
import type { PickerEntry } from './partPicker.categories';
import { sharedField, useSelectionGroup, type SharedField } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';

/** What one key holds: its spec (Select Matching reads two keys as alike when all four agree, `sameSpec`). */
interface HeldKey {
  part: LykillKeyPart;
  socket: LykillKeySocket;
  /** `capValue`'s `<unitWidth>x<unitHeight>`. */
  cap: string;
  /** The keycap profile its cap wears; absent on a rotary key, which has none. */
  style?: KeycapProfile;
}

/** What the picker commits: any of the three, each only when it changes. */
export interface PickerPick {
  part?: { part: LykillKeyPart; socket: LykillKeySocket };
  cap?: CapSize;
  /** The cap style: the selected keys' own profile, else the board's default and every key's own. */
  style?: KeycapProfile;
  /** The project's "Use switch spacing" flag. */
  spacing?: boolean;
}

export interface PickerSelection {
  /** How many keys are selected in the viewport. */
  count: number;
  /** How many keys the pick sets: the selected keys, else every key holding the part tapped (their twins under Both come on top). */
  targetCount: number;
  /** The parts the board's keys hold: with no key selected, a card for one of them is a tap on the board's own part. */
  boardParts: ReadonlySet<LykillKeyPart>;
  part: SharedField<LykillKeyPart>;
  socket: SharedField<LykillKeySocket>;
  /** The cap size the keys hold (`capValue`); the shared reading, MIXED when they differ. */
  cap: SharedField<string>;
  /** Every distinct cap size the keys hold. */
  heldCaps: CapSize[];
  /** The cap style the pick sets: the selected keys' (a rotary key wears none), else every key on the board's; MIXED when they differ. */
  style: SharedField<KeycapProfile>;
  mode: PickerMode;
  /** The board-wide switch, socket variant and cap the info panel's fit reads against. */
  board: BoardPartSelection;
  /** The board's key pitch, as the cap style's fit gate reads it. */
  pitch: PitchMm;
  /** Commits `pick` in one undo step. */
  pick: (pick: PickerPick) => void;
}

/** The picker's five seams, handed whole by a caller other than the keyboard (see the header). */
export interface PickerSource {
  /** The keys a pick sets. */
  selection: PickerSelection;
  /** The parts the place holds, the one selected, and Add, Apply and Remove on them. */
  wall: WallPartSelection;
  /** What the board's controller bay takes; null where there is no bay rule. */
  mcuFit: BoardMcuFit | null;
  /** Whether the "Use switch spacing" checkbox is offered. */
  spacing: boolean;
  /** The board the cards' rules read; null with none. */
  board: LykillBoard | null;
  /** A card as the place lists it: narrowed to the parts it takes, or null where it takes none of them. */
  lists: (entry: PickerEntry) => PickerEntry | null;
  /** The place the parts stand on, as the summary line names it ("The front panel"). */
  holder: string;
  /** The face selector's corner seam (`partPicker.corner.ts`) of a place with corners; absent on a keyboard. */
  corners?: PickerCornerSeam;
  /** The Create Hole card's seam (`PartPickerModal.hole.tsx`); absent on a keyboard, whose own the card reads. */
  holes?: PickerHoleSeam;
  /** Add with a switch tapped: a new switch of the part and socket picked on the place (a craft's panel); absent on a
   * keyboard, whose Add puts a new key in the `neither` group. */
  addKey?: (pick: { part: LykillKeyPart; socket: LykillKeySocket }) => void;
}

/** The switch standard a selection with no keys carries. With no keys there is no switch: its mode offers no standard,
 * so no key card is pickable, and no card it shows reads this one. */
const NO_KEYS_SWITCH = 'MX';

const NOTHING_HELD = { value: undefined, mixed: false } as const;

/** The selection of a place with no keys (a craft): nothing held, nothing a pick sets. */
export const NO_KEYS_SELECTION: PickerSelection = {
  count: 0,
  targetCount: 0,
  boardParts: new Set(),
  part: NOTHING_HELD,
  socket: NOTHING_HELD,
  cap: NOTHING_HELD,
  heldCaps: [],
  style: NOTHING_HELD,
  mode: { pcb: false, standards: [], boardPitchMm: Math.min(switchPitchMm(NO_KEYS_SWITCH).x, switchPitchMm(NO_KEYS_SWITCH).y) },
  board: {
    switchType: NO_KEYS_SWITCH, socketVariant: getDefaultSocketVariant(NO_KEYS_SWITCH), keycapProfile: defaultKeycapProfileOf(NO_KEYS_SWITCH),
  },
  pitch: switchPitchMm(NO_KEYS_SWITCH),
  pick: () => {
    throw new Error('the picker has no keys to set here');
  },
};

/** What `key` holds against the board-wide selection, `own` being the app's choice over the file's. */
function heldOf(
  key: Pick<LykillSwitch, 'kind' | 'part' | 'socket' | 'unitWidth' | 'unitHeight' | 'keycapProfile'> | undefined,
  own: KeyOverride | undefined,
  board: BoardPartSelection,
): HeldKey {
  const resolved = resolveKeyPart(keyPartFieldsOf(key ?? {}, own), board);
  const cap = capValue(keyCapUnitsOf(key ?? {}, own));
  return resolved.kind === 'rotary'
    ? { part: resolved.family as LykillKeyPart, socket: resolved.socket.id as LykillKeySocket, cap }
    : {
      part: resolved.switchType,
      socket: (findSocketVariantOption(resolved.socketVariant)?.id ?? resolved.socketVariant) as LykillKeySocket,
      cap,
      style: resolved.keycapProfile,
    };
}

/** What every shown key of `shown` holds, by its id, against the board-wide selection. */
function heldByKeyOf(
  shown: readonly LykillSwitch[], keyOverrides: Readonly<Record<string, KeyOverride>>, board: BoardPartSelection,
): Map<string, HeldKey> {
  return new Map(shown.map((sw) => [sw.id, heldOf(sw, keyOverrides[sw.id], board)]));
}

/** Two keys of one spec: the same switch (or rotary part), socket, cap size and cap style. */
const sameSpec = (a: HeldKey, b: HeldKey): boolean => a.part === b.part && a.socket === b.socket && a.cap === b.cap && a.style === b.style;

/** SELECT MATCHING: every shown key of the same spec as `keyId` (`sameSpec`), `keyId` first; just it when it is not shown. */
export function keysOfSameSpec(keyId: string): string[] {
  const state = useKeyboardStore.getState();
  const board = useBoardStore.getState().activeBoard;
  if (!board) return [keyId];
  const held = heldByKeyOf(getEffectiveSwitches(state, board), state.keyOverrides, {
    switchType: state.switchType, socketVariant: state.socketVariant, keycapProfile: state.defaultKeycapProfile,
  });
  const clicked = held.get(keyId);
  if (!clicked) return [keyId];
  return [keyId, ...[...held].flatMap(([id, h]) => (id !== keyId && sameSpec(h, clicked) ? [id] : []))];
}

/**
 * The picker's selection: `tapped` is the part tapped in the picker, which names the keys when none is selected;
 * `pinned` (the key edit window) names the keys in place of the live selection.
 */
export function usePickerSelection(tapped: LykillKeyPart | null, pinned?: readonly string[]): PickerSelection {
  const {
    selectedKeyId, keyOverrides, switchType, socketVariant, defaultKeycapProfile, useStandardPcb, isCustomErgoUnlocked,
  } = useKeyboardStore(useShallow((s) => ({
    selectedKeyId: s.selectedKeyId, keyOverrides: s.keyOverrides, switchType: s.switchType, socketVariant: s.socketVariant,
    defaultKeycapProfile: s.defaultKeycapProfile, useStandardPcb: s.useStandardPcb, isCustomErgoUnlocked: s.isCustomErgoUnlocked,
  })));
  const shownState = useKeyboardStore(useShallow(pickEffectiveSwitchState));
  const board = useBoardStore((st) => st.activeBoard);
  const group = useSelectionGroup();
  const selected = pinned ?? (group.isGroup ? group.ids : selectedKeyId ? [selectedKeyId] : []);

  const pcbBoardInPcbMode = selectIsPcbRendered({ useStandardPcb, isCustomErgoUnlocked }) && isPcbTierBoard(board?.id);
  const boardSelection: BoardPartSelection = {
    switchType, socketVariant, keycapProfile: defaultKeycapProfile, pcbSpacing: pcbSpacingStandardOf(board, pcbBoardInPcbMode),
  };
  const shown = useMemo(() => (board ? getEffectiveSwitches(shownState, board) : []), [board, shownState]);
  const heldByKey = useMemo(
    () => heldByKeyOf(shown, keyOverrides, { switchType, socketVariant, keycapProfile: defaultKeycapProfile }),
    [shown, keyOverrides, switchType, socketVariant, defaultKeycapProfile],
  );

  const boardScope = selected.length === 0 && !pinned;
  // The keys the cap style goes to when nothing is selected: every key on the board that wears one (not a rotary key).
  const boardStyled = boardScope ? [...heldByKey].filter(([, h]) => h.style) : [];
  // Nothing selected: the keys holding the part tapped; a switch no key holds takes every switch key (a swap).
  const holders = boardScope && tapped !== null ? [...heldByKey].filter(([, h]) => h.part === tapped).map(([id]) => id) : [];
  const tappedStandard = pickerPartOf(tapped ?? undefined)?.standard;
  const swapsBoard = boardScope && tappedStandard !== undefined && tappedStandard !== switchType;
  const targetIds = boardScope ? (swapsBoard ? boardStyled.map(([id]) => id) : holders) : selected;
  const held = targetIds.map((id) => heldByKey.get(id) ?? heldOf(undefined, keyOverrides[id], boardSelection));
  const styles = (boardScope ? boardStyled.map(([, h]) => h) : held).flatMap((h) => (h.style ? [h.style] : []));

  // The board's own pitch, as the keep-out reads it: its switch standard's (`resolveKeepOutSpec`), the smaller axis.
  const pitch = switchPitchMm(switchType);
  const mode: PickerMode = {
    pcb: pcbBoardInPcbMode,
    standards: pickableSwitchTypes(board, pcbBoardInPcbMode),
    boardPitchMm: Math.min(pitch.x, pitch.y),
  };

  return {
    count: selected.length,
    targetCount: targetIds.length,
    boardParts: new Set([...heldByKey.values()].map((h) => h.part)),
    part: sharedField(held.map((h) => h.part)),
    socket: sharedField(held.map((h) => h.socket)),
    cap: sharedField(held.map((h) => h.cap)),
    heldCaps: [...new Set(held.map((h) => h.cap))].map(capOfValue),
    style: sharedField(styles),
    mode,
    board: boardSelection,
    pitch,
    pick: (pick) => {
      const store = useKeyboardStore.getState();
      store.startTransaction();
      if (pick.spacing !== undefined) store.updateParams({ remapToSwitchPitch: pick.spacing });
      // A different switch with nothing selected is the board's own switch, and every switch key's own (`targetIds`).
      if (swapsBoard && pick.part) {
        const next = tappedStandard;
        store.updateParams({
          switchType: next, socketVariant: pick.part.socket as SocketVariant, defaultKeycapProfile: defaultKeycapProfileOf(next),
        });
      }
      // The keys written: the pinned keys with their twins under Both, the board scope's, else the selection (the store's own reading).
      const keys = pinned ? withTwinIds(store, pinned) : boardScope ? targetIds : undefined;
      const keyPart = pick.part;
      if (keyPart || pick.cap || (pick.style && !boardScope)) {
        store.setSelectionKeyPart(keyPart ? { id: keyPart.part, socket: keyPart.socket } : null, pick.cap, keys, boardScope ? undefined : pick.style);
      }
      if (pick.style && boardScope) {
        store.updateParams({ defaultKeycapProfile: pick.style });
        store.setSelectionKeyPart(null, undefined, boardStyled.map(([id]) => id), pick.style);
      }
      store.commitTransaction();
    },
  };
}
