/**
 * mountToWall.faceplateSocket -- THE SOCKETS THE PLATE TAKES for a half's parts set in the faceplate
 * (`mountToWall.faceplate.ts`): each SET-IN part's socket record at its band frame's pose (`faceplateSocketOf`) and the
 * asset the flat engine builds it from (`faceplateSocketModelOf`), and each engine's resolve of its half's parts with
 * their sockets (`welledFaceplateOf`, `flatFaceplateOf`). A part the plate leaves out and a BORED part (a heat insert,
 * a hole cut through its surface, never a socket) have none.
 *
 * Pure: no store, no React.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { withKeySocketAsset, type SocketCriticalPoints3D, type SocketPlanRect } from '../shell/socketSolid';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import type { KeyNode, SwitchType } from '@/types/keyboardTypes';
import * as THREE from 'three';
import { mountingOnBoard } from '@/data/peripheralCatalog.part';
import { type SocketPlaceholderBoard } from '../sculpted/sculptedPlate/sculptedPlate.band';
import { handTentOf } from '../sculpted/sculptedPlate/sculptedPlate.tent';
import { faceplateKeysOf, faceplatePartsOf, fileToBandOf, modelToBandOf, type FaceplateHalf, type FaceplateHole, type FaceplateKeys, type FaceplateOption, type FaceplatePart } from './mountToWall.faceplate';
import { standingPartsOf } from './mountToWall.faceplateBase';
import { HALF_ORIGIN, type AnchorMatrix } from './mountToWall.anchor';

/** The plain fields a socket record of a part in the faceplate takes from its half (a welled half's tent). */
type KeyFields = Pick<SocketCriticalPoints3D, 'handTent'>;

/**
 * THE PART'S SOCKET in the plate: a socket record at the band frame's pose (its collar top at the record's local z
 * `datumZ`, the plate's top: the flat engine's collar datum, a welled half's 0), its collar its band's footprint and its
 * depth its band's (`withKeySocketAsset`, the part's mount GLB its asset), with its own band for the sculpted plate
 * (`SocketCriticalPoints3D.ownBand`). A welled half's record takes the half's tent (`key`, every key's on the half); its switch standard
 * is the board's (`switchType`), as every socket record of the half carries.
 */
export function faceplateSocketOf(
  fp: Pick<FaceplatePart, 'option' | 'pose' | 'hole'> & { part: Pick<PartInstance, 'id'> }, datumZ: number, key: KeyFields | null, switchType: SwitchType,
): SocketCriticalPoints3D {
  const spec = fp.option.mount;
  const { cornerMm, ...rect } = fp.hole;
  const depth = spec.band.depthMm;
  const worldMatrix = fp.pose.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -datumZ));
  const at = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(worldMatrix);
  const corners = (z: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] =>
    [at(rect.minXMm, rect.minYMm, z), at(rect.maxXMm, rect.minYMm, z), at(rect.maxXMm, rect.maxYMm, z), at(rect.minXMm, rect.maxYMm, z)];
  const base: SocketCriticalPoints3D = {
    keyId: fp.part.id,
    isThumb: false,
    switchType,
    worldPosition: new THREE.Vector3().setFromMatrixPosition(worldMatrix),
    worldRotation: new THREE.Euler().setFromRotationMatrix(worldMatrix, 'XYZ'),
    worldMatrix,
    topCollar: corners(datumZ),
    botCollar: corners(datumZ - depth),
    ...(key?.handTent ? { handTent: key.handTent as KeyNode['handTent'] } : {}),
    mounting: mountingOnBoard(fp.option.mounting),
  };
  return {
    ...withKeySocketAsset(base, spec.glbPath, { plateFootprint: rect, depthBelowPlateTopMm: depth }),
    ownBand: {
      socket: fp.option.value, path: spec.glbPath, widthXMm: rect.maxXMm - rect.minXMm, lengthYMm: rect.maxYMm - rect.minYMm, heightMm: depth,
      fileMatrix: fileToBandOf(spec).elements.slice(), cornerMm,
    },
  };
}

/** What a half's engine resolves its parts in the faceplate on, the frames left to the engine (`welledFaceplateOf`,
 * `flatFaceplateOf`), each with the half's anchor beside it (`mountToWall.anchor.ts`: a welled half's thumb anchor as
 * drawn; the flat engine reads the half's own frame and takes none). */
export type FaceplateHalfInput = Omit<FaceplateHalf, 'frames' | 'engine'>;

/** A half's parts in the faceplate (its standing parts after the rest, `mountToWall.faceplateBase.ts`) and the sockets the
 * plate takes: each set-in part's the plate does not leave out (`FaceplatePart.leftOut`), taking the half's tent (a
 * welled half's, `withTent`); a bored or standing part has none (see the header). */
function faceplateBuilt(
  h: FaceplateHalf, datumZ: number, switchType: SwitchType, withTent: boolean,
): { parts: FaceplatePart[]; sockets: SocketCriticalPoints3D[]; frames: FaceplateKeys } {
  const parts = [...faceplatePartsOf(h), ...standingPartsOf(h)];
  const tent: KeyFields | null = withTent && h.frames.handTent ? { handTent: h.frames.handTent } : null;
  return {
    parts, frames: h.frames,
    sockets: parts.filter((fp) => !fp.bored && !fp.leftOut).map((fp) => faceplateSocketOf(fp, datumZ, tent, switchType)),
  };
}

/**
 * A WELLED HALF'S PARTS IN THE FACEPLATE (see the header, THE SEAT): each on the half's `anchor` (the records' tops at
 * their local z 0), its socket taking the half's tent; the landing read on the top face of the key nearest the place.
 * The keys' plate boxes are read for `board`, whose switch every socket record carries.
 */
export function welledFaceplateOf(
  h: FaceplateHalfInput, board: SocketPlaceholderBoard, anchor: AnchorMatrix,
): { parts: FaceplatePart[]; sockets: SocketCriticalPoints3D[]; frames: FaceplateKeys } {
  return faceplateBuilt({ ...h, engine: 'welled', frames: faceplateKeysOf(h.keys, 0, 'nearest', board, handTentOf(h.keys), anchor) }, 0, board.switchType, true);
}

/**
 * THE FLAT ENGINE'S PARTS IN THE FACEPLATE: each in the half's own frame at the collar datum `plateTopZ` (a flat half's
 * anchor, `HALF_ORIGIN`); the landing read on the one plane at that datum, the parts kept clear of the keys' socket
 * outlines (see the header, KEPT CLEAR ON A FLAT HALF). The keys' plate boxes (`FaceplateKeys.plans`) are read for
 * `board`, as the welled.
 */
export function flatFaceplateOf(
  h: FaceplateHalfInput, plateTopZ: number, board: SocketPlaceholderBoard,
): { parts: FaceplatePart[]; sockets: SocketCriticalPoints3D[]; frames: FaceplateKeys } {
  return faceplateBuilt({ ...h, engine: 'flat', frames: faceplateKeysOf(h.keys, plateTopZ, 'level', board, null, HALF_ORIGIN) }, plateTopZ, board.switchType, false);
}

/** The asset a part's socket in the faceplate is built from (the flat engine's key-socket model, as
 * `useEnclosureGeometries.keySockets.ts` reads it): the mount's GLB in the band frame with the band as its footprint
 * and its depth, and the part's own model (else the mount) in the band frame for its keep-out. */
export function faceplateSocketModelOf(option: FaceplateOption, hole: FaceplateHole): {
  socket: { path: string; depthBelowPlateTopMm: number; bandDepthMm: number; fileMatrix: number[]; plateFootprint: SocketPlanRect };
  box: { kind: 'part'; partPath: string; partMatrix: number[] };
} {
  const spec = option.mount;
  const fileToBand = fileToBandOf(spec);
  return {
    socket: { path: spec.glbPath, depthBelowPlateTopMm: spec.band.depthMm, bandDepthMm: spec.band.depthMm, fileMatrix: fileToBand.elements.slice(), plateFootprint: hole },
    box: option.glbPath
      ? { kind: 'part', partPath: option.glbPath, partMatrix: modelToBandOf(option).elements.slice() }
      : { kind: 'part', partPath: spec.glbPath, partMatrix: fileToBand.elements.slice() },
  };
}
