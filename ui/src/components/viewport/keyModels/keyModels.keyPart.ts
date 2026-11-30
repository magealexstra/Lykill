/**
 * keyModels.keyPart.ts -- what one key holds: its part, the socket the part sits in and, for a
 * switch, its cap. Pure rules over the parts' one list, no React or three.js: the drawn key, both engines' per-key
 * socket, the keep-out box and the collision detector's pair test read a key's part from here.
 *
 * The list: the switch standards (`KEY_PARTS`, `partCatalog.ts`, each declared by its folder and keyed by the store's
 * spelling, `MX`, `ChocV2`, `ChocV1`, `KS33`) and the rotary parts (`KEY_ROTARY_PARTS`, `partCatalog.ts`). A key names
 * its part (`LykillSwitch.part`) and its socket (`socket`), or the app's choice over both (`KeyOverride.part`, laid
 * into the key's node by `keyPartFieldsOf`: the one rule every node and every reader of a file switch lays them by; a
 * part the app cleared reads as none, the board's).
 *
 * The rules, per key:
 *   - a rotary part: that part, at its socket (`resolveRotaryFit`);
 *   - no part: the board-wide switch and cap (an encoder key naming no part included: the collisions bar names it,
 *     `encoder_no_part`), in the socket it names when the board's standard takes it, else the board's socket variant;
 *   - a switch standard: that standard; the socket it names when the standard takes it (`socketVariants.ts`), else
 *     the board's variant when the standard takes that, else the standard's default (`getDefaultSocketVariant`);
 *     the cap the board's profile on the board's own standard, else the standard's cap (`defaultKeycapProfileOf`:
 *     an MX cap on an MX switch, a Choc cap on a Choc), unless the key names its own profile (`keycapProfile`: the board
 *     file's, or the app's `KeyOverride.profile`), which wins on every key. The cap's size stays the key's `unitWidth` / `unitHeight`.
 * A key whose socket is not the board's (another standard, or another variant) takes its own socket: `ownSocket`.
 * A switch stands on its socket by the socket's seat (`keySwitchSeatMm`): the pose places the switch, the socket stands
 * that far under the switch's base.
 * `resolveKeySocket` answers the part and its socket alone, with no cap (the plate's and the keep-out box's question);
 * `resolveKeySwitchCap` the switch and its cap alone, with no socket (the keep-out body's); `resolveKeyPart` all three.
 * A switch whose standard spaces keys wider than the PCB's keys sit (`BoardPartSelection.pcbSpacing`: an MX switch on a
 * Choc-pitch PCB) takes no cap, since no cap of its standard fits that spacing: `capRefusal` says so. A key whose profile
 * is not one of the app's (`isKnownKeycapProfile`) takes no cap either, and the collisions bar names it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { KeycapProfile, KeyNode, SocketVariant, SwitchType } from '@/types/keyboardTypes';
import { findSocketVariantOption, getDefaultSocketVariant, isSocketVariantCompatible, resolveSocketSeatAboveMm } from '@/data/socketVariants';
import { SWITCH_TYPE_LABEL, capFitsSpacing, defaultKeycapProfileOf } from '@/data/boardSwitchStandard';
import { switchPitchMm } from '@/data/keyPitch';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import { KEYCAP_FOOTPRINT_MM } from '@/data/keyPitch.footprints';
import { KEY_PARTS } from '@/data/partCatalog';
import { isRotaryFamily } from './keyModels.rotaryParts';
import { resolveRotaryFit, type RotaryChoice } from './keyModels.rotarySockets';
import type { SwitchFamily } from '@/types/keyboardTypes.catalogEnums';
import type { KeyOverride } from '@/types/keyboardTypes.keyOverride';

/** The fields of a key a part is read from (a `KeyNode`, or a `LykillSwitch`). */
export type KeyPartFields = Pick<KeyNode, 'part' | 'socket' | 'keycapProfile'>;

/** The board-wide switch and socket a key naming no part takes. */
export interface BoardSocketSelection {
  switchType: SwitchType;
  socketVariant: SocketVariant | string;
}

/** The board-wide switch and cap a key naming no part takes. */
type BoardCapSelection = Pick<BoardPartSelection, 'switchType' | 'keycapProfile'>;

/** The board-wide selection a key naming no part takes. */
export interface BoardPartSelection extends BoardSocketSelection {
  keycapProfile: KeycapProfile;
  /** The standard whose spacing the PCB's keys sit at, when the keys are on a PCB in PCB mode (`pcbSpacingStandardOf`). */
  pcbSpacing?: SwitchType;
}

/** A key holding a switch, and the socket it sits in. */
interface KeySwitchSocket {
  kind: 'switch';
  switchType: SwitchType;
  socketVariant: SocketVariant | string;
  /** The key's socket is not the board's (another standard or another variant): it takes its own socket. */
  ownSocket: boolean;
}

/** A key holding a switch, with its cap. */
interface KeySwitchPart extends KeySwitchSocket {
  keycapProfile: KeycapProfile;
  /** Why the key wears no cap (a user-facing line); null when it wears one. */
  capRefusal: string | null;
}

/** A key holding a rotary part, at its socket's seat. */
interface KeyRotaryPart extends RotaryChoice {
  kind: 'rotary';
}

type KeySocket = KeySwitchSocket | KeyRotaryPart;

type KeyPart = KeySwitchPart | KeyRotaryPart;

/** Whether `part` names a switch standard of the catalog's key parts. */
export function isSwitchFamily(part: string | undefined): part is SwitchFamily {
  return part !== undefined && Object.prototype.hasOwnProperty.call(KEY_PARTS, part);
}

/** Whether the key holds a rotary part. */
function isRotaryKey(key: KeyPartFields): boolean {
  return isRotaryFamily(key.part);
}

/** Whether `profile` is one of the app's keycap profiles (the `KeycapProfile` union, whose caps have GLB assets). */
export function isKnownKeycapProfile(profile: string): profile is KeycapProfile {
  return Object.prototype.hasOwnProperty.call(KEYCAP_FOOTPRINT_MM, profile);
}

/** Why a switch of `switchType` wearing `profile` wears no cap on a PCB whose keys sit at `pcbSpacing`'s spacing, or has
 * no profile to draw; null when it wears one. */
function capRefusalOf(switchType: SwitchType, profile: string, pcbSpacing: SwitchType | undefined): string | null {
  if (!isKnownKeycapProfile(profile)) return `"${profile}" is not a keycap profile of the app, so the key is drawn without a cap.`;
  if (!pcbSpacing) return null;
  if (capFitsSpacing(switchType, pcbSpacing)) return null;
  const keys = switchPitchMm(pcbSpacing);
  return `No ${SWITCH_TYPE_LABEL[switchType]} cap fits this PCB's ${SWITCH_TYPE_LABEL[pcbSpacing]} key spacing (${keys.x} by ${keys.y} mm), so the key is drawn without one.`;
}

/** What `key` holds and the socket it sits in, against the board-wide switch and socket (the header's rules
 * without the cap): what the keep-out and the placeholder plan read. */
export function resolveKeySocket(key: Pick<KeyPartFields, 'part' | 'socket'>, board: BoardSocketSelection): KeySocket {
  if (isRotaryKey(key)) return { kind: 'rotary', ...resolveRotaryFit(key) };
  const named = findSocketVariantOption(key.socket)?.id;
  const boardVariant = findSocketVariantOption(board.socketVariant)?.id;
  if (!isSwitchFamily(key.part)) {
    const own = named !== undefined && named !== boardVariant && isSocketVariantCompatible(named, board.switchType);
    return { kind: 'switch', switchType: board.switchType, socketVariant: own ? named : board.socketVariant, ownSocket: own };
  }
  const switchType: SwitchType = key.part;
  const socketVariant: SocketVariant = named && isSocketVariantCompatible(named, switchType)
    ? named
    : boardVariant && isSocketVariantCompatible(boardVariant, switchType) ? boardVariant : getDefaultSocketVariant(switchType);
  return { kind: 'switch', switchType, socketVariant, ownSocket: switchType !== board.switchType || socketVariant !== boardVariant };
}

/** How far the switch a key holds stands above its socket's top face, mm (`resolveSocketSeatAboveMm`): the one figure
 * every socket is placed against its switch by, the drawn model and the plate's socket alike. 0 for a rotary key, whose
 * part stands at its own seat (`seatAbovePlateTopMm`). */
export function keySwitchSeatMm(held: KeySocket): number {
  return held.kind === 'switch' ? resolveSocketSeatAboveMm(held.socketVariant) : 0;
}

/** The cap a key holding a switch of `switchType` wears (the header's cap rule). */
function capProfileOf(key: Pick<KeyPartFields, 'keycapProfile'>, switchType: SwitchType, board: BoardCapSelection): KeycapProfile {
  return key.keycapProfile ?? (switchType === board.switchType ? board.keycapProfile : defaultKeycapProfileOf(switchType));
}

/** The switch `key` holds and the cap it wears, against the board-wide switch and cap, with no socket (the keep-out
 * body's question: its box is the switch's and the cap's); null for a rotary key. */
export function resolveKeySwitchCap(
  key: KeyPartFields, board: BoardCapSelection,
): { switchType: SwitchType; keycapProfile: KeycapProfile } | null {
  if (isRotaryKey(key)) return null;
  const switchType = isSwitchFamily(key.part) ? key.part : board.switchType;
  return { switchType, keycapProfile: capProfileOf(key, switchType, board) };
}

/** What `key` holds, against the board-wide `board` selection (see the header for the rules). */
export function resolveKeyPart(key: KeyPartFields, board: BoardPartSelection): KeyPart {
  const held = resolveKeySocket(key, board);
  if (held.kind === 'rotary') return held;
  const keycapProfile = capProfileOf(key, held.switchType, board);
  return { ...held, keycapProfile, capRefusal: capRefusalOf(held.switchType, keycapProfile, board.pcbSpacing) };
}

/**
 * A key's part fields as the app holds them: the board file's (`file`) under the app's own choice (`own`): its part
 * and socket together (`KeyOverride.part`; `null` clears both, so the key takes the board's) and its profile
 * (`KeyOverride.profile`).
 */
export function keyPartFieldsOf(file: KeyPartFields, own: Pick<KeyOverride, 'part' | 'profile'> | undefined): KeyPartFields {
  const chosen = own?.part;
  if (chosen === null) return { part: undefined, socket: undefined, keycapProfile: own?.profile ?? file.keycapProfile };
  return {
    part: chosen ? chosen.id : file.part,
    socket: chosen ? chosen.socket : file.socket,
    keycapProfile: own?.profile ?? file.keycapProfile,
  };
}

/** Every switch and socket `keys` sit in (`resolveKeySocket`), each once; a rotary key takes no part in it. */
export function keySwitchSocketsOf(
  keys: Iterable<Pick<KeyPartFields, 'part' | 'socket'>>, board: BoardSocketSelection,
): BoardSocketSelection[] {
  const held = new Map<string, BoardSocketSelection>();
  for (const key of keys) {
    const part = resolveKeySocket(key, board);
    if (part.kind === 'switch') held.set(`${part.switchType}|${part.socketVariant}`, { switchType: part.switchType, socketVariant: part.socketVariant });
  }
  return [...held.values()];
}

/** How far the deepest socket body `keys` sit in reaches under the plate's top, mm: each key's own socket
 * (`keySwitchSocketsOf`) at its model height (`socketModelHeightMmOf`); the board's socket on keys holding no switch. */
export function deepestKeySocketMm(keys: Iterable<Pick<KeyPartFields, 'part' | 'socket'>>, board: BoardSocketSelection): number {
  const held = keySwitchSocketsOf(keys, board);
  return Math.max(...(held.length > 0 ? held : [board]).map((s) => socketModelHeightMmOf(s.socketVariant, s.switchType)));
}
