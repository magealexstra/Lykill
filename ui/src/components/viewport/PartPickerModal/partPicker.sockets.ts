/**
 * partPicker.sockets -- what a part sits in, as the picker's socket strip lists it. Pure data, no React. The same shape
 * serves every part: a key part's own sockets (a switch's, an encoder's, a potentiometer's), the sockets a PCB
 * encoder record can stand in, the sockets a rotary part of the board is set in, and the one mount any other part on a
 * wall stands on (or the socket a power switch is set in).
 * Each entry is an image and a name; a socket the board's mode refuses is not an entry.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { PCB_ENCODER_SOCKET } from '@/data/encoderRegistry';
import { optionInSocket, type WallPartOption } from '@/data/wallParts';
import { PICKER_PARTS, socketsForMode, type PickerMode, type PickerPart } from './partPicker.parts';
import type { WallPickerPart } from './partPicker.wallParts.types';

/** One entry of the strip. */
export interface SocketChoice {
  id: string;
  label: string;
  /** The entry's thumbnail; '' where it has none. */
  thumbPath: string;
  /** The socket the board's PCB is made for: marked with a green border. */
  fits: boolean;
}

/** A chip on top of a strip (the cap size's Horizontal / Vertical): it does not close the strip. */
interface SlotChip {
  id: string;
  label: string;
  title: string;
  active: boolean;
  onPick: () => void;
}

/** A tile drawn as text in place of an image (the cap size, the cap style): its name, its description, what it reads
 * when its value is empty, and the chips on top of its strip. */
interface TextTile {
  label: string;
  info: string;
  blank: string;
  chips: SlotChip[];
}

/** What the info panel's tile and strip are given: the socket's, the cap size's, the cap style's. */
export interface SocketSlot {
  /** Names what the choices belong to: the strip closes when it changes. */
  owner: string;
  choices: SocketChoice[];
  /** The entry in effect; null when the selected keys hold different ones (MIXED). */
  value: string | null;
  onPick: (id: string) => void;
  /** Set where the tile is text, not an image. */
  text?: TextTile;
}

/** Every socket of `part` the board's mode lists, its default first. */
export function keyPartChoices(part: PickerPart, mode: PickerMode): SocketChoice[] {
  return socketsForMode(part, mode).map((socket) => ({ id: socket.id, label: socket.label, thumbPath: socket.thumbPath, fits: false }));
}

/** Every socket a PCB encoder record can take for `part`: all of them takable, the one made for the PCB marked. */
export function encoderRecordChoices(part: PickerPart): SocketChoice[] {
  return part.sockets.map((socket) => ({
    id: socket.id, label: socket.label, thumbPath: socket.thumbPath, fits: socket.id === PCB_ENCODER_SOCKET,
  }));
}

/** The entries of a part on a wall: a rotary part's every socket (the part set in each, `socketOptions`, its own first),
 * else the one mount it is set in the wall by (a power switch's socket among them), or 'No mount' for a part drawn
 * alone. A mount's image is the thumbnail rendered beside its model (`<model>.thumb.png`, `npm run parts:thumbs`); a
 * rotary socket's is its folder's. */
export function wallMountChoices(option: WallPartOption): SocketChoice[] {
  if (option.socketOptions) {
    const part = PICKER_PARTS.find((p) => p.id === option.value);
    if (!part) throw new Error(`part ${option.value} sits in several sockets and the picker lists no such part`);
    return option.socketOptions.map((o) => {
      const socket = part.sockets.find((s) => s.id === o.socket);
      if (!socket) throw new Error(`part ${option.value} is set in ${o.socket}, which the picker lists no socket for`);
      return { id: socket.id, label: socket.label, thumbPath: socket.thumbPath, fits: false };
    });
  }
  const label = !option.mount ? 'No mount' : `${option.label} mount`;
  const thumbPath = option.mount ? option.mount.glbPath.replace(/\.glb$/, '.thumb.png') : '';
  return [{ id: option.value, label, thumbPath, fits: false }];
}

/** The socket slot of a rotary part of the board, the one control the picker's panel and the key edit window both
 * draw: every socket the part takes (`wallMountChoices`), `value` the one in effect (null: none shown), and a tap on an
 * entry handing `onPick` the socket it stands for (null where it is the part's own). */
export function rotarySocketSlot(part: Pick<WallPickerPart, 'id' | 'option'>, value: string | null, onPick: (socket: string | null) => void): SocketSlot {
  return {
    owner: part.id,
    choices: wallMountChoices(part.option),
    value,
    onPick: (id) => onPick(optionInSocket(part.option, id).socket ?? null),
  };
}
