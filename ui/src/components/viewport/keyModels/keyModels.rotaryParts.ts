/**
 * keyModels.rotaryParts.ts -- the two reads of the rotary parts a key can hold (the rotary socket asset type is
 * `RotarySocketModel`, `data/partCatalog.sockets.ts`). The
 * parts are the folders of kind `keyRotary` (`KEY_ROTARY_PARTS`, `partCatalog.ts`), each with the sockets it may take
 * and where it sits in each; the part picker, the viewport and the flat engine's key-socket path read them from the
 * catalog. The socket assets and the choice of a socket for a key are `keyModels.rotarySockets.ts`.
 *
 * A key names its part (`LykillSwitch.part`) and its socket (`socket`), or the app's choice over them
 * (`KeyOverride.part`); what a key holds is `resolveKeyPart`'s (`keyModels.keyPart.ts`). The socket must be one the
 * part allows (the KY-040 breakout socket never takes a standard EC11); a key naming none, or one its part does not
 * allow, takes the part's first socket, the hand-wired one.
 *
 * Frames: every socket GLB has z 0 at the plate's top (the bottom of its top chamfer; the WH148 socket has no
 * chamfer, so its top face), the shaft axis at the origin. Every part GLB has the shaft axis at the origin; the
 * seat is how far its GLB frame is raised above the plate's top in that socket.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { KEY_ROTARY_PARTS } from '@/data/partCatalog';
import type { LykillRotaryFamily } from '@/types/lykillBoard.keyPart';

if (!Object.prototype.hasOwnProperty.call(KEY_ROTARY_PARTS, 'ec11_rotary')) throw new Error('the peripheral catalog declares no part ec11_rotary of kind keyRotary');

/** Whether `part` names a rotary part. */
export function isRotaryFamily(part: string | undefined): part is LykillRotaryFamily {
  return part !== undefined && Object.prototype.hasOwnProperty.call(KEY_ROTARY_PARTS, part);
}

/** Where a rotary part's GLB origin stands above the PCB's top when its body's underside rests on the PCB (a PCB board in
 * PCB mode, whichever socket is around it); `null` for a part whose body underside is not read. */
export function pcbBodySeatMm(family: LykillRotaryFamily): number | null {
  return KEY_ROTARY_PARTS[family].bodyUndersideBelowOriginMm ?? null;
}
