/**
 * The thumb cluster as a fixed shape:
 * on an assigned loaded board the cluster is RIGID. Its shape is each key's
 * full pose in the PRIMARY key's frame (`ThumbClusterShape`); the hand decides
 * only where that frame goes (`resolveThumbClusterAnchor`,
 * `boardWellPose.thumb.ts`), and every key follows from the shape.
 *
 * The primary's frame is its FLAT seat: origin at its flat centre, x and y
 * along its own turned axes (its `rotZ`, read modulo 180 as every pose reads
 * it), z up. A key's shape pose is its flat seat (z 0, no tilt)
 * with its per-key adjustments laid on in the flat half frame -- translation
 * in the half's axes, rotation `turn * home` about the key's own centre, the
 * composition `adjustPose` gives a node -- then expressed in that frame. So in
 * Flat mode, where the same adjustments land on the flat seats, the cluster
 * looks exactly like its shape.
 *
 * A thumb key the user added stands, in the well, in its GHOST CELL (`thumbGhostSeats`): its neighbour's place and turn
 * as they stand, every move laid on, plus the step the keys around it make, read live, so it carries no move of its own
 * and follows its neighbours under every hand size. The rows' rise (the stadium rule) is laid on after, by
 * row (`stepThumbRows`).
 *
 * Plain data in and out: no THREE object leaves this module (a cluster file
 * saves the shape).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type {
  RiderPose, ThumbClusterMember
} from './boardWellPose.types';
import type { WellPose } from '../../../types/keyboardTypes.poseStages';
import type { ThumbClusterShape, ThumbClusterShapeKey } from '@/types/thumbCluster.shape';
import type { ThumbSwitchDelta } from '@/types/keyboardTypes.thumbDeltas';
import { thumbTableFrame } from './boardWellPose.thumbRing';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/** One per-key adjustment as the shape reads it: any of the six transform
 * fields (mm, radians), absent = 0. A thumb switch's delta and a key's
 * override move both fit. */
export type ThumbShapeKeyDelta = Partial<ThumbSwitchDelta>;

/** Per-key adjustment maps, by keyId, laid on in order (the thumb switch
 * deltas, then the key overrides). */
export type ThumbShapeAdjustments = ReadonlyArray<Readonly<Record<string, ThumbShapeKeyDelta | undefined>> | undefined>;

const clean = (n: number): number => (Math.abs(n) < 1e-12 ? 0 : n);

/** A pose (`KeyNode` convention: Euler 'XYZ', radians) as a matrix. */
function matrixOfPose(pose: WellPose): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(pose.rotation[0], pose.rotation[1], pose.rotation[2], 'XYZ'))
    .setPosition(pose.position[0], pose.position[1], pose.position[2]);
}

function poseOfMatrix(m: THREE.Matrix4): WellPose {
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');
  return { position: [p.x, p.y, p.z], rotation: [e.x, e.y, e.z] };
}

/** A shape key as a matrix in the primary's frame: `T(position) * Rz * Ry * Rx`
 * (three's 'ZYX' order is that product, the board file's pose contract). */
function matrixOfShapeKey(k: ThumbClusterShapeKey): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(k.tiltXDeg * DEG2RAD, k.tiltYDeg * DEG2RAD, k.rotationDeg * DEG2RAD, 'ZYX'))
    .setPosition(k.position[0], k.position[1], k.position[2]);
}

function shapeKeyOfMatrix(keyId: string, m: THREE.Matrix4): ThumbClusterShapeKey {
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'ZYX');
  return {
    keyId,
    position: [clean(p.x), clean(p.y), clean(p.z)],
    rotationDeg: clean(e.z * RAD2DEG),
    tiltXDeg: clean(e.x * RAD2DEG),
    tiltYDeg: clean(e.y * RAD2DEG),
  };
}

/** `m` with one adjustment laid on: the rotation `turn` pre-multiplied about
 * the key's own centre, then the translation added (`adjustPose` with the
 * key's own centre as the pivot). */
function withDelta(m: THREE.Matrix4, d: ThumbShapeKeyDelta | undefined): THREE.Matrix4 {
  if (!d) return m;
  const { offsetX = 0, offsetY = 0, offsetZ = 0, rotX = 0, rotY = 0, rotZ = 0 } = d;
  if (!offsetX && !offsetY && !offsetZ && !rotX && !rotY && !rotZ) return m;
  const centre = new THREE.Vector3().setFromMatrixPosition(m);
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'XYZ'));
  return turn.multiply(new THREE.Matrix4().extractRotation(m))
    .setPosition(centre.x + offsetX, centre.y + offsetY, centre.z + offsetZ);
}

/** A member's flat seat: `T(x, y, 0) * Rz(rotZ)`. */
const flatOf = (m: ThumbClusterMember): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationZ(m.rotZRad).setPosition(m.x, m.y, 0);

/**
 * The anchor each member a shape does not name rides -- a key added on a swapped-in cluster, whose shape is a
 * file (an add on the board's own shape is held in that shape as a member of its own) -- its nearest key
 * among the named ones and the riders before it, in member order (a chain of adds resolves key by key). The add
 * seats a key one pitch beside its anchor in the anchor's own frame, so the anchor is the nearest key.
 */
function riderAnchors(members: ReadonlyArray<ThumbClusterMember>, named: (keyId: string) => boolean): Map<string, string> {
  const anchorOf = new Map<string, string>();
  const known = members.filter((m) => named(m.keyId));
  for (const m of members) {
    if (named(m.keyId)) continue;
    let best: ThumbClusterMember | undefined;
    let bestMm = Number.POSITIVE_INFINITY;
    for (const o of known) {
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d < bestMm) { bestMm = d; best = o; }
    }
    if (best) anchorOf.set(m.keyId, best.keyId);
    known.push(m);
  }
  return anchorOf;
}

/**
 * THE GHOST CELL of a thumb key the user added: where the well puts it, read from the keys around it as they stand
 * (`thumbGhostSeats`, placed by `buildThumbClusterShape`). `neighbourId` is the key it stands beside; `step` the two
 * keys, from one to the other, whose step it repeats from the neighbour; with none, `offset` (mm) and `turnRad`, its
 * flat place and turn in the neighbour's flat frame, are the step, a pitch by each key's size as the add seated it.
 */
interface ThumbGhostSeat {
  neighbourId: string;
  step?: readonly [fromId: string, toId: string];
  offset: readonly [number, number];
  turnRad: number;
}

/**
 * The ghost cell of every key the user added (`userAdded`) among `members` (the cluster's flat members, before any
 * shape lays them out), by the hand's thumb `rows` and its primary (`primaryKeyId`), in member order, so a key added
 * after another reads it as one of the keys standing. The rows and a key's place along its row are read in the frame
 * the table's cells are read in (`thumbTableFrame`): rows ordered from the user along the primary's up and keys along
 * its inboard, or on a ring hand rows by their distance from the ring's centre and keys along the ring;
 * `halfPitchMm` is how near two keys of neighbouring rows stand along the row to line up.
 * - A key whose row holds keys stands beside the key of its row nearest it, and repeats the step between the two
 *   nearest keys side by side in that direction along its row, else along the nearest row that has two.
 * - A key alone in its row (a new row) stands beside the key of the next row toward the primary's that it lines up
 *   with (the nearest), and repeats the step between that row and the next one beyond it, read at the two keys that
 *   line up nearest it.
 * - With no such two keys (one row, or one key), and on a ring hand always, it steps from its neighbour by its own
 *   flat seat: on a ring the add seated it about the ring's centre, by the ring's own angle or the angle its cap clears
 *   the next by the cap gap (`keyboardStore.offPcbSwitches.cells.ts`), a turn a step repeated as a straight move
 *   between two keys is not.
 * A key in no row, or with no key standing beside it, has none and is placed as any other member.
 */
export function thumbGhostSeats(
  members: ReadonlyArray<ThumbClusterMember>, rows: ReadonlyArray<ReadonlyArray<string>>, primaryKeyId: string,
  halfPitchMm: number,
): Map<string, ThumbGhostSeat> {
  const seats = new Map<string, ThumbGhostSeat>();
  const memberOf = new Map(members.map((m) => [m.keyId, m]));
  const primary = memberOf.get(primaryKeyId);
  if (!primary || !members.some((m) => m.userAdded)) return seats;
  const inRows = rows.map((row) => row.flatMap((id) => memberOf.get(id) ?? [])).filter((row) => row.length > 0);
  const [ix, iy] = [Math.cos(primary.rotZRad), Math.sin(primary.rotZRad)];
  const table = thumbTableFrame(inRows, primary, [ix, iy], [-iy, ix], (m) => m.rotZRad);
  const u = (m: ThumbClusterMember) => table.along(m);
  const height = (row: readonly ThumbClusterMember[]) => row.reduce((sum, m) => sum + table.across(m), 0) / row.length;
  const ordered = [...inRows].sort((a, b) => height(a) - height(b));
  const primaryRow = ordered.findIndex((row) => row.includes(primary));
  const rowOf = new Map(ordered.flatMap((row, i) => row.map((m): [string, number] => [m.keyId, i])));
  const known = new Set(members.filter((m) => !m.userAdded).map((m) => m.keyId));
  type Pair = [from: ThumbClusterMember, to: ThumbClusterMember];
  const nearestTo = (keys: readonly ThumbClusterMember[], at: number) =>
    keys.reduce<ThumbClusterMember | undefined>((best, m) => (!best || Math.abs(u(m) - at) < Math.abs(u(best) - at) ? m : best), undefined);
  const nearestPair = (pairs: readonly Pair[], at: number) =>
    pairs.reduce<Pair | undefined>((best, p) => (!best || Math.abs(u(p[1]) - at) < Math.abs(u(best[1]) - at) ? p : best), undefined);
  for (const g of members) {
    const r = rowOf.get(g.keyId);
    if (!g.userAdded || r === undefined) continue;
    const standing = (i: number) => (ordered[i] ?? []).filter((m) => m !== g && known.has(m.keyId)).sort((a, b) => u(a) - u(b));
    let neighbour: ThumbClusterMember | undefined;
    let step: Pair | undefined;
    if (standing(r).length > 0) {
      // Along its row: the step between two keys side by side, the way it goes from its neighbour, in its own row or
      // the nearest row that has two. On a ring, its own flat step, the ring's.
      const beside = nearestTo(standing(r), u(g))!;
      const ahead = Math.sign(u(g) - u(beside));
      neighbour = beside;
      const byNearness = table.ring ? [] : ordered.map((_, i) => i).sort((a, b) => Math.abs(a - r) - Math.abs(b - r));
      for (const i of byNearness) {
        const keys = standing(i);
        step ??= nearestPair(keys.slice(1).map((k, j): Pair => (ahead > 0 ? [keys[j], k] : [k, keys[j]])), u(beside));
      }
    } else {
      // A new row: from the next row toward the primary's, the step between that row and the one beyond it. On a ring,
      // its own flat step, the ring's.
      const toward = r > primaryRow ? r - 1 : r + 1;
      neighbour = nearestTo(standing(toward), u(g));
      const beyond = table.ring ? [] : standing(toward + (toward - r));
      step = nearestPair(standing(toward).flatMap((b) => beyond.filter((a) => Math.abs(u(a) - u(b)) <= halfPitchMm)
        .map((a): Pair => [a, b])), u(g));
    }
    if (!neighbour) continue;
    const [c, s] = [Math.cos(neighbour.rotZRad), Math.sin(neighbour.rotZRad)];
    const [dx, dy] = [g.x - neighbour.x, g.y - neighbour.y];
    seats.set(g.keyId, {
      neighbourId: neighbour.keyId,
      ...(step ? { step: [step[0].keyId, step[1].keyId] as const } : {}),
      offset: [c * dx + s * dy, -s * dx + c * dy],
      turnRad: g.rotZRad - neighbour.rotZRad,
    });
    known.add(g.keyId);
  }
  return seats;
}

/**
 * The cluster's shape from the flat board: each member's flat seat (`x`, `y`,
 * `rotZRad`; z 0, no tilt) with its adjustments laid on in order, expressed
 * in the primary's flat frame. Members keep their order. Undefined when the
 * primary is not a member.
 *
 * `seatShape` is a swapped-in cluster file's shape (its keys are
 * members). A member it names starts from its FILE pose -- the file's primary
 * member's flat seat times the key's file pose, tilt and height included --
 * instead of its flat seat; the adjustments go on top the same way. With no
 * adjustments and the file's primary as `primaryKeyId`, the result is the file's
 * shape. A member it does not name (a key added on a swapped-in cluster) rides its anchor (`riderAnchors`): the anchor's
 * unmoved place times the member's flat place in the anchor's flat frame, the member's own adjustments on top, so a
 * move of the anchor's own leaves it and only a move of the cluster carries it.
 *
 * A member with a ghost cell (`ghosts`, `thumbGhostSeats`: a key the user added, in the well) is read live from the
 * keys around it as they stand, their adjustments laid on: its place is its neighbour's plus the step, the step the
 * place from one of the step's two keys to the other (with none, its flat offset turned as the neighbour's unmoved
 * place is), and its turn the neighbour's with its own flat turn from it. A key's own turn moves no other key's cell.
 * Its own adjustments go on top, and it rides its neighbour (`ridesKeyId`), so it never moves the cluster.
 *
 * The stored shape's lean (`ThumbClusterShape.leanXDeg`, `leanYDeg`, `leanZDeg`) rides with the shape built on it
 * (`readShapeLeanOf`); a shape built from the flat board alone has none. The lean is a turn of the whole placed cluster,
 * not of any key in the primary's frame, so it changes no key here: the assembly lays it on after the row step.
 */
export function buildThumbClusterShape(
  members: ReadonlyArray<ThumbClusterMember>,
  primaryKeyId: string,
  adjustments: ThumbShapeAdjustments = [],
  seatShape?: ThumbClusterShape,
  ghosts: ReadonlyMap<string, ThumbGhostSeat> = new Map(),
): ThumbClusterShape | undefined {
  const primary = members.find((m) => m.keyId === primaryKeyId);
  if (!primary) return undefined;
  const keys = clusterKeysIn(flatOf(primary).invert(), members, adjustments, seatShape, ghosts);
  return { primaryKeyId, keys, ...readShapeLeanOf(members, seatShape) };
}

/** The lean's three fields as a shape carries them (`ThumbClusterShape.leanXDeg`, `leanYDeg`, `leanZDeg`). */
export type ThumbShapeLean = Pick<ThumbClusterShape, 'leanXDeg' | 'leanYDeg' | 'leanZDeg'>;

/**
 * The lean of a stored shape (`seatShape`) the members are laid from, each field present only where it turns: the
 * shape's lean rides with its keys. None where there is no stored shape (the seed from the flat board) or its primary
 * is no member (the shape is not read, `clusterKeysIn`).
 */
export function readShapeLeanOf(
  members: ReadonlyArray<ThumbClusterMember>, seatShape: ThumbClusterShape | undefined,
): ThumbShapeLean {
  if (!seatShape || !members.some((m) => m.keyId === seatShape.primaryKeyId)) return {};
  const { leanXDeg = 0, leanYDeg = 0, leanZDeg = 0 } = seatShape;
  return {
    ...(leanXDeg !== 0 ? { leanXDeg } : {}), ...(leanYDeg !== 0 ? { leanYDeg } : {}), ...(leanZDeg !== 0 ? { leanZDeg } : {}),
  };
}

/**
 * The cluster's keys as `buildThumbClusterShape` lays them, expressed in the half's own flat frame (the frame of the
 * half's origin) instead of a primary's: the shape of a hand with no primary, placed on the half's origin
 * (`resolvePosedThumbOrigin`).
 */
export function thumbClusterKeysOnOrigin(
  members: ReadonlyArray<ThumbClusterMember>,
  adjustments: ThumbShapeAdjustments = [],
  seatShape?: ThumbClusterShape,
  ghosts: ReadonlyMap<string, ThumbGhostSeat> = new Map(),
): ThumbClusterShapeKey[] {
  return clusterKeysIn(new THREE.Matrix4(), members, adjustments, seatShape, ghosts);
}

/** Every member's pose as `buildThumbClusterShape` lays it (see there), expressed in the frame `toFrame` takes the half's
 * flat frame into. */
function clusterKeysIn(
  toFrame: THREE.Matrix4,
  members: ReadonlyArray<ThumbClusterMember>,
  adjustments: ThumbShapeAdjustments,
  seatShape: ThumbClusterShape | undefined,
  ghosts: ReadonlyMap<string, ThumbGhostSeat>,
): ThumbClusterShapeKey[] {
  const seatFrame = seatShape && members.find((m) => m.keyId === seatShape.primaryKeyId);
  const seatOf = new Map(seatFrame ? seatShape.keys.map((k) => [k.keyId, k]) : []);
  const startOf = (m: ThumbClusterMember): THREE.Matrix4 => {
    const seat = seatOf.get(m.keyId);
    return seat && seatFrame ? flatOf(seatFrame).multiply(matrixOfShapeKey(seat)) : flatOf(m);
  };
  // A key the shape does not name (one added on a swapped-in cluster) rides its anchor's unmoved place: the anchor's
  // start times its flat place in the anchor's flat frame, so it stands one pitch beside the anchor as the shape holds
  // it. Such a place never reads another key's moves: only its own go on top. A key with a ghost cell is placed from its
  // neighbours as they stand instead (`ghostPlaceOf`).
  const riderOf = seatFrame ? riderAnchors(members, (id) => seatOf.has(id)) : new Map<string, string>();
  const memberOf = new Map(members.map((m) => [m.keyId, m]));
  const placeOf = new Map<string, THREE.Matrix4>();
  for (const m of [...members.filter((o) => !riderOf.has(o.keyId)), ...members.filter((o) => riderOf.has(o.keyId))]) {
    const anchorId = riderOf.get(m.keyId);
    const anchor = anchorId === undefined ? undefined : memberOf.get(anchorId);
    const anchorPlace = anchor && placeOf.get(anchor.keyId);
    placeOf.set(m.keyId, anchor && anchorPlace
      ? anchorPlace.clone().multiply(flatOf(anchor).invert()).multiply(flatOf(m))
      : startOf(m));
  }
  const adjust = (m: ThumbClusterMember, start: THREE.Matrix4): THREE.Matrix4 =>
    adjustments.reduce((pose, byKey) => withDelta(pose, byKey?.[m.keyId]), start);
  const poseOf = new Map(members.filter((m) => !ghosts.has(m.keyId)).map((m) => [m.keyId, adjust(m, placeOf.get(m.keyId)!)]));
  // A ghost cell reads keys placed before it: the members that have none, and the ghosts before it in member order,
  // which is the order `thumbGhostSeats` made them in. A cell whose keys are not placed is a fault of the seats, and
  // says so.
  for (const m of members) {
    if (poseOf.has(m.keyId)) continue;
    const ghost = ghostPlaceOf(ghosts.get(m.keyId)!, poseOf, placeOf);
    if (!ghost) throw new Error(`clusterKeysIn: the thumb key ${m.keyId}'s ghost cell reads a key that is not placed before it.`);
    poseOf.set(m.keyId, adjust(m, ghost));
  }
  return members.map((m) => {
    const key = shapeKeyOfMatrix(m.keyId, toFrame.clone().multiply(poseOf.get(m.keyId)!));
    const ridesKeyId = ghosts.get(m.keyId)?.neighbourId ?? riderOf.get(m.keyId);
    return ridesKeyId === undefined ? key : { ...key, ridesKeyId };
  });
}

/**
 * The place of a ghost cell (`seat`) among the keys as they stand (`poseOf`, their adjustments laid on; `placeOf`,
 * unmoved), in the half's flat frame (see `buildThumbClusterShape`); undefined where a key it reads has no pose.
 */
function ghostPlaceOf(
  seat: ThumbGhostSeat, poseOf: ReadonlyMap<string, THREE.Matrix4>, placeOf: ReadonlyMap<string, THREE.Matrix4>,
): THREE.Matrix4 | undefined {
  const neighbour = poseOf.get(seat.neighbourId);
  const unmoved = placeOf.get(seat.neighbourId);
  if (!neighbour || !unmoved) return undefined;
  const at = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m);
  let step: THREE.Vector3;
  if (seat.step) {
    const [from, to] = [poseOf.get(seat.step[0]), poseOf.get(seat.step[1])];
    if (!from || !to) return undefined;
    step = at(to).sub(at(from));
  } else {
    step = new THREE.Vector3(seat.offset[0], seat.offset[1], 0).applyMatrix4(new THREE.Matrix4().extractRotation(unmoved));
  }
  const place = at(neighbour).add(step);
  return new THREE.Matrix4().extractRotation(neighbour).multiply(new THREE.Matrix4().makeRotationZ(seat.turnRad))
    .setPosition(place.x, place.y, place.z);
}

/**
 * Every key of `shape` placed rigidly: the primary's frame put on `anchor`
 * (the pose the primary takes with no adjustment of its own), each key at
 * `anchor * key`. A pose per keyId, `KeyNode` convention; a key added on a swapped-in cluster carries the key it rides
 * (`RiderPose`), which `stepThumbRows` reads. The keys of a hand with no primary (`thumbClusterKeysOnOrigin`) are
 * placed the same way on the half's origin.
 */
export function placeThumbClusterShape(shape: Pick<ThumbClusterShape, 'keys'>, anchor: WellPose): Map<string, WellPose> {
  const frame = matrixOfPose(anchor);
  return new Map(shape.keys.map((k): [string, RiderPose] => {
    const pose = poseOfMatrix(frame.clone().multiply(matrixOfShapeKey(k)));
    return [k.keyId, k.ridesKeyId === undefined ? pose : { ...pose, ridesKeyId: k.ridesKeyId }];
  }));
}

/**
 * A placed cluster read back as a shape: each pose expressed in the frame of
 * `primaryPose` (the primary's pose with no adjustment of its own, the frame
 * `placeThumbClusterShape` puts on the anchor). Placing the result on that
 * same pose gives the poses back.
 */
export function thumbClusterShapeOfPoses(
  primaryKeyId: string, primaryPose: WellPose, poses: ReadonlyMap<string, WellPose>,
): ThumbClusterShape {
  const toPrimary = matrixOfPose(primaryPose).invert();
  return {
    primaryKeyId,
    keys: [...poses].map(([keyId, pose]) => shapeKeyOfMatrix(keyId, toPrimary.clone().multiply(matrixOfPose(pose)))),
  };
}

/**
 * The cluster members as a STORED shape lays them out in the plane, so nothing of the
 * welled cluster is read off the flat layout. Each member the shape names stands at the shape's in-plane place
 * and heading, with the shape's primary at the flat primary's place (the anchor reads only directions, the
 * rows' and the primary's heading) turned to `primaryRotationDeg`; its full pose is the shape's (pass the shape
 * as `buildThumbClusterShape`'s `seatShape`). A member the shape does not name (a key added on a swapped-in cluster) rides its
 * anchor. Unchanged when the shape's primary is not a member.
 */
export function thumbMembersOnShape(
  members: ReadonlyArray<ThumbClusterMember>, shape: ThumbClusterShape, primaryRotationDeg: number,
): ThumbClusterMember[] {
  const primary = members.find((m) => m.keyId === shape.primaryKeyId);
  if (!primary) return [...members];
  const heading = primaryRotationDeg * DEG2RAD;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const keyOf = new Map(shape.keys.map((k) => [k.keyId, k]));
  const flatOfId = new Map(members.map((m) => [m.keyId, m]));
  const placed = new Map<string, ThumbClusterMember>();
  for (const m of members) {
    const k = keyOf.get(m.keyId);
    if (!k) continue;
    placed.set(m.keyId, {
      ...m,
      x: primary.x + cos * k.position[0] - sin * k.position[1],
      y: primary.y + sin * k.position[0] + cos * k.position[1],
      z: 0,
      rotZRad: heading + k.rotationDeg * DEG2RAD,
    });
  }
  // A key the shape does not name rides its anchor in the plane (`riderAnchors`), keeping its flat place
  // in the anchor's flat frame.
  const riderOf = riderAnchors(members, (id) => keyOf.has(id));
  for (const m of members) {
    if (placed.has(m.keyId)) continue;
    const anchorId = riderOf.get(m.keyId);
    const from = anchorId === undefined ? undefined : flatOfId.get(anchorId);
    const to = anchorId === undefined ? undefined : placed.get(anchorId);
    if (!from || !to) { placed.set(m.keyId, m); continue; }
    const turn = to.rotZRad - from.rotZRad;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [rx, ry] = [m.x - from.x, m.y - from.y];
    placed.set(m.keyId, { ...m, x: to.x + c * rx - s * ry, y: to.y + s * rx + c * ry, z: 0, rotZRad: m.rotZRad + turn });
  }
  return members.map((m) => placed.get(m.keyId)!);
}
