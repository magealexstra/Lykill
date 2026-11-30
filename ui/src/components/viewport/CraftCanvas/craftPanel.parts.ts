/**
 * craftPanel.parts.ts -- a panel's parts as the plate builder takes them: each part of the file resolved to its catalog
 * option, and a part whose option declares a band (`takesFaceplate`) made a socket of the plate, as a part set in a
 * keyboard's faceplate is (`mountToWall.faceplate.ts`): a socket record on the panel's plane at the part's place and
 * yaw, with the socket model the plate builder fetches and parses (`faceplateSocketModelOf`).
 *
 * A part is placed on the panel's plane where it stands (`craftPartPlaceOf`, the one place every reader takes: a corner
 * part's x and yaw its corner's): its band frame stands on the plane with the part's yaw about the normal, square to it.
 * A part whose option declares no band is no socket: it has no opening in the plate, it is still placed and drawn, and
 * the failure lines name it.
 *
 * A SWITCH (`SmidSwitchPart`) is a key of a flat board on the panel (`CraftKeySeat`): its socket a key's own socket record
 * (`keySocketOf`), its top face flush with the panel's top, the plate's hole its band's rectangle through the panel, the
 * socket's GLB joined as it is; a socket deeper than the panel hangs below it, and under a shallower one the hole runs
 * straight on through the panel, no pocket (`SWITCH_SOCKET_MOUNTING`). Its pose is the switch's own frame, which the scene draws the keyboard's
 * switch and cap models in.
 *
 * A part's socket is its mount with its primary face flush in the panel: its end face, or its second face where the part
 * names it (`SmidPart.primaryFace`), the mount then read turned (`mountToWall.corner.ts`) and its model built under a
 * key of its own. A part seated in a corner is placed and named by the corner's rule (`craftPanel.corner.ts`).
 *
 * A part whose socket reaches into a corner block of a box's front or back panel has that socket filled by the block
 * (`craftBlockStripLines`): the panel builds with the block unioned on, so the line names the part. A part whose socket
 * reaches into one of the panel's screw holes, or into the recess of the screw's head, swallows or breaks into it
 * (`craftScrewHoleLines`). Whether a part meets another, on its panel or on another, is the keyboard's pair solver's to
 * say (`craftBox.clearance.ts`).
 *
 * THE LANDING (`craftLandingOf`): a part added to a panel lands at the place nearest the panel's centre, on a whole-mm
 * grid, where its plan (a switch's, its socket's band and its cap's skirt: `landingPlansOf`) stands inside the panel's
 * rectangle and `LANDING_GAP_MM` clear of every other part's, so a new
 * part never lands on another; where no such place is, it lands at the centre and its overlap is named.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { WALL_PART_KINDS, partOptionOf } from '@/data/wallPartKinds';
import type { WallPartOption } from '@/data/wallParts';
import {
  SMID_SWITCH_KIND, isSmidSwitch,
  type LykillSmid, type SmidBoxFace, type SmidPanelPart, type SmidPart, type SmidPartPlace, type SmidSwitchCap, type SmidSwitchPart,
} from '@/types/lykillSmid';
import type { KeycapProfile, KeyNode, SocketVariant, SwitchType } from '@/types/keyboardTypes';
import type { LykillKeySocket } from '@/types/lykillBoard.keyPart';
import type { PartMountingOnBoard } from '@/data/peripheralCatalog.part';
import type { CraftFailure } from '@/stores/craftStore';
import { DEFAULT_SCREW_HEAD_STYLE, resolveScrewHardware, type InsertBoreTolerances, type ScrewHeadStyle } from '@/data/hardwareCatalog';
import { smidFaceExtentOf } from '@/data/smidLoader.extent';
import {
  smidBlockEndsMm, smidBlockFootMm, smidFaceCarriesBlocks, smidJoineryOf,
} from '@/data/smidLoader.blocks';
import { resolveEffectiveLedOrientation, socketModelHeightMmOf } from '@/data/switchGeometry';
import { resolveSocketBandHeightMm } from '@/data/socketVariants';
import { KEYCAP_FOOTPRINT_MM } from '@/data/keyPitch.footprints';
import { capSpanMm, switchPitchMm } from '@/data/keyPitch';
import {
  computeSocketCriticalPoints, socketBandRectOf, withKeySocketAsset, type SocketCriticalPoints3D, type SocketPlanRect,
} from '../shell/socketSolid';
import {
  isSwitchFamily, keyPartFieldsOf, keySwitchSeatMm, resolveKeyPart, type BoardPartSelection,
} from '../keyModels/keyModels.keyPart';
import { resolveSocketModelPath } from '../keyModels/keyModels.socketPaths';
import { headRecessProfile } from '../shell/shellHeadRecess';
import {
  faceplateBandPoseOf, faceplateSeatedPoseOf, levelFaceplateFrame, takesFaceplate,
  faceplateHoleOf, type FaceplateHole, type FaceplateOption,
} from '../mountToWall/mountToWall.faceplate';
import { convexHull2D, convexOverlap } from '../mountToWall/mountToWall.box';
import { mountFileInSeated } from '../mountToWall/mountToWall.seat';
import {
  bodyCornersInBand, facedFileToBandOf, facedOptionOf, mountFaceNameOf, type FacedOption,
} from '../mountToWall/mountToWall.corner';
import { craftPartPlaceOf, craftScrewHolesOf } from './craftPanel.corner';
import type { KeySocketGlb } from '../CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.keySockets';
import { faceplateSocketModelOf, faceplateSocketOf } from '../mountToWall/mountToWall.faceplateSocket';
import type { LykillBoxClearance } from '@/types/lykillBoard.partSeat';

/**
 * A switch as its panel holds it (`SmidSwitchPart`), resolved as a key on a flat board is: its part fields laid as a
 * key's (`keyPartFieldsOf`) and read by the key's rule (`resolveKeyPart`) against the switch itself, so its own socket
 * and its own cap are what it holds. Its socket is the key's own socket asset (`resolveSocketModelPath`, as deep as
 * its model, its band's height the plate holds round it) with the plate's hole at its scanned band
 * (`socketBandRectOf`); `seatMm` is how far the switch's base stands over the socket's top face (`keySwitchSeatMm`:
 * -1 on an MX inset socket, the switch's shoulder in its 1 mm recess).
 */
export interface CraftKeySeat {
  switchType: SwitchType;
  socketVariant: SocketVariant;
  keycapProfile: KeycapProfile;
  /** Why the switch wears no cap (`resolveKeyPart`); null when it wears one. */
  capRefusal: string | null;
  unitWidth: number;
  unitHeight: number;
  socket: { path: string; depthBelowPlateTopMm: number; bandDepthMm: number | null; plateFootprint: SocketPlanRect };
  seatMm: number;
  /** The LED side its socket is drawn for, which the switch model turns to meet (`resolveEffectiveLedOrientation`). */
  socketLed: 'north' | 'south';
}

/** One part of a panel as resolved. */
export interface CraftPartPlacement {
  part: SmidPart;
  /** Where it stands on the panel's plane (`craftPartPlaceOf`). */
  place: SmidPartPlace;
  /** Its catalog option; null for a switch, which is no part of the catalog's kinds (`key`). */
  option: WallPartOption | null;
  /** A switch's seat (`CraftKeySeat`); null for every other part. */
  key: CraftKeySeat | null;
  /** The option as a faceplate socket; null where its catalog entry declares no band. */
  socketOption: FaceplateOption | null;
  /** The socket with the part's primary face flush in the panel (`mountToWall.corner.ts`); null where it is no socket. */
  faced: FacedOption | null;
  /** The plate's hole for the socket (`faceplateHoleOf`, a heat insert's with the Export tab's bore tolerance); null where it is no socket. */
  hole: FaceplateHole | null;
  /** The part's seated frame on the panel's plane (`faceplateSeatedPoseOf`), for a part with a band; a switch's own
   * frame, its base `seatMm` over the panel's top at its place and yaw; else its place. */
  pose: THREE.Matrix4;
}

/** The panel's plane: the plate's top is z 0. */
const PANEL_PLANE = levelFaceplateFrame(0);

/** The switch standard a part's socket record carries; no stage of a craft reads it. */
const SOCKET_SWITCH_TYPE = 'MX';

/** The half a switch's socket and model are drawn for: a craft has no hands, so every switch is drawn as a left half's
 * key is, its socket's LED side the LED rule's for it. */
const CRAFT_KEY_SIDE = 'left';

/** A place's frame on the panel's plane, `zMm` over its top, turned by its yaw about the normal. */
const placeFrameOf = (place: SmidPartPlace, zMm: number): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(place.yawDeg)).setPosition(place.x, place.y, zMm);

/** Switch `part` as a key node standing at `place` on the panel's plane: the fields the key's readers take. */
export function craftKeyNodeOf(part: SmidSwitchPart, place: SmidPartPlace): KeyNode {
  const fields = keyPartFieldsOf({ part: part.type, socket: part.socket as LykillKeySocket, keycapProfile: part.keycapProfile }, undefined);
  return {
    keyId: part.id, label: '', isThumb: false, side: CRAFT_KEY_SIDE, position: [place.x, place.y, 0],
    rotation: [0, 0, THREE.MathUtils.degToRad(place.yawDeg)], unitWidth: part.unitWidth, unitHeight: part.unitHeight, ...fields,
  };
}

/** The switch the key node of `part` holds, its own fields its own selection (`BoardPartSelection`). */
const selectionOf = (part: SmidSwitchPart): BoardPartSelection => ({ switchType: part.type, socketVariant: part.socket, keycapProfile: part.keycapProfile });

/** Switch `part` resolved (`CraftKeySeat`); throws, naming what is missing, for a socket the catalog has no model or no
 * scanned band for. */
function craftKeySeatOf(part: SmidSwitchPart): CraftKeySeat {
  const held = resolveKeyPart(craftKeyNodeOf(part, { x: 0, y: 0, yawDeg: 0 }), selectionOf(part));
  if (held.kind !== 'switch') throw new Error(`${part.type} is no switch standard`);
  const socketLed = resolveEffectiveLedOrientation(CRAFT_KEY_SIDE, 'auto_hand');
  const path = resolveSocketModelPath(held.socketVariant, held.switchType, CRAFT_KEY_SIDE, socketLed);
  if (path === '') throw new Error(`the catalog has no model of socket ${held.socketVariant} for ${held.switchType}`);
  return {
    switchType: held.switchType, socketVariant: held.socketVariant, keycapProfile: held.keycapProfile, capRefusal: held.capRefusal,
    unitWidth: part.unitWidth, unitHeight: part.unitHeight,
    socket: {
      path, depthBelowPlateTopMm: socketModelHeightMmOf(held.socketVariant, held.switchType),
      bandDepthMm: resolveSocketBandHeightMm(held.socketVariant, held.switchType) ?? null,
      plateFootprint: socketBandRectOf(held.socketVariant, path),
    },
    seatMm: keySwitchSeatMm(held),
    socketLed,
  };
}

/** The switch part a choice `choice` writes at `place` with id `id`, or null for a choice that is no switch: its standard,
 * its socket and its own cap. Throws for a switch choice that names no standard or carries no cap. */
export function craftSwitchPartOf(
  id: string, choice: Pick<SmidPart, 'kind' | 'type' | 'socket'> & Partial<SmidSwitchCap>, place: SmidPartPlace,
): SmidSwitchPart | null {
  if (choice.kind !== SMID_SWITCH_KIND) return null;
  const { keycapProfile, unitWidth, unitHeight, socket } = choice;
  if (!isSwitchFamily(choice.type) || socket === undefined || keycapProfile === undefined || unitWidth === undefined || unitHeight === undefined) {
    throw new Error(`switch ${id}: a switch is written with its standard, its socket and its own cap; got ${JSON.stringify(choice)}`);
  }
  return {
    id, kind: SMID_SWITCH_KIND, type: choice.type, socket, keycapProfile, unitWidth, unitHeight, x: place.x, y: place.y, yawDeg: place.yawDeg,
  };
}

/** `parts` of panel `face` of `craft` resolved against the catalog, each where it stands, and a line, naming the part,
 * for each part that cannot be placed or is no socket. */
export function resolveCraftParts(
  craft: LykillSmid, face: SmidBoxFace, parts: readonly SmidPart[], insertBoreToleranceMm: InsertBoreTolerances | undefined,
): { placed: CraftPartPlacement[]; failures: CraftFailure[] } {
  const placed: CraftPartPlacement[] = [];
  const failures: CraftFailure[] = [];
  for (const part of parts) {
    const name = `${part.kind}:${part.type}`;
    if (isSmidSwitch(part)) {
      const place = craftPartPlaceOf(craft, face, part);
      try {
        const key = craftKeySeatOf(part);
        placed.push({ part, place, option: null, key, socketOption: null, faced: null, hole: null, pose: placeFrameOf(place, key.seatMm) });
      } catch (err) {
        failures.push({ partId: part.id, message: `Part ${part.id} (${name}) is refused: ${err instanceof Error ? err.message : String(err)}.` });
      }
      continue;
    }
    const kind = WALL_PART_KINDS.find((k) => k === part.kind);
    let option: WallPartOption | null;
    try {
      option = kind === undefined ? null : partOptionOf({ kind, type: part.type, socket: part.socket });
    } catch (err) {
      failures.push({ partId: part.id, message: `Part ${part.id} (${name}) is refused: ${err instanceof Error ? err.message : String(err)}.` });
      continue;
    }
    if (option === null) {
      failures.push({ partId: part.id, message: `Part ${part.id} is refused: the catalog has no part ${name}.` });
      continue;
    }
    const place = craftPartPlaceOf(craft, face, part);
    const seat = { ...place, z: 0 };
    if (!takesFaceplate(option)) {
      failures.push({ partId: part.id, message: `Part ${part.id} (${name}) declares no band, so it is no socket: the panel has no opening for it. It is drawn where it was placed, and it has no box for the collision check, so nothing is checked against it.` });
      placed.push({ part, place, option, key: null, socketOption: null, faced: null, hole: null, pose: placeFrameOf(place, 0) });
      continue;
    }
    const faced = facedOptionOf(option, part.primaryFace === 'second' ? 'second' : 'end');
    // A mount read turned is drawn from its seated frame: back to its own file, turned, then into the band frame.
    const pose = faced.face === 'end'
      ? faceplateSeatedPoseOf(option, seat, PANEL_PLANE)
      : faceplateSeatedPoseOf(faced.option, seat, PANEL_PLANE).multiply(faced.fileTurn).multiply(mountFileInSeated(option));
    placed.push({ part, place, option, key: null, socketOption: option, faced, hole: faceplateHoleOf(faced.option, name, insertBoreToleranceMm), pose });
  }
  return { placed, failures };
}

/** How the panel meets a switch's socket: the plate thickness rule (`socketSolid.mounting.ts`), the panel whole to
 * its full thickness round the socket and its hole the band's rectangle straight through, so a band thinner than the
 * panel leaves a straight-walled cut below it, never a flat board's relief pocket. */
const SWITCH_SOCKET_MOUNTING: PartMountingOnBoard = { rule: 'plateThickness' };

/**
 * A switch's socket record on the panel's plane, as a flat board makes a key's (`computeSocketCriticalPoints`, then its
 * own socket asset over it, `withKeySocketAsset`): its top face flush with the panel's top, z 0, the switch's base its
 * seat over it, the collar its band's rectangle, down its model's height.
 */
function keySocketOf(part: SmidSwitchPart, place: SmidPartPlace, key: CraftKeySeat): SocketCriticalPoints3D {
  // The record's frame is the switch's, lowered by its seat; its collar's top stands `plateZOffset` up that frame, so the
  // seat brings it back to the panel's top.
  const record = computeSocketCriticalPoints(craftKeyNodeOf(part, place), selectionOf(part), key.seatMm);
  return {
    ...withKeySocketAsset(record, key.socket.path, { plateFootprint: key.socket.plateFootprint, depthBelowPlateTopMm: key.socket.depthBelowPlateTopMm }),
    mounting: SWITCH_SOCKET_MOUNTING,
  };
}

/** The key a faced socket's model is built under: its GLB's path, and for a mount read turned its primary face's name
 * after it, so the two ways of one mount are two models. */
const socketKeyOf = (faced: FacedOption): string =>
  (faced.face === 'end' ? faced.option.mount.glbPath : `${faced.option.mount.glbPath}#${mountFaceNameOf(faced.option.mount, 'end')}`);

/** The socket records of the placed parts that are sockets, on the panel's plane: a switch's as a key's (`keySocketOf`). */
export function craftSocketsOf(placed: readonly CraftPartPlacement[]): SocketCriticalPoints3D[] {
  return placed.flatMap(({ part, place, faced, hole, key }) => {
    if (key !== null && isSmidSwitch(part)) return [keySocketOf(part, place, key)];
    if (faced === null || hole === null) return [];
    const pose = faceplateBandPoseOf({ ...place, z: 0 }, PANEL_PLANE);
    const socket = faceplateSocketOf({ option: faced.option, pose, hole, part: { id: part.id } }, 0, null, SOCKET_SWITCH_TYPE);
    if (faced.face === 'end') return [socket];
    const modelKey = socketKeyOf(faced);
    const ownBand = socket.ownBand ? { ...socket.ownBand, path: modelKey, fileMatrix: facedFileToBandOf(faced).elements.slice() } : undefined;
    return [{ ...socket, socketAssetPath: modelKey, ...(ownBand ? { ownBand } : {}) }];
  });
}

/** The socket models the sockets are built from, by the model's path, with `bytes` fetched for each: a switch's socket
 * GLB as it is, in its own frame, its band's height and rectangle the plate's. */
export function craftSocketModelsOf(
  placed: readonly CraftPartPlacement[], bytes: ReadonlyMap<string, ArrayBuffer>,
): Map<string, KeySocketGlb> {
  const models = new Map<string, KeySocketGlb>();
  for (const { faced, hole, key } of placed) {
    if (key !== null) {
      const { path, ...socket } = key.socket;
      const buffer = bytes.get(path);
      if (buffer === undefined) throw new Error(`${path}: the socket model was not fetched`);
      models.set(path, { url: path, buffer, ...socket });
      continue;
    }
    if (faced === null || hole === null) continue;
    const { path, ...socket } = faceplateSocketModelOf(faced.option, hole).socket;
    const buffer = bytes.get(path);
    if (buffer === undefined) throw new Error(`${path}: the socket model was not fetched`);
    models.set(socketKeyOf(faced), { url: path, buffer, ...socket, fileMatrix: facedFileToBandOf(faced).elements.slice() });
  }
  return models;
}

/** The paths of the socket models the placed parts need. */
export function craftSocketPathsOf(placed: readonly CraftPartPlacement[]): string[] {
  const paths = new Set<string>();
  for (const { socketOption, key } of placed) {
    if (socketOption !== null) paths.add(socketOption.mount.glbPath);
    if (key !== null) paths.add(key.socket.path);
  }
  return [...paths];
}

/**
 * The line for each part of box `craft`'s `face` whose socket stands where one of the panel's four corner blocks is,
 * none for a Panel and for the faces that carry no blocks. A block stands at each end of the face's inner face, an upper one
 * from its top and a lower one from `smidBlockFootMm`, the joinery's square wide and its fixed height tall; the part's
 * socket is its band's footprint posed on the panel's plane. A socket the block only touches is clear of it.
 */
export function craftBlockStripLines(craft: LykillSmid, face: SmidBoxFace, placed: readonly CraftPartPlacement[]): CraftFailure[] {
  if (craft.kind !== 'box' || !smidFaceCarriesBlocks(face)) return [];
  const { blockSquareMm: square, blockHeightMm: height } = smidJoineryOf(craft.screwSize);
  const halfHeightMm = smidFaceExtentOf(craft, face).yMm / 2;
  const lowerFootMm = -halfHeightMm + smidBlockFootMm(craft);
  const rows = [
    { name: 'upper block', fromMm: halfHeightMm - height },
    { name: 'lower block', fromMm: lowerFootMm },
  ];
  const blocks = smidBlockEndsMm(craft).flatMap((xMm) => rows.map(({ name, fromMm }) => ({
    name: `the ${name} at the panel's ${xMm < 0 ? 'left' : 'right'} end`,
    plan: [
      { x: xMm - square / 2, y: fromMm }, { x: xMm + square / 2, y: fromMm },
      { x: xMm + square / 2, y: fromMm + height }, { x: xMm - square / 2, y: fromMm + height },
    ],
  })));
  const footprints = socketFootprintsOf(placed);
  return placed.flatMap(({ part }) => {
    const footprint = footprints.get(part.id);
    // A corner part stands in the blocks' corner by its rule: the corner's lines name a block it strikes.
    if (footprint === undefined || part.corner !== undefined) return [];
    const met = blocks.filter((b) => convexOverlap(footprint, b.plan));
    if (met.length === 0) return [];
    return [{
      partId: part.id,
      message: `Part ${part.id} (${part.kind}:${part.type}) stands where the ${face} panel's corner block is (${met.map((b) => b.name).join(' and ')}): the block fills its socket. Move it clear of the block.`,
    }];
  });
}

/** The footprints of the placed sockets, by part id, on the panel's plane: each band's footprint posed at its place. */
function socketFootprintsOf(placed: readonly CraftPartPlacement[]): Map<string, { x: number; y: number }[]> {
  return new Map(craftSocketsOf(placed).map((s) => [s.keyId, s.topCollar.map((c) => ({ x: c.x, y: c.y }))]));
}

/** The plans of the placed parts that are sockets, by part id, on the panel's plane: the hull of each band's footprint and
 * its mount's body box (`bodyCornersInBand`) posed where the part stands, the room the part takes on and behind the
 * panel (a battery holder's band is its screw's bore, its body the holder). */
function partPlansOf(placed: readonly CraftPartPlacement[]): Map<string, { x: number; y: number }[]> {
  const bands = socketFootprintsOf(placed);
  return new Map(placed.flatMap(({ part, place, faced }) => {
    const band = bands.get(part.id);
    if (faced === null || band === undefined) return [];
    const pose = faceplateBandPoseOf({ ...place, z: 0 }, PANEL_PLANE);
    const body = bodyCornersInBand(faced).map((c) => c.applyMatrix4(pose));
    return [[part.id, convexHull2D([...band, ...body.map((c) => ({ x: c.x, y: c.y }))])] as const];
  }));
}

/** How far clear of every other part's plan a new part's plan lands, mm (THE LANDING): the room a keyboard's wall part
 * lands off the parts seated before it. */
const LANDING_GAP_MM = 2;

/** The plans a new part lands clear of, by part id (THE LANDING): every socket part's (`partPlansOf`), and each switch's,
 * the hull of its socket's band and its cap's skirt (its profile's footprint, one pitch longer for each unit over 1,
 * `capSpanMm`) posed where it stands. */
function landingPlansOf(placed: readonly CraftPartPlacement[]): Map<string, { x: number; y: number }[]> {
  const plans = partPlansOf(placed);
  const bands = socketFootprintsOf(placed);
  for (const { part, place, key } of placed) {
    const band = bands.get(part.id);
    if (key === null || band === undefined) continue;
    // A switch that wears no cap lands by its socket alone.
    if (key.capRefusal !== null) {
      plans.set(part.id, convexHull2D(band));
      continue;
    }
    const skirt = KEYCAP_FOOTPRINT_MM[key.keycapProfile];
    const pitch = switchPitchMm(key.switchType);
    const halfX = capSpanMm(skirt.x, pitch.x, key.unitWidth) / 2;
    const halfY = capSpanMm(skirt.y, pitch.y, key.unitHeight) / 2;
    const at = placeFrameOf(place, 0);
    const cap = [[-halfX, -halfY], [halfX, -halfY], [halfX, halfY], [-halfX, halfY]].map(([x, y]) => {
      const p = new THREE.Vector3(x, y, 0).applyMatrix4(at);
      return { x: p.x, y: p.y };
    });
    plans.set(part.id, convexHull2D([...band, ...cap]));
  }
  return plans;
}

/** THE LANDING (see the header): where new part `part` lands on panel `face` of `craft` beside the panel's `parts`, its
 * centre on the panel's plane, unturned. */
export function craftLandingOf(
  craft: LykillSmid, face: SmidBoxFace, parts: readonly SmidPart[], part: SmidPanelPart | SmidSwitchPart,
): { x: number; y: number } {
  const centre = { x: 0, y: 0 };
  const plans = landingPlansOf(resolveCraftParts(craft, face, [...parts, { ...part, ...centre, yawDeg: 0 }], undefined).placed);
  const own = plans.get(part.id);
  if (own === undefined || own.length === 0) return centre;
  const g = LANDING_GAP_MM;
  const kept = convexHull2D(own.flatMap((p) => [{ x: p.x - g, y: p.y - g }, { x: p.x + g, y: p.y - g }, { x: p.x + g, y: p.y + g }, { x: p.x - g, y: p.y + g }]));
  const others = [...plans].flatMap(([id, plan]) => (id === part.id ? [] : [plan]));
  // The centres at which the part's plan stands inside the panel's rectangle.
  const { xMm, yMm } = smidFaceExtentOf(craft, face);
  const xs = own.map((p) => p.x);
  const ys = own.map((p) => p.y);
  const [loX, hiX] = [Math.ceil(-xMm / 2 - Math.min(...xs)), Math.floor(xMm / 2 - Math.max(...xs))];
  const [loY, hiY] = [Math.ceil(-yMm / 2 - Math.min(...ys)), Math.floor(yMm / 2 - Math.max(...ys))];
  const spots: Array<{ x: number; y: number; d: number }> = [];
  for (let x = loX; x <= hiX; x += 1) for (let y = loY; y <= hiY; y += 1) spots.push({ x, y, d: Math.hypot(x, y) });
  // Nearest the centre first; of two as near, the one at the centre's height, then the one to the left.
  spots.sort((a, b) => a.d - b.d || Math.abs(a.y) - Math.abs(b.y) || a.x - b.x || a.y - b.y);
  const clear = spots.find((s) => {
    const at = kept.map((p) => ({ x: p.x + s.x, y: p.y + s.y }));
    return others.every((o) => !convexOverlap(at, o));
  });
  return clear === undefined ? centre : { x: clear.x, y: clear.y };
}

/** Whether the disc of radius `radiusMm` at `centre` meets the polygon `plan` (its inside, or its edge within the radius);
 * a disc the polygon only touches is clear of it. */
function discMeetsPolygon(
  centre: { x: number; y: number }, radiusMm: number, plan: readonly { x: number; y: number }[],
): boolean {
  let isInside = false;
  let nearestMm = Infinity;
  for (let i = 0, j = plan.length - 1; i < plan.length; j = i++) {
    const a = plan[j];
    const b = plan[i];
    if ((a.y > centre.y) !== (b.y > centre.y) && centre.x < ((b.x - a.x) * (centre.y - a.y)) / (b.y - a.y) + a.x) isInside = !isInside;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq < 1e-12 ? 0 : Math.min(1, Math.max(0, ((centre.x - a.x) * dx + (centre.y - a.y) * dy) / lengthSq));
    nearestMm = Math.min(nearestMm, Math.hypot(centre.x - (a.x + t * dx), centre.y - (a.y + t * dy)));
  }
  return isInside || nearestMm < radiusMm - 1e-9;
}

/** The head style the craft's screws are cut with: a box's own, a Panel's the catalog's default. */
export function craftHeadStyleOf(craft: LykillSmid): ScrewHeadStyle {
  return craft.kind === 'box' ? craft.screwHeadStyle : DEFAULT_SCREW_HEAD_STYLE;
}

/**
 * The line for each part of `craft`'s `face` whose socket reaches into one of the panel's screw holes or into the recess
 * of the screw's head, none for a part clear of both. A hole is the clearance disc the plate cuts for the craft's screw
 * (`plateDiameter`) at the hole's place on the panel's plane, and the head's recess the wider disc round it
 * (`headRecessProfile`'s mouth): a box's holes are its joinery's (`craftScrewHolesOf`), a Panel's its file's; the
 * part's socket is its band's footprint posed on the plane. A socket that swallows or breaks into either opens a tunnel
 * the build does not count, so the panel is not the solid it was built to be. The line names the disc each hole was hit
 * at: a hit on the hole's disc is a hit on the recess's too, and reads as the hole.
 */
export function craftScrewHoleLines(craft: LykillSmid, face: SmidBoxFace, placed: readonly CraftPartPlacement[]): CraftFailure[] {
  const holes = craft.kind === 'panel' ? craft.panels.top.holes : craftScrewHolesOf(craft, face);
  if (holes.length === 0) return [];
  const spec = resolveScrewHardware(craft.screwSize);
  const holeRadiusMm = spec.plateDiameter / 2;
  const recessRadiusMm = headRecessProfile(spec, craftHeadStyleOf(craft)).mouthRadiusMm;
  const footprints = socketFootprintsOf(placed);
  return placed.flatMap(({ part }) => {
    const footprint = footprints.get(part.id);
    if (footprint === undefined) return [];
    const met = holes.flatMap((h) => {
      const at = `(${h.x.toFixed(1)}, ${h.y.toFixed(1)})`;
      if (discMeetsPolygon(h, holeRadiusMm, footprint)) return [`screw hole at ${at}`];
      return discMeetsPolygon(h, recessRadiusMm, footprint) ? [`screw head recess at ${at}`] : [];
    });
    if (met.length === 0) return [];
    return [{
      partId: part.id,
      message: `Part ${part.id} (${part.kind}:${part.type}) sits over the ${face} panel's ${met.join(' and ')}: its socket cuts into ${met.length === 1 ? 'it' : 'them'}. Move it clear.`,
    }];
  });
}

/** A switch's declared room round its keep-out box: none, its box the key's as built; the Part fit card's sides, below
 * and over widen it (`ValidationEngineOptions.keyClearance`). A key's box has no wall end, so `face` and `back` are not read. */
export const CRAFT_SWITCH_CLEARANCE: LykillBoxClearance = { sides: 0, face: 0, back: 0, below: 0, over: 0 };
