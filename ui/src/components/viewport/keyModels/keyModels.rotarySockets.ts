/**
 * keyModels.rotarySockets.ts -- the part-and-socket choice a key makes among the rotary sockets the catalog declares
 * (`ROTARY_SOCKETS`, `data/partCatalog.ts`). It reads the bound catalog, so nothing the Vite config bundles imports
 * it; the pure part data it reads is `keyModels.rotaryParts.ts`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { KEY_ROTARY_PARTS, ROTARY_SOCKETS } from '@/data/partCatalog';
import type { PartMounting } from '@/data/peripheralCatalog.part';
import { isRotaryFamily } from './keyModels.rotaryParts';
import type { RotarySocketModel } from '@/data/partCatalog.sockets';
import type { LykillKeyPart, LykillKeySocket, LykillRotaryFamily } from '@/types/lykillBoard.keyPart';

/** An encoder key's part, its socket, its seat there and how the plate meets that socket (the fit's flag). */
export interface RotaryChoice {
  family: LykillRotaryFamily;
  socket: RotarySocketModel;
  seatAbovePlateTopMm: number;
  mounting: PartMounting;
}

/** The rotary part and socket a key names: the socket the part is made for (its first fit) when the key names none or
 * one the part does not take. A key naming no rotary part throws. */
export function resolveRotaryFit(key: { part?: LykillKeyPart; socket?: LykillKeySocket }): RotaryChoice {
  if (!isRotaryFamily(key.part)) throw new Error(`a rotary fit asked of ${JSON.stringify(key.part)}, which is no rotary part`);
  const part = KEY_ROTARY_PARTS[key.part];
  const fit = part.fits.find((f) => f.socket === key.socket) ?? part.fits[0];
  const socket = ROTARY_SOCKETS[fit.socket];
  if (!socket) throw new Error(`rotary part ${part.id} fits socket ${fit.socket}, which no encoder socket folder declares`);
  return { family: part.id, socket, seatAbovePlateTopMm: fit.seatAbovePlateTopMm, mounting: fit.mounting };
}
