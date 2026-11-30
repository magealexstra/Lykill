/**
 * useEnclosureGeometries.keySockets.ts -- the keys on a flat half that take their own socket in place of
 * the board's switch socket: a key takes the
 * socket its own part names (`resolveKeyPart`, `keyModels.keyPart.ts`): a rotary key its rotary socket, a switch key
 * whose socket is not the board's (another standard or another variant) its standard's socket GLB at its variant
 * (`resolveSocketModelPath`, the asset `SocketModelLoader` draws), as deep as the registry says
 * (`socketModelHeightMmOf`). A key naming no part takes the board's socket.
 *
 * The socket GLB's bytes are fetched once per asset, as the board socket's are (`useEnclosureGeometries.hook.ts`):
 * bytes, not a parsed body, because a `Manifold` is a WASM handle that must not outlive the build that made
 * it. Each key's socket record gets its collar redrawn at its own body's plate footprint (`withKeySocketAsset`),
 * so the outline, the plate's hole, the wall and boss keep-out and the build all read it from there. While a
 * needed GLB is still loading the half has no socket list at all (the plate waits), never a switch socket
 * standing in for the key's own.
 *
 * A rotary part's own GLB (the model the key draws, `resolveEncoderModelPath`) is fetched with it; the lowest
 * point of the socket and of the part at its seat in that socket is the key's keep-out depth
 * (`encoderKeepOutBox`), which the half's floor and its bosses clear. Its plan is the union of
 * the same bodies' outlines (the socket's whole body and plate footprint, the part's with its board and header,
 * `encoderKeepOutPlan`), carried through the key's pose as the half's footprint at that key (`keepOutLoops`): the
 * bosses, their webs, the outline growth and the wall raise read it; the plate's hole stays the socket's outline.
 * A switch key's box is its own standard's and variant's switch box (`switchKeyKeepOutBox`), its plan its
 * socket body's.
 *
 * A part set in the faceplate (`mountToWall.faceplate.ts`) brings its socket the same way (`partSockets`): its mount's
 * GLB carried into its band frame, its band the plate's footprint and its depth, and its own model's box its keep-out.
 * Every key's socket carries its band's height, and a rotary key's record its fit's mounting rule
 * (`mountingOnBoard`), by which the plate meets it (`flatPlate.bandDepth.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ManifoldToplevel, Mat4 } from 'manifold-3d';
import type { KeyNode, SwitchType } from '@/types/keyboardTypes';
import { socketModelHeightMmOf } from '@/data/switchGeometry';
import { resolveSocketBandHeightMm } from '@/data/socketVariants';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { mountingOnBoard, type PartBoxMm, type PartMountingOnBoard } from '@/data/peripheralCatalog.part';
import { KEY_ROTARY_PARTS } from '@/data/partCatalog';
import {
  fetchSocketGlbBytes,
  keySocketPlateFootprint,
  parseSocketGlb,
  readGlbBounds,
  socketPlanLoopAt,
  withKeySocketAsset,
  type KeySocketFootprint,
  type SocketCriticalPoints3D,
  type SocketPlanRect,
  type SocketSolidBody,
} from '../../shell/socketSolid';
import { encoderKeepOutBox, switchKeyKeepOutBox, type KeyKeepOutBox } from '../../shell/shellKeepOut';
import { resolveEncoderModelPath } from '../../keyModels/keyModels.switchLoader';
import { resolveSocketModelPath } from '../../keyModels/keyModels.socketPaths';
import { resolveKeyPart } from '../../keyModels/keyModels.keyPart';
import { withheldStageLine, errorText, setBuildFailures } from '../../validation/caseFailures';

/** One fetched key-socket asset: its bytes, how deep its body reaches below the plate's top where it meets the plate,
 * its band's height (the depth the plate holds round it), and for a part's own socket (a part set in the faceplate) the
 * GLB's frame in the socket's and its declared band as the plate's footprint. */
export interface KeySocketGlb {
  url: string;
  buffer: ArrayBuffer;
  depthBelowPlateTopMm: number;
  /** `null` where its socket holds no scanned band: the body is refused, named, when it is parsed. */
  bandDepthMm: number | null;
  /** The GLB's own frame in the socket's, column-major; absent: the GLB is drawn in the socket's frame. */
  fileMatrix?: number[];
  /** The plate's footprint for the socket, its band in the socket's frame; absent: read off the GLB's band. */
  plateFootprint?: SocketPlanRect;
}

export interface HalfKeySockets {
  /** The half's socket records with every key-socket key redrawn at its own body; `null` while a needed
   * asset is still loading or failed to load. */
  sockets: SocketCriticalPoints3D[] | null;
  /** The fetched assets, by path, for the plate build to parse its own bodies from. */
  glbs: ReadonlyMap<string, KeySocketGlb>;
  /** Each key-socket key's keep-out box, by key id. */
  keepOutBoxes: ReadonlyMap<string, KeyKeepOutBox>;
  /** Each key-socket key's keep-out plan at its pose in the half's frame, CCW, by key id: the footprint
   * the half's bosses, webs, outline growth and wall raise read in place of the board's socket body's. */
  keepOutLoops: ReadonlyMap<string, Array<{ x: number; y: number }>>;
}

const EMPTY_GLBS: ReadonlyMap<string, KeySocketGlb> = new Map();
const EMPTY_BOXES: ReadonlyMap<string, KeyKeepOutBox> = new Map();
const EMPTY_LOOPS: ReadonlyMap<string, Array<{ x: number; y: number }>> = new Map();

/** A box's plan rectangle in its own frame, off a GLB's bounds. */
function planRectOf(bounds: { min: readonly number[]; max: readonly number[] }): SocketPlanRect {
  return { minXMm: bounds.min[0], maxXMm: bounds.max[0], minYMm: bounds.min[1], maxYMm: bounds.max[1] };
}

/** A GLB's bounds carried by `m`: the box round its eight corners moved. */
function boundsMoved(bounds: { min: readonly number[]; max: readonly number[] }, m: THREE.Matrix4): { min: number[]; max: number[] } {
  const box = new THREE.Box3();
  for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
    box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(m));
  }
  return { min: box.min.toArray(), max: box.max.toArray() };
}

/** A key's own socket asset: its GLB, how deep its body reaches below the plate's top where it meets the plate, its
 * band's height, and a part's own socket's frame and band (`KeySocketGlb`). */
interface KeySocketModel {
  path: string;
  depthBelowPlateTopMm: number;
  bandDepthMm: number | null;
  fileMatrix?: number[];
  plateFootprint?: SocketPlanRect;
}

/** A key's own socket and what its keep-out box is read from: a rotary part's GLB at its seat (its folder's declared
 * bounds, `modelBoundsMm`, where it names no model: `partPath` is then ''), a switch's standard and variant, or a part set in the faceplate, its model in the socket's frame (`partMatrix`, column-major). */
export interface KeyModel {
  socket: KeySocketModel;
  /** A rotary key's fit's mounting rule as the board takes it (the socket record carries it to the plate); a part set in
   * the faceplate brings its own on its record (`faceplateSocketOf`). */
  mounting?: PartMountingOnBoard;
  box:
    | { kind: 'rotary'; partPath: string; modelBoundsMm: PartBoxMm; seatAbovePlateTopMm: number }
    | { kind: 'switch'; switchType: SwitchType; socketVariant: string }
    | { kind: 'part'; partPath: string; partMatrix: number[] };
}

/** `body` carried into its socket's frame by `fileMatrix` (a placement, the GLB as it is): its solid and its plan
 * extents read again there. The caller owns the result; `body`'s handle is freed. */
function bodyInSocketFrame(body: SocketSolidBody, fileMatrix: number[]): SocketSolidBody {
  const manifold = body.manifold.transform(fileMatrix as unknown as Mat4);
  body.manifold.delete();
  const box = manifold.boundingBox();
  return {
    ...body, manifold,
    halfExtentXMm: Math.max(Math.abs(box.min[0]), Math.abs(box.max[0])),
    halfExtentYMm: Math.max(Math.abs(box.min[1]), Math.abs(box.max[1])),
  };
}

/** What a key's keep-out box is read off its socket's body: its plate footprint, its whole plan and its lowest point,
 * in its socket's frame. */
export interface KeySocketShape {
  footprint: KeySocketFootprint;
  plan: SocketPlanRect;
  lowestZ: number;
}

/** A parsed key-socket body's shape (`KeySocketShape`). */
export function keySocketShapeOf(path: string, body: SocketSolidBody): KeySocketShape {
  if (!body.plateFootprint) throw new Error(`${path}: no plate footprint`);
  const box = body.manifold.boundingBox();
  return { footprint: { plateFootprint: body.plateFootprint, depthBelowPlateTopMm: body.depth.registryDepthMm }, plan: planRectOf(box), lowestZ: box.min[2] };
}

/**
 * A key's keep-out box on its own socket (`model`): a switch's, its own standard's and variant's switch box with its
 * socket body's plan; a rotary part's or a part's set in the faceplate, from the lowest point of its socket and of the
 * part in the socket's frame (a rotary part raised to its seat, a faceplate part by its matrix), its plan the union of
 * the socket's whole outline and plate footprint and the part's (`encoderKeepOutBox`). `partBounds`: the parts' model
 * bounds by path.
 */
export function keyKeepOutBoxOf(
  mf: ManifoldToplevel, model: KeyModel, shape: KeySocketShape, partBounds: ReadonlyMap<string, { min: readonly number[]; max: readonly number[] }>,
): KeyKeepOutBox {
  if (model.box.kind === 'switch') return switchKeyKeepOutBox(model.box.switchType, model.box.socketVariant, shape.plan);
  const bounds = model.box.kind === 'rotary' && model.box.partPath === '' ? model.box.modelBoundsMm : partBounds.get(model.box.partPath);
  if (!bounds) throw new Error(`${model.box.partPath}: no part model bounds`);
  const part = boundsMoved(bounds, model.box.kind === 'rotary'
    ? new THREE.Matrix4().makeTranslation(0, 0, model.box.seatAbovePlateTopMm)
    : new THREE.Matrix4().fromArray(model.box.partMatrix));
  return encoderKeepOutBox(mf, {
    socketLowestPointBelowPlateTopMm: -shape.lowestZ,
    partLowestPointBelowPlateTopMm: -part.min[2],
    planRects: [shape.footprint.plateFootprint, shape.plan, planRectOf(part)],
  });
}

/** Parses every fetched key-socket asset into a body, by path, in its socket's frame, its plate footprint its declared
 * band or read off its GLB's (`keySocketPlateFootprint`) and its band's height carried. The caller deletes every body's
 * `manifold`; on a parse failure the bodies already built are freed here and the error rethrown. */
export function parseKeySocketBodies(
  mf: ManifoldToplevel,
  glbs: ReadonlyMap<string, KeySocketGlb>,
): Map<string, SocketSolidBody> {
  const bodies = new Map<string, SocketSolidBody>();
  try {
    for (const [path, glb] of glbs) {
      if (glb.bandDepthMm === null) throw new Error(`${glb.url}: its socket holds no scanned band (npm run sockets:measure -- --bands)`);
      const parsed = parseSocketGlb(glb.buffer, mf, glb.depthBelowPlateTopMm, glb.url);
      const body = glb.fileMatrix ? bodyInSocketFrame(parsed, glb.fileMatrix) : parsed;
      bodies.set(path, {
        ...body, bandDepthMm: glb.bandDepthMm, plateFootprint: glb.plateFootprint ?? keySocketPlateFootprint(body, glb.depthBelowPlateTopMm),
      });
    }
  } catch (err) {
    for (const body of bodies.values()) body.manifold.delete();
    throw err;
  }
  return bodies;
}

export function useHalfKeySockets(input: {
  rawSockets: SocketCriticalPoints3D[] | null;
  nodes: readonly KeyNode[];
  side: 'left' | 'right';
  mf: ManifoldToplevel | null;
  /** The board-wide switch, socket variant and LED side a key naming no part takes. */
  switchType: SwitchType;
  socketVariant: string;
  ledOrientation: 'auto_hand' | 'north' | 'south';
  /** The sockets the half's parts set in the faceplate bring (`mountToWall.faceplate.ts`), by their socket's key id;
   * their records are in `rawSockets` already. */
  partSockets?: ReadonlyMap<string, KeyModel>;
}): HalfKeySockets {
  const { rawSockets, nodes, side, mf, switchType, socketVariant, ledOrientation, partSockets } = input;
  const keycapProfile = useKeyboardStore((st) => st.defaultKeycapProfile);

  // Which key takes which socket and holds which part, and each part's socket in the faceplate; an empty map on a half
  // with none.
  const keyModels = useMemo(() => {
    const byKey = new Map<string, KeyModel>(partSockets ?? []);
    for (const node of nodes) {
      const part = resolveKeyPart(node, { switchType, socketVariant, keycapProfile });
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
  }, [nodes, switchType, socketVariant, keycapProfile, side, ledOrientation, partSockets]);
  const models = useMemo(() => {
    const sockets = new Map<string, KeySocketModel>();
    const parts = new Set<string>();
    for (const m of keyModels.values()) {
      sockets.set(m.socket.path, m.socket);
      if (m.box.kind !== 'switch' && m.box.partPath !== '') parts.add(m.box.partPath);
    }
    return { sockets: [...sockets.values()], parts: [...parts] };
  }, [keyModels]);
  const modelsKey = [...models.sockets.map((m) => m.path), ...models.parts].join('|');

  const [glbState, setGlbState] = useState<{
    key: string;
    glbs: ReadonlyMap<string, KeySocketGlb>;
    parts: ReadonlyMap<string, ArrayBuffer>;
  } | null>(null);
  const [loadFailure, setLoadFailure] = useState<string | null>(null);
  useEffect(() => {
    if (models.sockets.length === 0) {
      setGlbState(null);
      setLoadFailure(null);
      return;
    }
    let isMounted = true;
    Promise.all([
      Promise.all(models.sockets.map(async (m): Promise<KeySocketGlb> => ({ ...m, url: m.path, buffer: await fetchSocketGlbBytes(m.path) }))),
      Promise.all(models.parts.map(async (p) => [p, await fetchSocketGlbBytes(p)] as const)),
    ])
      .then(([socketList, partList]) => {
        if (!isMounted) return;
        setGlbState({ key: modelsKey, glbs: new Map(socketList.map((g) => [g.url, g])), parts: new Map(partList) });
        setLoadFailure(null);
      })
      .catch((err) => {
        // Reported, never swallowed: without the key's own socket the half builds no plate, and no
        // switch socket stands in for it; the collisions bar names it (below).
        console.debug(`key socket GLB load (${side}, ${modelsKey}) failed:`, err);
        if (isMounted) { setGlbState(null); setLoadFailure(errorText(err)); }
      });
    return () => { isMounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `modelsKey` is `models`' value identity.
  }, [modelsKey, side]);
  const loaded = glbState && glbState.key === modelsKey ? glbState : null;
  const glbs = loaded?.glbs ?? null;

  // Each asset's plate footprint, whole plan outline and lowest point off its own GLB; the WASM handle is freed here.
  const socketShapesBuilt = useMemo((): { shapes: Map<string, KeySocketShape> | null; failure: string | null } => {
    if (!mf || !glbs) return { shapes: null, failure: null };
    try {
      const bodies = parseKeySocketBodies(mf, glbs);
      const byPath = new Map<string, KeySocketShape>();
      try {
        for (const [path, body] of bodies) byPath.set(path, keySocketShapeOf(path, body));
      } finally {
        for (const body of bodies.values()) body.manifold.delete();
      }
      return { shapes: byPath, failure: null };
    } catch (err) {
      console.debug(`key socket GLB parse (${side}) failed:`, err);
      return { shapes: null, failure: errorText(err) };
    }
  }, [mf, glbs, side]);
  const socketShapes = socketShapesBuilt.shapes;

  // Each rotary key's keep-out box, from the lowest point of its socket and of the part at its seat there; its plan,
  // the union of the socket's whole outline and plate footprint and the part's (a KY-040's board and header
  // included), all in the key's frame (the seat moves the part in z only). A switch key's, its own switch box with
  // its socket body's plan.
  const keepOutBuilt = useMemo((): { boxes: Map<string, KeyKeepOutBox> | null; failure: string | null } => {
    if (!mf || !loaded || !socketShapes) return { boxes: null, failure: null };
    try {
      const partBounds = new Map<string, ReturnType<typeof readGlbBounds>>();
      for (const [path, buffer] of loaded.parts) partBounds.set(path, readGlbBounds(buffer, path));
      const byKey = new Map<string, KeyKeepOutBox>();
      for (const [keyId, m] of keyModels) {
        const shape = socketShapes.get(m.socket.path);
        if (!shape) throw new Error(`${m.socket.path}: no parsed socket body`);
        byKey.set(keyId, keyKeepOutBoxOf(mf, m, shape, partBounds));
      }
      return { boxes: byKey, failure: null };
    } catch (err) {
      console.debug(`key part GLB read (${side}) failed:`, err);
      return { boxes: null, failure: errorText(err) };
    }
  }, [mf, loaded, socketShapes, keyModels, side]);
  const keepOutBoxes = keepOutBuilt.boxes;

  // What failed to load, parse or read, in the collisions bar (slot `keySockets`); cleared with the half.
  const parseFailure = socketShapesBuilt.failure;
  const readFailure = keepOutBuilt.failure;
  useEffect(() => {
    setBuildFailures(side, 'keySockets', [
      ...(loadFailure === null ? [] : [withheldStageLine(side, 'the key sockets', `their models did not load:${loadFailure}`)]),
      ...(parseFailure === null ? [] : [withheldStageLine(side, 'the key sockets', `their models could not be read:${parseFailure}`)]),
      ...(readFailure === null ? [] : [withheldStageLine(side, 'the key parts',`their models could not be read: ${readFailure}`)]),
    ]);
  }, [side, loadFailure, parseFailure, readFailure]);
  useEffect(() => () => setBuildFailures(side, 'keySockets', []), [side]);

  const sockets = useMemo(() => {
    if (!rawSockets) return null;
    if (keyModels.size === 0) return rawSockets;
    if (!socketShapes || !keepOutBoxes) return null;
    return rawSockets.map((s) => {
      const model = keyModels.get(s.keyId);
      const shape = model ? socketShapes.get(model.socket.path) : undefined;
      if (!model || !shape) return s;
      const placed = withKeySocketAsset(s, model.socket.path, shape.footprint);
      return model.mounting ? { ...placed, mounting: model.mounting } : placed;
    });
  }, [rawSockets, keyModels, socketShapes, keepOutBoxes]);

  const keepOutLoops = useMemo(() => {
    if (!sockets || !keepOutBoxes) return EMPTY_LOOPS;
    const byKey = new Map<string, Array<{ x: number; y: number }>>();
    for (const s of sockets) {
      const box = s.socketAssetPath ? keepOutBoxes.get(s.keyId) : undefined;
      if (box) byKey.set(s.keyId, socketPlanLoopAt(box.planLoop, s));
    }
    return byKey;
  }, [sockets, keepOutBoxes]);

  return {
    sockets,
    glbs: keyModels.size > 0 && glbs ? glbs : EMPTY_GLBS,
    keepOutBoxes: keyModels.size > 0 && keepOutBoxes ? keepOutBoxes : EMPTY_BOXES,
    keepOutLoops: keyModels.size > 0 ? keepOutLoops : EMPTY_LOOPS,
  };
}
