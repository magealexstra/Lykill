/**
 * plateCheck.keySockets -- the keys of a flat half that take their own socket in place of the board's (a rotary key, a
 * switch of another standard or variant, a PCB board's encoder record), for `plate:check --flat`.
 *
 * The app reads which key takes which socket in `useHalfKeySockets` (`useEnclosureGeometries.keySockets.ts`); this reads
 * it the same way off `resolveKeyPart`, then builds through the app's own steps: the asset bytes, the parsed bodies
 * (`parseKeySocketBodies`), each body's shape (`keySocketShapeOf`), the collar redrawn at that footprint
 * (`withKeySocketAsset`) and the keep-out box (`keyKeepOutBoxOf`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import type { LykillBoard } from '@/types/lykillBoard';
import type { KeyNode, SwitchType } from '@/types/keyboardTypes';
import { resolveSocketBandHeightMm } from '@/data/socketVariants';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import { encoderPosesOf } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { mountingOnBoard } from '@/data/peripheralCatalog.part';
import { KEY_ROTARY_PARTS } from '@/data/partCatalog';
import { encoderNodeOf, keyDatumZ } from '@/components/viewport/mountToWall/mountToWall.encoder';
import { resolveKeyPart } from '@/components/viewport/keyModels/keyModels.keyPart';
import { resolveEncoderModelPath } from '@/components/viewport/keyModels/keyModels.switchLoader';
import { resolveSocketModelPath } from '@/components/viewport/keyModels/keyModels.socketPaths';
import { readGlbBounds, withKeySocketAsset, type SocketCriticalPoints3D } from '@/components/viewport/shell/socketSolid';
import type { KeyKeepOutBox } from '@/components/viewport/shell/shellKeepOut';
import {
  keyKeepOutBoxOf, keySocketShapeOf, parseKeySocketBodies, type KeyModel, type KeySocketGlb,
} from '@/components/viewport/CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.keySockets';
import type { StoreState } from './plateCheck.flatBaseplate';
import type { LykillSide } from '@/types/lykillBoard.side';

/** The socket-only key nodes of a PCB board's encoder records on `body`'s half (`encoderPosesOf`, the project's pick), on
 * the datum of the half's keys `keys`, made at the switch's base `switchBaseZ` as every socket is. */
export function plateCheckEncoderNodes(
  s: StoreState, board: LykillBoard, side: 'left' | 'right', body: LykillSide, keys: readonly KeyNode[], switchBaseZ: number,
): KeyNode[] {
  return encoderPosesOf(board, body, s.encoderType, s.encoderPlacement, s.encoderSocket).map((pose) => encoderNodeOf(pose, side, keyDatumZ(keys), switchBaseZ));
}

/** Which key takes which socket, as `useHalfKeySockets` reads it off each key's part. */
function keyModelsOf(
  nodes: readonly KeyNode[], side: 'left' | 'right', pick: { switchType: SwitchType; socketVariant: string; keycapProfile: StoreState['defaultKeycapProfile'] },
  ledOrientation: 'auto_hand' | 'north' | 'south',
): Map<string, KeyModel> {
  const byKey = new Map<string, KeyModel>();
  for (const node of nodes) {
    const part = resolveKeyPart(node, pick);
    if (part.kind === 'rotary') {
      const band = part.socket.band.find((b) => b.path.replace(/^\//, '') === part.socket.path.replace(/^\//, ''));
      byKey.set(node.keyId, {
        socket: { path: part.socket.path, depthBelowPlateTopMm: part.socket.depthBelowPlateTopMm, bandDepthMm: band?.heightMm ?? null },
        mounting: mountingOnBoard(part.mounting),
        box: {
          kind: 'rotary', partPath: resolveEncoderModelPath(part.family), modelBoundsMm: KEY_ROTARY_PARTS[part.family].modelBoundsMm,
          seatAbovePlateTopMm: part.seatAbovePlateTopMm,
        },
      });
    } else if (part.ownSocket) {
      byKey.set(node.keyId, {
        socket: {
          path: resolveSocketModelPath(part.socketVariant, part.switchType, side, ledOrientation),
          depthBelowPlateTopMm: socketModelHeightMmOf(part.socketVariant, part.switchType),
          bandDepthMm: resolveSocketBandHeightMm(part.socketVariant, part.switchType) ?? null,
        },
        box: { kind: 'switch', switchType: part.switchType, socketVariant: part.socketVariant },
      });
    }
  }
  return byKey;
}

/**
 * The half's key sockets with every key that takes its own socket redrawn at its body (`raw`: the records of `nodes`, the
 * board's keys then the encoders), the asset bytes the plate builds those bodies from, and each such key's keep-out box
 * by key id. A half whose keys all take the board's socket answers `raw` unchanged, with no assets and no boxes.
 */
export function plateCheckKeySockets(
  mf: ManifoldToplevel, s: StoreState, side: 'left' | 'right', nodes: readonly KeyNode[], raw: readonly SocketCriticalPoints3D[],
  readAsset: (urlPath: string) => Uint8Array,
): { sockets: SocketCriticalPoints3D[]; glbs: Map<string, KeySocketGlb>; boxes: Map<string, KeyKeepOutBox> } {
  const pick = { switchType: s.switchType, socketVariant: s.socketVariant, keycapProfile: s.defaultKeycapProfile };
  const models = keyModelsOf(nodes, side, pick, s.ledOrientation || 'auto_hand');
  const glbs = new Map<string, KeySocketGlb>();
  const boxes = new Map<string, KeyKeepOutBox>();
  if (models.size === 0) return { sockets: [...raw], glbs, boxes };
  const bufferOf = (urlPath: string): ArrayBuffer => {
    const bytes = readAsset(urlPath);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  };
  const partBounds = new Map<string, ReturnType<typeof readGlbBounds>>();
  for (const { socket, box } of models.values()) {
    if (!glbs.has(socket.path)) glbs.set(socket.path, { ...socket, url: socket.path, buffer: bufferOf(socket.path) });
    if (box.kind !== 'switch' && box.partPath !== '' && !partBounds.has(box.partPath)) partBounds.set(box.partPath, readGlbBounds(bufferOf(box.partPath), box.partPath));
  }
  const bodies = parseKeySocketBodies(mf, glbs);
  try {
    const shapes = new Map([...bodies].map(([path, body]) => [path, keySocketShapeOf(path, body)]));
    for (const [keyId, model] of models) boxes.set(keyId, keyKeepOutBoxOf(mf, model, shapes.get(model.socket.path)!, partBounds));
    const sockets = raw.map((record) => {
      const model = models.get(record.keyId);
      if (!model) return record;
      const placed = withKeySocketAsset(record, model.socket.path, shapes.get(model.socket.path)!.footprint);
      return model.mounting ? { ...placed, mounting: model.mounting } : placed;
    });
    return { sockets, glbs, boxes };
  } finally {
    for (const body of bodies.values()) body.manifold.delete();
  }
}
