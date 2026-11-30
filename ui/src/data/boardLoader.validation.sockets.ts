/**
 * boardLoader.validation.sockets -- the sockets a board file's keys name, checked against the peripheral catalog at load
 * (`validateKeySockets`). It reads the catalog, so it stays out of the validation module the board-write server loads
 * on the node side.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard } from '../types/lykillBoard';
import { BoardValidationError } from './boardLoader.validation.fail';
import { ROTARY_SOCKETS } from './partCatalog';
import { findSocketVariantOption } from './socketVariants';

/**
 * Every socket a key names (`socket`, after the spec table is laid into the keys) is one a socket folder of the
 * catalog declares: a key socket variant or a rotary socket. A socket no folder declares (a folder renamed or
 * removed while the board still names it) refuses the board, naming the socket and the first key that holds it, so the
 * load fails where it can be read, not at the first step that needs the socket's size.
 */
export function validateKeySockets(board: LykillBoard, source: string): void {
  const unknown = new Map<string, string>();
  for (const key of board.switches) {
    const socket = key.socket;
    if (socket === undefined || findSocketVariantOption(socket) || ROTARY_SOCKETS[socket]) continue;
    if (!unknown.has(socket)) unknown.set(socket, key.id);
  }
  if (unknown.size === 0) return;
  const named = [...unknown].map(([socket, keyId]) => `"${socket}" (first on key ${keyId})`).join(', ');
  throw new BoardValidationError(board.id, source, 'switches[].socket',
    `names ${named}: no socket folder in assets/peripherals declares it (a renamed or removed folder?)`);
}
