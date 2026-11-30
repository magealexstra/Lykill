/**
 * sculptedPlate.band.ts -- every socket's PLACEHOLDER (a socket is never modified; the plate is built from
 * placeholders, plain boxes the size of each socket's band).
 *
 * The plate takes every socket mounted to it and reads the socket's own band, SCANNED off its GLB (`npm run
 * sockets:measure -- --bands`, the registry's `band` rows): the rectangle by its height, the band's top at the socket's
 * z 0. Each socket's template (`PlateSocket.tpl`) is that box and nothing else: no cutout, no opening, its six faces two
 * triangles each (the loft and the zipper open a side face by its two). Every stage (the soup, the lean, the lofts and
 * zippers, the web hulls, the thumb rule, the notches, the steps) reads it. Which GLB a socket mounts is its key's:
 *   - a switch key: its own socket variant (`resolveKeySocket`: the variant it names when its standard takes it, else
 *     the board's, else its standard's default), the file `resolveSocketModelPath` gives for the half's side and LED
 *     orientation;
 *   - a rotary key: its rotary socket's GLB (`resolveRotaryFit`);
 *   - a part set in the faceplate: its mount's GLB and the band it declares (`SocketCriticalPoints3D.ownBand`), as deep
 *     as its mounting rule lets the plate cover it (`socketPlateMeetOf`, the keys' band the plate's thickness: a top face
 *     down socket's band never past its limit nor the plate's thickness, the rest of the socket hanging below).
 * A socket whose GLB has no band row throws, named: a key never falls back to another socket's box. A band off its
 * socket's centre (the WH148's) is read in the band's own frame (`socketBandFrameOf`), the box centred on it. The plate
 * therefore follows the socket chosen, not the standard; two neighbours of different height meet top to top and foot
 * to foot in the loft (`sculptedPlate.loft.ts`).
 *
 * THE OPENING (`bandOpeningOf`): the placeholder stays a box (the lofts and zippers stitch its faces), but the hole a
 * part set in the faceplate is cut by is its band's rectangle with the corners rounded by the radius the part declares
 * for its opening (`SocketOwnBand.cornerMm`, read by the flat plate's own reader, `mountToWall.faceplate.ts`), the
 * section the flat plate cuts the same hole with. A key's socket, and a part declaring 0, cuts a square box.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d';
import { roundedRectOf } from '../../mountToWall/mountToWall.cutter';
import type { SocketBandScan, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { socketBandDepthMm, socketPlateMeetOf, type SocketCriticalPoints3D } from '../../shell/socketSolid';
import { findSocketVariantOption } from '@/data/socketVariants';
import { resolveKeySocket } from '../../keyModels/keyModels.keyPart';
import { resolveSocketModelPath } from '../../keyModels/keyModels.socketPaths';
import type { CTri, PlateSocket, SocketTemplate } from './sculptedPlate.types';
import { KeyNamedError } from '../../validation/keyNamedError';

/** How far off its socket's centre a band may be and still count as centred, mm. */
const BAND_CENTRE_TOLERANCE_MM = 1e-3;

/** What a half's sockets' placeholders are resolved against: the board-wide switch and socket variant a key naming no
 * part takes, and the half's side and LED orientation (which file of a two-LED socket it mounts). */
export interface SocketPlaceholderBoard {
  switchType: SwitchType;
  socketVariant: string;
  side: 'left' | 'right';
  ledOrientation: 'auto_hand' | 'north' | 'south';
}

/** A socket's scanned band: which socket it is (a variant or a rotary socket id), the GLB it mounts, the band row and
 * the GLB's own frame in the socket's (a part's own socket, `SocketCriticalPoints3D.ownBand`; absent: the GLB is drawn
 * in the socket's frame). */
interface SocketBandScanOf {
  socket: string;
  path: string;
  scan: Pick<SocketBandScan, 'widthXMm' | 'lengthYMm' | 'centreXMm' | 'centreYMm' | 'heightMm' | 'datumShiftMm'>;
  fileMatrix?: number[];
}

/** The GLB `s` mounts and its band row (see the header); a part's own socket, its own band, centred on its frame.
 * Throws, named, when the registry holds no row for that file. */
export function socketBandScanOf(s: SocketCriticalPoints3D, board: SocketPlaceholderBoard): SocketBandScanOf {
  const own = s.ownBand;
  if (own) {
    // The plate meets a part's own socket by its rule (`socketSolid.mounting.ts`), the keys' band its thickness.
    const heightMm = socketPlateMeetOf(s.mounting, own.heightMm, socketBandDepthMm(board.switchType, board.socketVariant)).undersideDepthMm;
    return {
      socket: own.socket, path: own.path, fileMatrix: own.fileMatrix,
      scan: { widthXMm: own.widthXMm, lengthYMm: own.lengthYMm, centreXMm: 0, centreYMm: 0, heightMm, datumShiftMm: 0 },
    };
  }
  const part = resolveKeySocket(s, board);
  const file = (p: string): string => p.replace(/^\//, '');
  if (part.kind === 'rotary') {
    const model = part.socket;
    const scan = model.band.find((b) => file(b.path) === file(model.path));
    if (!scan) throw new KeyNamedError(`sculpted plate: socket ${s.keyId}'s rotary socket ${model.id} (${model.path}) has no scanned band (npm run sockets:measure -- --bands)`, [s.keyId]);
    return { socket: model.id, path: model.path, scan };
  }
  const path = resolveSocketModelPath(part.socketVariant, part.switchType, board.side, board.ledOrientation);
  const scan = findSocketVariantOption(part.socketVariant)?.band.find((b) => file(b.path) === file(path));
  if (!scan) throw new KeyNamedError(`sculpted plate: socket ${s.keyId}'s socket ${part.socketVariant} (${path}) has no scanned band (npm run sockets:measure -- --bands)`, [s.keyId]);
  return { socket: part.socketVariant, path, scan };
}

/** A plain box, `halfX` by `halfY` on x and y, its top at z 0 and its bottom at `-depth`: eight corners, six faces of two
 * outward triangles each. */
export function boxTemplate(halfX: number, halfY: number, depth: number, name: string): SocketTemplate {
  const localV: Vec3[] = [];
  for (const z of [-depth, 0]) for (const y of [-halfY, halfY]) for (const x of [-halfX, halfX]) localV.push([x, y, z]);
  // corner index: +1 for +x, +2 for +y, +4 for the top
  const localT: CTri[] = [
    [0, 2, 3], [0, 3, 1], // bottom
    [4, 5, 7], [4, 7, 6], // top
    [0, 1, 5], [0, 5, 4], // side -y
    [2, 6, 7], [2, 7, 3], // side +y
    [0, 4, 6], [0, 6, 2], // side -x
    [1, 3, 7], [1, 7, 5], // side +x
  ];
  return { localV, localT, halfX, halfY, depth, name };
}

/** A part's opening in its socket's own frame (see the header, THE OPENING): its band's rectangle drawn in by `inset` on
 * every side, its four corners rounded by the part's declared `cornerMm` (the section a part's cuts are made of,
 * `roundedRectOf`), from `zMin` up to `zMax`. The caller owns the result; every handle made on the way goes on `keep`. */
export function bandOpeningOf(
  mf: ManifoldToplevel, halfX: number, halfY: number, cornerMm: number, inset: number, zMin: number, zMax: number,
  keep: <T extends { delete(): void }>(x: T) => T,
): Manifold {
  const section = roundedRectOf(mf, 2 * (halfX - inset), 2 * (halfY - inset), Math.max(0, cornerMm - inset), keep);
  return keep(section.extrude(zMax - zMin)).translate([0, 0, zMin]);
}

/** One template per distinct box and socket, shared by every socket that mounts it (the soup tags a template once). */
const TEMPLATES = new Map<string, SocketTemplate>();

/** `s`'s placeholder (see the header): the band's box, centred on its own frame (`socketBandFrameOf`). */
export function socketPlaceholderOf(s: SocketCriticalPoints3D, board: SocketPlaceholderBoard): SocketTemplate {
  const { socket, scan } = socketBandScanOf(s, board);
  const name = `${socket} ${scan.widthXMm.toFixed(2)} x ${scan.lengthYMm.toFixed(2)} x ${scan.heightMm.toFixed(2)}`;
  let tpl = TEMPLATES.get(name);
  if (!tpl) {
    tpl = boxTemplate(scan.widthXMm / 2, scan.lengthYMm / 2, scan.heightMm, name);
    TEMPLATES.set(name, tpl);
  }
  return tpl;
}

/** `s` in its band's own frame: the pose moved to the band's centre when the socket's body is off its key axis (the
 * WH148's, y -21 to +10), so a placeholder is centred on the frame it is read in. Sockets are never modified: the GLB
 * stays at the key's pose (`placeSocketBodies`); only the plate's, walls' and mounting's reading of the socket moves.
 * `s` itself when the band is centred. */
export function socketBandFrameOf(s: SocketCriticalPoints3D, board: SocketPlaceholderBoard): SocketCriticalPoints3D {
  const { scan } = socketBandScanOf(s, board);
  if (Math.abs(scan.centreXMm) <= BAND_CENTRE_TOLERANCE_MM && Math.abs(scan.centreYMm) <= BAND_CENTRE_TOLERANCE_MM) return s;
  const worldMatrix = s.worldMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(scan.centreXMm, scan.centreYMm, 0));
  return { ...s, worldMatrix, worldPosition: new THREE.Vector3().setFromMatrixPosition(worldMatrix) };
}

/** Every socket in its band's own frame (`socketBandFrameOf`). */
export function bandFramedSockets(sockets: SocketCriticalPoints3D[], board: SocketPlaceholderBoard): SocketCriticalPoints3D[] {
  return sockets.map((s) => socketBandFrameOf(s, board));
}

/** Every socket with its own placeholder, and a log line per socket naming it. */
export function plateSockets(sockets: SocketCriticalPoints3D[], board: SocketPlaceholderBoard): { socks: PlateSocket[]; log: string[] } {
  const log: string[] = [];
  const socks = sockets.map((s): PlateSocket => {
    const tpl = socketPlaceholderOf(s, board);
    log.push(`socket ${s.keyId}: its own box, ${tpl.name}${s.ownBand ? `, its opening's corners r ${s.ownBand.cornerMm.toFixed(2)}` : ''}`);
    return { ...s, tpl };
  });
  return { socks, log };
}
