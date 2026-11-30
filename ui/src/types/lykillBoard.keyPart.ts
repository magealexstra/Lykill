/**
 * The part a key holds and the socket it sits in, as a board file names them (`LykillSwitch.part`, `socket`): a switch
 * standard or a rotary part, a switch socket variant or a rotary socket.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeycapProfile, SocketVariant, SwitchFamily } from './keyboardTypes.catalogEnums';

/** A key's own part: a switch standard or a rotary part. */
export type LykillKeyPart = SwitchFamily | LykillRotaryFamily;

/** The socket a key's own part sits in: a switch socket variant or a rotary socket. */
export type LykillKeySocket = SocketVariant | LykillRotarySocket;

/** The rotary parts an encoder key can hold, by catalog family. */
export type LykillRotaryFamily = "ec11_rotary" | "ky040_sunfounder" | "wh148_potentiometer";

/** The rotary sockets, by the socket asset's variant folder. */
export type LykillRotarySocket = "ec11_handwired" | "ec11_pcb" | "ky040_sunfounder_handwired" | "wh148_handwired";

/**
 * One entry of a board file's spec table (`LykillBoard.keySpecs`): the fields keys share, a switch's `part`, `socket`,
 * `keycapProfile` and cap size. A field the entry lacks, the key lacks. The table is the file's alone: the loader lays
 * an entry's fields into each key that names it (`expandKeySpecs`), and a save pools the keys' own fields back into it
 * (`poolKeySpecs`).
 */
export interface LykillKeySpec {
  part?: LykillKeyPart;
  socket?: LykillKeySocket;
  keycapProfile?: KeycapProfile;
  unitWidth?: number;
  unitHeight?: number;
}
