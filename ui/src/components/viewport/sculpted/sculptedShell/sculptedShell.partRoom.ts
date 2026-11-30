/**
 * sculptedShell.partRoom.ts -- A PART'S ROOM on a welled case: local to each part. A part seated on its wall has its
 * box's top (`mountToWall.box.ts`: the parent's box, the part on its mount) under every key keep-out tier
 * (`keyKeepOutBox`: the socket's body, the switch's body, a hanging socket's own) over the box's plan footprint and
 * under the plate there (over its span on a part on both halves, `roomBoxOf`, so both halves ask the same). The floor
 * goes as deep as that asks, with the bosses' need, solved before the walls (`sculptedShell.storedHeight.ts`). Keys
 * away from the parts keep the free-space rule alone (`sculptedShell.height.ts`).
 *
 * A PART SET IN THE FACEPLATE (a socket with its own band, `SocketCriticalPoints3D.ownBand`) keeps out its own: its band
 * (the socket's body) and its body under it (its mount's declared body box, `bodyBoxMm`, in the band frame), never a
 * switch's tiers. Its ROOM UNDER IT: the floor goes as deep as its body's lowest point asks, the keep-out clearance over
 * the floor's datum (`faceplateRoomsOf`, read with the bosses' and the parts' needs).
 *
 * A STANDING PART (the battery holder on the baseplate, `mountToWall.faceplateBase.ts`) has its room as its bore carries
 * it (`HoleCut.room`: its keep-out box's plan and its reach over the baseplate's inner face): the room's top stands
 * under every key keep-out tier over its plan and under the plate there (`standingRoomOf`), so the floor goes as deep as
 * that asks, with the bosses' and the parts' needs. The case rises to house it: only a strike sideways, a wall or another
 * part, is left for the bar.
 *
 * In the build frame (a right half's reflection): the sockets, the plate and the datum are there; a seat is the
 * half's own, reflected here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillPartPlanSeat } from '@/types/lykillBoard';
import { WALL_PART_KINDS, WALL_PART_KIND_SPECS } from '@/data/wallPartKinds';
import { socketOptionsOf } from '@/data/wallParts';
import type { SocketCriticalPoints3D, SocketOwnBand } from '../../shell/socketSolid';
import type { SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import { keepOutTiersOf, keyKeepOutBox } from '../../shell/shellKeepOut';
import {
  convexHull2D, convexOverlap, keepOutFootprint, keepOutTopZ, partRoomRaiseMm, roomBoxOf, type KeyKeepOutPlan,
} from '../../mountToWall/mountToWall.box';
import type { MountToWallInput } from '../../mountToWall/mountToWall.types';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';

/** The plan of the box `min`..`max` (in a frame `inSocket` carries into the socket's) on socket `s`: its eight corners'
 * hull and its lowest corner, the build frame. */
function boxPlanOf(s: SocketCriticalPoints3D, min: readonly number[], max: readonly number[], inSocket: THREE.Matrix4): KeyKeepOutPlan {
  const m = s.worldMatrix.clone().multiply(inSocket);
  const corners: THREE.Vector3[] = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
    corners.push(new THREE.Vector3(x, y, z).applyMatrix4(m));
  }
  return { id: s.keyId, polygon: convexHull2D(corners.map((c) => ({ x: c.x, y: c.y }))), bottomZ: Math.min(...corners.map((c) => c.z)) };
}

/** The body box of the part a socket's own band names (its mount's `bodyBoxMm`, the mount file's frame). Throws, named,
 * where no part of the catalog declares that socket. */
function ownBodyBoxOf(own: SocketOwnBand): PartBoxMm {
  for (const kind of WALL_PART_KINDS) {
    const option = WALL_PART_KIND_SPECS[kind].optionOf(own.socket);
    const mount = option && socketOptionsOf(option).find((o) => o.mount?.glbPath === own.path)?.mount;
    if (mount) return mount.bodyBoxMm;
  }
  throw new Error(`${own.path}: no part of the catalog declares the socket ${own.socket}`);
}

/** A part's own socket's keep-out (see the header): its band, then its body box in the band frame. */
function ownKeepOutPlans(s: SocketCriticalPoints3D, own: SocketOwnBand): KeyKeepOutPlan[] {
  const w = own.widthXMm / 2, l = own.lengthYMm / 2;
  const body = ownBodyBoxOf(own);
  return [
    boxPlanOf(s, [-w, -l, -own.heightMm], [w, l, 0], new THREE.Matrix4()),
    boxPlanOf(s, body.min, body.max, new THREE.Matrix4().fromArray(own.fileMatrix)),
  ];
}

/** Each socket's keep-out tiers in plan (each one's eight corners' hull) and each one's lowest corner, the build frame;
 * a part's own socket, its own (see the header). */
export function keyKeepOutPlans(sockets: readonly SocketCriticalPoints3D[], board: SocketPlaceholderBoard): KeyKeepOutPlan[] {
  return sockets.flatMap((s) => (s.ownBand
    ? ownKeepOutPlans(s, s.ownBand)
    : keepOutTiersOf(keyKeepOutBox(s, board.switchType, board.socketVariant))
      .map((tier) => boxPlanOf(s, [-tier.halfXMm, -tier.halfYMm, -tier.bottomMm], [tier.halfXMm, tier.halfYMm, 0], new THREE.Matrix4()))));
}

/** A part set in the faceplate as its room under it is read: its socket's key id, the part it is, and its keep-out's
 * lowest point (the build frame). */
export interface FaceplateRoom {
  id: string;
  socket: string;
  bottomZ: number;
}

/** THE ROOM UNDER EACH PART SET IN THE FACEPLATE (see the header): its own keep-out's lowest point. */
export const faceplateRoomsOf = (sockets: readonly SocketCriticalPoints3D[]): FaceplateRoom[] => sockets.flatMap((s) => (s.ownBand
  ? [{ id: s.keyId, socket: s.ownBand.socket, bottomZ: Math.min(...ownKeepOutPlans(s, s.ownBand).map((p) => p.bottomZ)) }]
  : []));

/** The lowest plate point over the footprint (its plan inside it), or `null`. */
function plateUndersideOver(plate: { vertProperties: ArrayLike<number> }, footprint: readonly { x: number; y: number }[]): number | null {
  let low = Infinity;
  const v = plate.vertProperties;
  for (let i = 0; i + 2 < v.length; i += 3) {
    if (v[i + 2] >= low) continue;
    if (convexOverlap(footprint, [{ x: v[i], y: v[i + 1] }])) low = v[i + 2];
  }
  return Number.isFinite(low) ? low : null;
}

/** A STANDING PART'S ROOM as the height reads it (see the header): its plan in the build frame and how far it reaches over
 * the baseplate's top, mm (`standingRoomKeepOuts` laid on the base's inner face at 0), named for its part. */
export interface StandingRoomSeed {
  name: string;
  polygon: readonly { x: number; y: number }[];
  overMm: number;
}

/** A standing part's room on the baseplate's top at `datumZ`: its top, and the ceiling over its plan (the lowest key
 * keep-out bottom or plate point there; `null`: nothing over it) with the keys that set it. */
export function standingRoomOf(input: {
  room: StandingRoomSeed;
  datumZ: number;
  keys: readonly KeyKeepOutPlan[];
  plateMesh: { vertProperties: ArrayLike<number> };
}): { topZ: number; ceilingZ: number | null; keyIds: string[] } {
  const topZ = input.datumZ + input.room.overMm;
  const asked = partRoomRaiseMm(topZ, input.room.polygon, input.keys, plateUndersideOver(input.plateMesh, input.room.polygon));
  return { topZ, ceilingZ: asked.ceilingZ, keyIds: asked.keyIds };
}

/** One part's room on `seat` over the datum `datumZ`: its box's top, and the ceiling over its footprint (the lowest
 * key keep-out bottom or plate point there; `null`: nothing over it) with the keys that set it. `null` for a part with
 * no box (its own line names why). */
export function partRoomOf(input: {
  mount: MountToWallInput;
  seat: LykillPartPlanSeat;
  datumZ: number;
  mirrored: boolean;
  keys: readonly KeyKeepOutPlan[];
  plateMesh: { vertProperties: ArrayLike<number> };
}): { topZ: number; ceilingZ: number | null; keyIds: string[] } | null {
  const { mount } = input;
  if (!mount.keepOut) return null;
  const seated = { datumZ: input.datumZ, seat: input.seat };
  const room = { box: mount.box, keepOut: roomBoxOf(mount, mount.keepOut) };
  const footprint = keepOutFootprint(room, seated, input.mirrored);
  const topZ = keepOutTopZ(room, seated);
  const asked = partRoomRaiseMm(topZ, footprint, input.keys, plateUndersideOver(input.plateMesh, footprint));
  return { topZ, ceilingZ: asked.ceilingZ, keyIds: asked.keyIds };
}
