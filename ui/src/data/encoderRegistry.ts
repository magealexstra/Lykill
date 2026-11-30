/**
 * Encoder registry: the rotary parts a PCB board's encoder record can take, as `partCatalog.ts` lists the MCUs. The
 * parts are the rotary parts a key can hold (`KEY_ROTARY_PART_LIST`, `partCatalog.ts`): no list of their own. An
 * encoder record is a socket in the faceplate; only a part with a socket made for a PCB (`PCB_ENCODER_SOCKET`) stands
 * in it.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import { KEY_ROTARY_PART_LIST, ROTARY_SOCKETS } from './partCatalog';
import { PERIPHERAL_CATALOG } from './peripheralCatalog';
import type { WallPartOption } from './wallParts';
import type { RotarySocketModel } from './partCatalog.sockets';

/** The socket a PCB board's encoder record takes in its faceplate. */
export const PCB_ENCODER_SOCKET = 'ec11_pcb' as const;

export const ENCODER_OPTIONS: readonly WallPartOption[] = KEY_ROTARY_PART_LIST.map((part): WallPartOption => {
  const entry = PERIPHERAL_CATALOG[`encoders/${part.id}`];
  const label = entry?.name ?? part.label;
  return {
    value: part.id,
    label,
    desc: `${label}, soldered to the PCB; its socket is part of the faceplate`,
    glbPath: '',
    thumbPath: entry?.thumbPath || undefined,
    mount: null,
  };
});

/** The encoder option `encoderType` names; `null` for none (`none`, unset, or a name the registry does not list). */
export function getEncoderDefinition(encoderType?: string | null): WallPartOption | null {
  return ENCODER_OPTIONS.find((o) => o.value === encoderType) ?? null;
}

/** The socket `socketId` of the part `encoderType`, a socket the part takes; `null` where it takes none such (it is not
 * drawn). */
export function encoderSocketOf(encoderType: string | null | undefined, socketId: string): RotarySocketModel | null {
  const part = KEY_ROTARY_PART_LIST.find((p) => p.id === encoderType);
  const fit = part?.fits.find((f) => f.socket === socketId);
  return fit ? ROTARY_SOCKETS[fit.socket] : null;
}

/** The PCB socket the part `encoderType` stands in; `null` where it has none. */
export const pcbEncoderSocketOf = (encoderType?: string | null): RotarySocketModel | null => encoderSocketOf(encoderType, PCB_ENCODER_SOCKET);
