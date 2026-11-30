/**
 * mountToWall.rule.ts -- THE MOUNT RULE, LIVE: one rule, two callers (the flat engine's side builder,
 * `buildSideEnclosure`, and the sculpted engine's parts stage after its walls, `sculptedShell.build.ts`), for EVERY
 * PART SEATED ON A WALL (`data/wallPartKinds.ts`: the MCU, the TRRS, the hub, any part a folder declares with
 * `attach: wall`). An engine hands the half's parts as a list and the rule takes each through it on the walls the
 * engine hands it (`SeatWalls`: the welled engine's bare walls as built, `partsOnWalls`; the flat engine's walls in
 * plan, before any wall is built): every seat resolved first (`resolvePartSeats`), then each part checked
 * (`checkPartsOnWalls`). It READS ONLY: the walls' slices and triangles, never a boolean on a part; nothing is joined
 * on the way to the screen.
 *
 * THE SEAT: the input's (a seat relative to its wall resolved on the region inside the walls,
 * `mountToWall.wallSeat/`, a snapped one squared to its wall at its face's distance, `mountToWall.snap/`, or a pose
 * as it is); with none, the kind's LANDING POINT on the folder's landing wall, snapped flush with the wall's outside. A
 * PART IS NEVER REFUSED: where its seat or its landing finds no place it is posed at its landing point and drawn
 * there, the bar naming why. The pose may be tilted (pitch and roll).
 *
 * THE CHECK (`checkBandOnWalls`, `mountToWall.band.ts`): rays over the part's band say the cut can be made, or why not.
 * The opening and its sleeve are the engine's, with the walls (`mountToWall.sleeve.ts`); the part node draws the
 * mount at its seat moved in to its sleeve's stop; the arms and the body are made at export (`mountToWall.setIn.ts`).
 * THE ROOM: the parent's box (`mountToWall.box.ts`) is the keep-out the bosses avoid and the room the engines raise
 * for; on a flat case a box taller than the cavity under the plate is a misfit the bar names.
 *
 * THE WALLS' MESH: the bare walls the seats were read on come out once a half (`PartsOnWalls`, `SeatWalls.mesh`), never
 * on a part's report; the engine publishes them for the drag's snap.
 *
 * Pure: no store, no React. It deletes every Manifold handle it makes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Manifold, Vec2 } from 'manifold-3d';
import type { LykillPartPlanSeat, LykillPartWallSeat } from '@/types/lykillBoard';
import { disposeAll, normalizeCcw, signedArea, toPolygons } from '../shell/outline2d';
import { RIDGE_CHAMFER_TOP_MM, RIDGE_TALL_MM } from '../enclosure/baseplateGenerator';
import { keepOutTopZ } from './mountToWall.box';
import type { SocketCriticalPoints3D } from '../shell/socketSolid';
import { seatedFootprintOf, seatOnWalls, wallsMeshOf, wallTrisOf } from './mountToWall.snap';
import { bandProudOf, checkBandOnWalls } from './mountToWall.band';
import { mountPoseOf } from './mountToWall.seat';
import { wallRegionOf } from './mountToWall.wallSeat';
import {
  CHAMFER_CLEARANCE_MM, REGION_UNDER_PLATE_MM, SEAT_FLOOR_CLEARANCE_MM, type MountHand, type MountToWallInput, type MountToWallReport, type WallRegion,
  type WallsMesh,
} from './mountToWall.types';
import type { AnchorMatrix } from './mountToWall.anchor';

/** Where the rule works: the floor datum (the baseplate's top) and whether the build frame is the half's own reflected
 * in x (the sculpted engine builds a right half as the left's mirror and reflects the result back). */
export interface MountToWallFrame {
  datumZ: number;
  mirrored: boolean;
  /** How far the mount's bottom stands over the ridge chamfer's top edge, mm: `CHAMFER_CLEARANCE_MM` (a welled case,
   * the default) or `FLAT_CHAMFER_CLEARANCE_MM` (a flat case). Walls with no chamfer: 1 mm over the datum. */
  chamferClearanceMm?: number;
  /** The faceplate's underside, z in the build frame, where the plate is a body of its own (the flat case): a part
   * whose box is taller than the cavity under it is named on the bar. Absent: a welled case, the plate is in the walls. */
  ceilingZ?: number;
}

/** The ridge chamfer's faces: upward, 45 degrees (within this of it), in the ridge's own band over the floor datum. */
const CHAMFER_NORMAL_TOL = 0.02;
const CHAMFER_BAND_TOL_MM = 0.1;

/** The region inside the walls at the height `z` (build frame): the largest hole of the walls' section there. Null where
 * the section has none. */
function insideOutlineAt(walls: Manifold, z: number): Vec2[] | null {
  const slice = walls.slice(z);
  try {
    const holes = toPolygons(slice).filter((loop) => signedArea(loop) < 0);
    if (holes.length === 0) return null;
    return normalizeCcw(holes.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a)));
  } finally {
    disposeAll(slice);
  }
}

/** The top edge of the walls' ridge chamfer, z in the build frame: `RIDGE_CHAMFER_TOP_MM` over the floor datum (the
 * ridge both engines build, `enclosure/baseplateGenerator.ts`) where the walls carry it (an upward 45-degree face in
 * the ridge's band, `RIDGE_TALL_MM` to `RIDGE_CHAMFER_TOP_MM` over the datum: a shoulder's round higher up is not it);
 * null on walls with none (a flange, the reference walls). */
function chamferTopZ(walls: Manifold, datumZ: number): number | null {
  const mesh = walls.getMesh();
  const np = mesh.numProp, v = mesh.vertProperties, t = mesh.triVerts;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let k = 0; k < t.length; k += 3) {
    a.set(v[t[k] * np], v[t[k] * np + 1], v[t[k] * np + 2]);
    b.set(v[t[k + 1] * np], v[t[k + 1] * np + 1], v[t[k + 1] * np + 2]);
    c.set(v[t[k + 2] * np], v[t[k + 2] * np + 1], v[t[k + 2] * np + 2]);
    const lo = Math.min(a.z, b.z, c.z), hi = Math.max(a.z, b.z, c.z);
    if (lo < datumZ + RIDGE_TALL_MM - CHAMFER_BAND_TOL_MM || hi > datumZ + RIDGE_CHAMFER_TOP_MM + CHAMFER_BAND_TOL_MM) continue;
    n.subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() === 0) continue;
    n.normalize();
    if (Math.abs(n.z - Math.SQRT1_2) <= CHAMFER_NORMAL_TOL) return datumZ + RIDGE_CHAMFER_TOP_MM;
  }
  return null;
}

/** The bar's name for the half. */
const halfName = (hand: MountToWallInput['hand']): string => (hand === 'center' ? 'board' : hand);

/**
 * THE WALLS A SEAT IS READ ON: the seat floor over the floor datum (with the log's line for it), the region inside the
 * walls over a band of heights (absolute z, the build frame; the region and its walls' corners in the half's own frame,
 * `WallRegion`), and the walls as the snap's rays read them (the half's own frame). Two makers, one rule: the welled
 * engine's built walls (`builtSeatWalls`) and the flat engine's walls in plan, before any wall is built
 * (`flatSeatWalls`, `useEnclosureGeometries.sideBuilder.mount.ts`).
 */
export interface SeatWalls {
  seatFloorZ: number;
  floorLine: string;
  /** The region inside the walls for a part over the band `z0..z1` on `hand`'s half, a place along its walls measured
   * from `anchor` (the half's, `MountToWallInput.anchor`): the flat walls' at the band, its walls' corners read on it and
   * its places from the half's own origin; the welled walls' at their one height under the plate whatever the band, its
   * walls' corners read from the keys and its places from the anchor (`builtSeatWalls`, `wallRegionOf`). */
  regionOver: (z0: number, z1: number, hand: MountHand, anchor: AnchorMatrix) => WallRegion | null;
  mesh: WallsMesh;
}

/** THE KEYS' PLAN a welled region's corners are read from (`wallRegionOf`): every collar corner, top and bottom, of each socket
 * the walls stand on in `sockets` (x and y, their frame): the keys' and the plate's blanks (Square the Top's bars, made
 * from the keys); a part set in the faceplate (`ownBand`) is not a key. */
const keyPlanOf = (sockets: readonly Pick<SocketCriticalPoints3D, 'topCollar' | 'botCollar' | 'ownBand'>[]): [number, number][] =>
  sockets.flatMap((s) => (s.ownBand ? [] : [...s.topCollar, ...s.botCollar].map((p): [number, number] => [p.x, p.y])));

/** The built `walls` as the rule reads them (see `SeatWalls`): the seat floor over the ridge chamfer's top edge plus the
 * frame's clearance (1 mm over the datum with no chamfer), the region sliced off the walls `REGION_UNDER_PLATE_MM` under
 * `plateLowZ` (the plate's lowest vertex, the build frame) whatever the band asked, made once a half with its corners
 * from `keys` (the keys' plan, the build frame) and its places from the half's anchor, the walls' own mesh. A slice tied to the floor would move with the floor's
 * depth (the datum is the floor's) and reach up through the plate, and the region and its walls' ends with it: one
 * height under the plate is the same region at every depth. */
function builtSeatWalls(walls: Manifold, frame: MountToWallFrame, plateLowZ: number, keys: readonly [number, number][]): SeatWalls {
  const clearance = frame.chamferClearanceMm ?? CHAMFER_CLEARANCE_MM;
  const chamfer = chamferTopZ(walls, frame.datumZ);
  const seatFloorZ = chamfer !== null ? chamfer - frame.datumZ + clearance : SEAT_FLOOR_CLEARANCE_MM;
  const regionZ = plateLowZ - REGION_UNDER_PLATE_MM;
  const ownFrame = (p: readonly [number, number]): [number, number] => [frame.mirrored ? -p[0] : p[0], p[1]];
  let loop: [number, number][] | null | undefined;
  const regions = new Map<MountHand, WallRegion | null>();
  return {
    seatFloorZ,
    floorLine: `${chamfer !== null
      ? `mount: the ridge chamfer's top edge at z ${chamfer.toFixed(2)} (${(chamfer - frame.datumZ).toFixed(2)} over the baseplate): the seat's floor ${seatFloorZ.toFixed(2)} mm (${clearance} over it)`
      : `mount: no ridge chamfer: the seat's floor ${seatFloorZ.toFixed(2)} mm over the baseplate`}; the region inside the walls read at z ${regionZ.toFixed(2)}, ${REGION_UNDER_PLATE_MM} mm under the plate's lowest vertex`,
    regionOver: (_z0, _z1, hand, anchor) => {
      if (loop === undefined) loop = insideOutlineAt(walls, regionZ)?.map(ownFrame) ?? null;
      const made = regions.get(hand);
      if (made !== undefined) return made;
      const region = loop ? wallRegionOf(loop, keys.map(ownFrame), hand, anchor) : null;
      regions.set(hand, region);
      return region;
    },
    mesh: wallsMeshOf(walls.getMesh(), frame.mirrored),
  };
}

/** How a part's seat was resolved (`resolveMountSeat`), with its log. */
interface ResolvedSeat {
  seat: LykillPartPlanSeat | null;
  landed: LykillPartWallSeat | null;
  seatFloorZ: number;
  region: WallRegion | null;
  failure: string | null;
  lines: string[];
  log: string[];
  refusal: string | null;
}

/**
 * THE SEAT, resolved ONCE on `walls` (`SeatWalls`): the region inside the walls over the mount's height from the seat
 * floor, and the input's seat on them (`seatOnWalls`: a pose as it is, a wall seat resolved on the region, a snapped
 * one squared to its wall, none the kind's landing point clear of `taken`). A part posed at its landing point for want
 * of its home: `seat` and the `failure` that says why; no pose at all: `seat` is null and `failure` says why. An input
 * already resolved (`input.resolved`) is taken as it is.
 */
function resolveMountSeat(walls: SeatWalls, input: MountToWallInput, frame: MountToWallFrame, taken: readonly { x: number; y: number }[][]): ResolvedSeat {
  const { box } = input;
  const { seatFloorZ } = walls;
  const log: string[] = [walls.floorLine];
  if (input.resolved) {
    const r = input.resolved;
    log.push(...r.lines);
    log.push(r.seat
      ? `mount: the seat as resolved on the bare walls: (${r.seat.x.toFixed(2)}, ${r.seat.y.toFixed(2)}), ${r.seat.z.toFixed(2)} mm over the baseplate, yaw ${r.seat.yawDeg.toFixed(1)}`
      : `mount: no seat: ${r.failure ?? 'none holds'}`);
    return { seat: r.seat, landed: r.landed, seatFloorZ, region: r.region, failure: r.failure, lines: r.lines, log, refusal: r.refusal };
  }
  const z0 = frame.datumZ + seatFloorZ;
  // The region over the mount's own height: its end face is what stands in the wall.
  const region = walls.regionOver(z0, z0 + (box.max[1] - box.min[1]), input.hand, input.anchor);
  const on = seatOnWalls(input, region, wallTrisOf(walls.mesh), frame.datumZ, seatFloorZ, taken);
  const lines = on.line ? [on.line] : [];
  log.push(...lines, ...(on.refusal ? [`mount: its wall seat refused: ${on.refusal}`] : []));
  return { seat: on.seat, landed: on.landed, seatFloorZ, region, failure: on.failure, lines, log, refusal: on.refusal ?? null };
}

/**
 * EVERY PART'S SEAT, resolved once on `walls`: the half's parts in the order given (the kinds' order), each with
 * `resolved` set (`resolveMountSeat`). An input already resolved stays as it is.
 */
export function resolvePartSeats(walls: SeatWalls, inputs: readonly MountToWallInput[], frame: MountToWallFrame): MountToWallInput[] {
  if (inputs.every((input) => input.resolved)) return [...inputs];
  // The parts with a seat first, so a part with none lands clear of them.
  const taken: { x: number; y: number }[][] = [];
  const out = [...inputs];
  for (const input of inputs) if (input.resolved?.seat) taken.push(seatedFootprintOf(input.box, input.resolved.seat));
  const order = [...inputs.keys()].sort((a, b) => Number(inputs[a].seat === null) - Number(inputs[b].seat === null));
  for (const i of order) {
    const input = inputs[i];
    if (input.resolved) continue;
    const { seat, landed, region, failure, lines, refusal } = resolveMountSeat(walls, input, frame, taken);
    out[i] = { ...input, resolved: { seat, landed, region, failure, lines, refusal } };
    if (seat) taken.push(seatedFootprintOf(input.box, seat));
  }
  return out;
}

/** The half's parts as the rule reports them: one report per part, in the inputs' order, and the bare walls they were
 * seated on, once. */
export interface PartsOnWalls {
  reports: MountToWallReport[];
  walls: WallsMesh;
}

/**
 * THE HALF'S PARTS on the built `walls` by the rule (see the header): every seat resolved on the bare walls
 * (`resolvePartSeats`; the region under `plateLowZ`, the plate's lowest vertex, its corners from `sockets`, the sockets
 * the walls stand on, `keyPlanOf`, `builtSeatWalls`), then each part checked (`checkPartsOnWalls`).
 */
export function partsOnWalls(
  walls: Manifold, inputs: readonly MountToWallInput[], frame: MountToWallFrame, plateLowZ: number,
  sockets: readonly Pick<SocketCriticalPoints3D, 'topCollar' | 'botCollar' | 'ownBand'>[],
): PartsOnWalls {
  const seatWalls = builtSeatWalls(walls, frame, plateLowZ, keyPlanOf(sockets));
  return { reports: checkPartsOnWalls(seatWalls, inputs, frame), walls: seatWalls.mesh };
}

/** Each part of `inputs` checked on `walls` (`checkPartOnWalls`), its seat resolved there first where it is not yet. */
export function checkPartsOnWalls(walls: SeatWalls, inputs: readonly MountToWallInput[], frame: MountToWallFrame): MountToWallReport[] {
  return resolvePartSeats(walls, inputs, frame).map((input) => checkPartOnWalls(walls, input, frame));
}

/**
 * The part `input` on `walls` (see `SeatWalls`) by the rule (see the header): its seat and whether its cut can be made.
 * Never throws on the part: a part that cannot be set in is a report with its reason.
 */
function checkPartOnWalls(walls: SeatWalls, input: MountToWallInput, frame: MountToWallFrame): MountToWallReport {
  const { box, hand } = input;
  const name = `${input.partName} on the ${halfName(hand)}`;
  const resolved = resolveMountSeat(walls, input, frame, []);
  const { seat, seatFloorZ } = resolved;
  const log = [`mount: ${name}`, ...resolved.log];
  // A part whose box stands taller than the cavity under the plate (the flat case), or whose box cannot be made: a
  // misfit the bar names, the part drawn all the same.
  const keepOut = input.keepOut;
  const topZ = seat && keepOut ? keepOutTopZ({ box, keepOut }, { datumZ: frame.datumZ, seat }) : null;
  const cavityMisfit = !keepOut
    ? `${name}: its box cannot be made: ${input.keepOutFailure ?? 'no box'}`
    : topZ !== null && frame.ceilingZ !== undefined && topZ > frame.ceilingZ
      ? `${name}: the cavity under the plate (${(frame.ceilingZ - frame.datumZ).toFixed(1)} mm over the baseplate) is lower than the part's box (its top ${(topZ - frame.datumZ).toFixed(1)} mm)`
      : null;
  const report = (fields: Partial<MountToWallReport>): MountToWallReport => {
    const misfit = [cavityMisfit, fields.misfit ?? null].filter(Boolean).join('; ') || null;
    return {
      id: input.id, kind: input.kind, partName: input.partName, label: input.label,
      seat, asked: input.seat, landed: resolved.landed, region: resolved.region, datumZ: frame.datumZ, seatFloorZ,
      canCut: false, sleeve: null, arms: [], openings: [], failure: null, proud: null, log, seatRefusal: resolved.refusal, ...fields, misfit,
    };
  };
  if (!seat) return report({ failure: `${name}: ${resolved.failure ?? 'no seat holds it'}` });
  const tris = wallTrisOf(walls.mesh);
  // A part posed at its landing point for want of its home is drawn there and not set in; a wall too low for its band
  // is named with its figures all the same.
  if (resolved.failure) {
    const proud = input.band ? bandProudOf(tris, input.band, mountPoseOf(seat, box, frame.datumZ), frame.datumZ) : null;
    return report({ failure: `${name}: ${resolved.failure}`, proud });
  }
  const check = checkBandOnWalls(tris, input, seat, frame.datumZ, name);
  log.push(...check.log);
  return report({ canCut: check.canCut, failure: check.failure, misfit: check.misfit, proud: check.proud, openings: check.openings });
}
