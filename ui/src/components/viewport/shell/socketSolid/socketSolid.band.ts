/**
 * socketSolid.band.ts -- a socket's scanned band and a switch standard's stock socket.
 *
 * A socket is never modified: no deepen, no merge, no seat gap, no key. Neither engine
 * cuts a GLB; both read each socket's SCANNED BAND, the `band` rows of each socket folder's `dimensions.json` (`part.socket.band`, written by
 * `npm run sockets:measure -- --bands`): the rectangle, the height, the band's top at the socket's z 0. This file holds
 * the readers of those rows:
 *   - `socketBandDepthMm`: the band's height, mm (the rim slider's floor, the sculpted height floor);
 *   - `socketBandRectOf`: the band's rectangle in the socket's own frame, the flat plate's hole for that socket
 *     (`flat/flatPlate`: the slab's hole is the band, the whole GLB is unioned into it in a full build);
 *   - `socketBandParent`: a standard's stock socket, the one its keep-out box is read from.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SocketVariant, SwitchType } from '@/types/keyboardTypes';
import type { SocketBandScan } from '@/types/keyboardTypes.catalogEnums';
import { findSocketVariantOption, getDefaultSocketVariant, resolveSocketBandHeightMm } from '@/data/socketVariants';
import type { SocketPlanRect } from './socketSolid.types';

/** A socket's band height, mm: the scanned band row of the model it mounts on `switchType`
 * (`resolveSocketBandHeightMm`, `SocketBandScan.heightMm`; MX `mx` 4.70, the One-for-All 3.00, a Choc solder 2.20).
 * `socketVariant` is the variant the board mounts; absent, the standard's stock socket (`socketBandParent`). Throws,
 * named, when the variant is unknown or holds no scanned band. */
export function socketBandDepthMm(switchType: SwitchType, socketVariant?: string | null): number {
  const variant = socketVariant || socketBandParent(switchType).socketVariant;
  const heightMm = resolveSocketBandHeightMm(variant, switchType);
  if (heightMm === undefined) throw new Error(`socket band: socket '${variant}' has no scanned band (npm run sockets:measure -- --bands)`);
  return heightMm;
}

/** The scanned band row of the GLB at `glbPath` (a leading slash is ignored) for `socketVariant`. Throws, named, when
 * the registry holds no row for that file. */
function socketBandScanOfFile(socketVariant: string, glbPath: string): SocketBandScan {
  const file = (p: string): string => p.replace(/^\//, '');
  const scan = findSocketVariantOption(socketVariant)?.band.find((b) => file(b.path) === file(glbPath));
  if (!scan) throw new Error(`socket band: socket '${socketVariant}' (${glbPath}) has no scanned band (npm run sockets:measure -- --bands)`);
  return scan;
}

/** The band's rectangle in the socket's own frame (its width, length and centre), where the flat plate's hole for
 * the socket is. */
export function socketBandRectOf(socketVariant: string, glbPath: string): SocketPlanRect {
  const scan = socketBandScanOfFile(socketVariant, glbPath);
  return {
    minXMm: scan.centreXMm - scan.widthXMm / 2,
    maxXMm: scan.centreXMm + scan.widthXMm / 2,
    minYMm: scan.centreYMm - scan.lengthYMm / 2,
    maxYMm: scan.centreYMm + scan.lengthYMm / 2,
  };
}

/** A switch standard's parent socket: its default variant, the stock socket its keep-out is read from. */
export function socketBandParent(switchType: SwitchType): { switchType: SwitchType; socketVariant: SocketVariant } {
  return { switchType, socketVariant: getDefaultSocketVariant(switchType) };
}
