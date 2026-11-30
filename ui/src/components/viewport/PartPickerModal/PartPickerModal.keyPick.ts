/**
 * PartPickerModal.keyPick -- the keys' own pick, the one set of controls the picker and the key edit window share: the
 * part a key takes (a switch standard or a rotary part) tapped on its card, the socket it will sit in, the cap style and
 * the cap size (`useCapPick`). Each is read against what the keys hold (`PickerSelection`: the picker's keys, or the
 * window's pinned ones) and counts only where it differs from it (MIXED counts as differing); `pickOf` is what the
 * selection's `pick` commits, in one undo step. The info panel's tiles (`socketSlot`, `capSlots`) and a card's state
 * (`cardOf`) come from here. A tap selects, never applies.
 *
 * A TAP ON A PART CARD: a second tap on the part tapped clears the pick; a part with no socket on the board does nothing;
 * a part the keys already hold keeps their sockets (a socket is a choice of its own); a part that changes them takes a
 * socket: the one every key holds when the part takes it (a rotary part), else the part's default for the board's mode.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useState } from 'react';
import { isRotaryFamily } from '@/components/viewport/keyModels/keyModels.rotaryParts';
import type { LykillKeyPart, LykillKeySocket } from '@/types/lykillBoard.keyPart';
import { pickerPartOf, socketsForMode, unpickableReason, type PickerPart, type PickerSocket } from './partPicker.parts';
import { socketOfPart } from './partPicker.info';
import type { PickerPick, PickerSelection } from './partPicker.selection';
import { keyPartChoices, type SocketSlot } from './partPicker.sockets';
import { capSlotsOf, useCapPick, type CapPick } from './PartPickerModal.cap';

/** The part tapped and the socket chosen, not yet applied. It is held apart from the pick, since the selection the pick
 * reads is made from the part tapped (`usePickerSelection`). */
export interface KeyTap {
  part: LykillKeyPart | null;
  socket: LykillKeySocket | null;
  set: (part: LykillKeyPart | null, socket: LykillKeySocket | null) => void;
}

export function useKeyTap(): KeyTap {
  const [tapped, setTapped] = useState<{ part: LykillKeyPart | null; socket: LykillKeySocket | null }>({ part: null, socket: null });
  return { ...tapped, set: (part, socket) => setTapped({ part, socket }) };
}

/** What a part card shows and does. */
interface KeyCardState {
  /** The card's part is tapped. */
  tapped: boolean;
  /** The card is lit: tapped, else (nothing tapped) the one the keys hold. */
  selected: boolean;
  /** Every key holds this part. */
  current: boolean;
  /** Why the card cannot be picked; null when it can. */
  reason: string | null;
  onPick: () => void;
}

export interface KeyPick {
  /** The part tapped; undefined with none. */
  chosenPart: PickerPart | undefined;
  /** The part and the socket the keys hold; undefined under MIXED or with no keys. */
  heldPart: PickerPart | undefined;
  heldSocket: PickerSocket | undefined;
  /** The part and the socket the info panel shows: the tapped, else the held. */
  infoPart: PickerPart | undefined;
  infoSocket: PickerSocket | undefined;
  cap: CapPick;
  /** The socket tile (the part shown and its sockets); null with no part shown. */
  socketSlot: SocketSlot | null;
  /** The cap style and cap size tiles. */
  capSlots: SocketSlot[];
  /** Whether a pick would change the keys. */
  differs: boolean;
  /** A part card's state. */
  cardOf: (part: PickerPart) => KeyCardState;
  /** The keys' share of a pick: the part with its socket, the cap size, the cap style, each only where it changes. */
  pickOf: () => PickerPick;
  /** Forgets what was tapped and chosen. */
  clear: () => void;
}

/**
 * The keys' pick over `tap` and `selection`. `onTap` hears every tap a card or a tile makes, `cleared` when the tap took
 * the pick back (the picker clears its own selection with it).
 */
export function useKeyPick(tap: KeyTap, selection: PickerSelection, onTap?: (cleared: boolean) => void): KeyPick {
  const { mode } = selection;
  const chosenPart = pickerPartOf(tap.part ?? undefined);
  const heldPart = pickerPartOf(selection.part.value);
  const heldSocket = heldPart ? socketOfPart(heldPart, selection.socket.value) : undefined;
  const partChanges = tap.part !== null && (selection.part.mixed || selection.part.value !== tap.part);
  const socketChanges = tap.socket !== null && (partChanges || selection.socket.mixed || selection.socket.value !== tap.socket);
  const infoPart = chosenPart ?? (selection.part.mixed ? undefined : heldPart);
  const infoSocket = infoPart ? socketOfPart(infoPart, tap.socket ?? (selection.socket.mixed ? undefined : selection.socket.value)) : undefined;
  const cap = useCapPick(selection, infoPart, infoSocket);

  const clear = (): void => {
    tap.set(null, null);
    cap.clear();
  };
  const tapPart = (id: LykillKeyPart): void => {
    if (tap.part === id) {
      clear();
      onTap?.(true);
      return;
    }
    const part = pickerPartOf(id);
    const takable = part ? socketsForMode(part, mode) : [];
    if (!part || takable.length === 0) return;
    const holds = selection.count === 0 ? selection.boardParts.has(id) : !selection.part.mixed && selection.part.value === id;
    const kept = !holds && isRotaryFamily(part.id) && selection.socket.value !== undefined
      ? takable.find((s) => s.id === selection.socket.value) : undefined;
    tap.set(part.id, holds ? null : (kept ?? takable[0]).id);
    onTap?.(false);
  };
  const tapSocket = (part: LykillKeyPart, socket: LykillKeySocket): void => {
    tap.set(part, socket);
    onTap?.(false);
  };

  const socketSlot: SocketSlot | null = infoPart ? {
    owner: infoPart.id,
    choices: keyPartChoices(infoPart, mode),
    value: tap.socket ?? (selection.socket.mixed ? null : selection.socket.value ?? null),
    onPick: (id) => tapSocket(infoPart.id, id as LykillKeySocket),
  } : null;

  return {
    chosenPart,
    heldPart,
    heldSocket,
    infoPart,
    infoSocket,
    cap,
    socketSlot,
    capSlots: capSlotsOf(cap),
    differs: cap.styleToApply !== null || (selection.targetCount > 0 && (socketChanges || cap.sizeToApply !== null)),
    cardOf: (part) => ({
      tapped: tap.part === part.id,
      selected: tap.part === null ? selection.part.value === part.id : tap.part === part.id,
      current: selection.part.value === part.id,
      reason: unpickableReason(part, mode),
      onPick: () => tapPart(part.id),
    }),
    pickOf: () => ({
      ...(socketChanges && infoPart && tap.socket !== null ? { part: { part: infoPart.id, socket: tap.socket } } : {}),
      ...(cap.sizeToApply ? { cap: cap.sizeToApply } : {}),
      ...(cap.styleToApply ? { style: cap.styleToApply } : {}),
    }),
    clear,
  };
}
