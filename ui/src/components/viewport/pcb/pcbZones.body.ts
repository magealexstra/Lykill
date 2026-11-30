/**
 * The body a footprint's zone is drawn at: the plan rectangle of the switch, controller or part that stands over the
 * footprint, in the half's frame, which is the size of that thing and no larger. The njosn's `box` (what the KiCad
 * footprint's graphics and pads cover: a hotswap socket's, a courtyard's) is never the zone's size where a body is
 * known.
 *
 * THE RULE, per kind of footprint:
 * - a key: the switch's body in plan, from its catalog folder (`switchKeepOutUnderPlate`, the one rule the keep-out
 *   under a switch reads), of the standard the key holds (its record's `part`, else the project's switch); a rotary part
 *   in the key's place, its model's bounds in plan; centred on the footprint's origin, where the switch stands;
 * - a controller: the MCU's own outline in plan (`boardFrameBoxOf`, the box its faceplate cut starts from, with no
 *   clearance) at the pose it stands at (`mcuBayPoseOf`, at the project's seat over the file's, so it follows each
 *   move): the project's MCU on the footprint, else the one the bay's
 *   hint names;
 * - a part: the outline of the part of the project's list standing on the footprint (`pcbPartSeatsOf`, its plan outline
 *   with no clearance) at its seat as it stands, the right half's twin and a turned-over part included.
 * A footprint with no such body (a hole, an unclassified footprint, a connector or a controller nothing stands on) has
 * no known size but its own, and the zone is its `box`. No margin and no inflation is added to any of them.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { LykillBoard } from '@/types/lykillBoard';
import type { LykillNjosn } from '@/types/lykillNjosn';
import type { SwitchType } from '@/types/keyboardTypes';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { mcuBayPoseOf, mcuOfHint, mcuStandOf, partOnBody } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { KEY_ROTARY_PARTS } from '@/data/partCatalog';
import { switchKeepOutUnderPlate } from '@/data/switchGeometry';
import { isRotaryFamily } from '../keyModels/keyModels.rotaryParts';
import { isSwitchFamily } from '../keyModels/keyModels.keyPart';
import { boardFrameBoxOf } from '../mountToWall/mountToWall.box';
import { fitOfEngine } from '../mountToWall/mountToWall.fit';
import { PCB_SEAT_ENGINE, type ProjectPartSeats } from '../mountToWall/mountToWall.seat';
import { pcbPartSeatsOf, pcbSeatPoseOf } from '../mountToWall/mountToWall.pcbSeat';
import type { LykillSide } from '@/types/lykillBoard.side';

/** A body's plan rectangle in the half's frame: its middle, its size along its own x and y, and its turn about up, degrees. */
export interface PcbBody {
  x: number;
  y: number;
  width: number;
  height: number;
  turnDeg: number;
}

/** What a body is read against: the board's njosn, its file, the half the zones are made for, the project's parts, its
 * seats of the board's parts (the flat engine's, which a PCB board's parts stand at) and its switch. */
export interface PcbBodyContext {
  njosn: LykillNjosn;
  board: LykillBoard;
  body: LykillSide;
  parts: readonly PartInstance[];
  seats: ProjectPartSeats;
  switchType: SwitchType;
}

/** A plan box (min x, min y, max x, max y) as its middle and its size. */
function rectOf(minX: number, minY: number, maxX: number, maxY: number): { cx: number; cy: number; width: number; height: number } {
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, width: maxX - minX, height: maxY - minY };
}

/** The body of a key footprint (see the header): centred on the footprint's origin, turned with it, in the half's frame. */
function keyBodyOf(ctx: PcbBodyContext, fp: LykillNjosn['footprints'][number]): PcbBody {
  const mirrored = ctx.body !== ctx.njosn.side;
  const held = ctx.board.switches.find((s) => s.side === ctx.body && s.njosn === fp.id)?.part;
  let own: ReturnType<typeof rectOf>;
  if (isRotaryFamily(held)) {
    const { min, max } = KEY_ROTARY_PARTS[held].modelBoundsMm;
    own = rectOf(min[0], min[1], max[0], max[1]);
  } else {
    const switchBody = switchKeepOutUnderPlate(isSwitchFamily(held) ? held : ctx.switchType);
    own = { cx: 0, cy: 0, width: switchBody.widthXMm, height: switchBody.lengthYMm };
  }
  const turn = (fp.rotationDeg * Math.PI) / 180;
  const x = fp.x + Math.cos(turn) * own.cx - Math.sin(turn) * own.cy;
  const y = fp.y + Math.sin(turn) * own.cx + Math.cos(turn) * own.cy;
  return { x: mirrored ? -x || 0 : x, y, width: own.width, height: own.height, turnDeg: mirrored ? -fp.rotationDeg || 0 : fp.rotationDeg };
}

/** The body of a controller footprint (see the header); null where no MCU stands on its bay or none fits it. */
function controllerBodyOf(ctx: PcbBodyContext, fp: LykillNjosn['footprints'][number]): PcbBody | null {
  const { board, body, parts, seats } = ctx;
  const onBay = parts.find((p) => p.kind === 'mcu' && mcuStandOf(board, body, p.footprint)?.njosn === fp.id && partOnBody(board, 'mcu', p, body));
  const record = (board.geometry.mcus ?? []).find((m) => m.side === body && m.njosn === fp.id);
  const named = onBay ? undefined : mcuOfHint(record?.hint);
  const type = onBay ? onBay.type : named?.value;
  const pose = type ? mcuBayPoseOf(board, body, type, onBay ?? { halves: null, mount: null, components: null, footprint: fp.id }, seats) : null;
  if (!pose) return null;
  const declared = boardFrameBoxOf(pose.option, fitOfEngine(onBay?.fit, body, PCB_SEAT_ENGINE));
  if ('missing' in declared) return null;
  const { min, max } = declared.box.outline;
  const own = rectOf(min[0], min[1], max[0], max[1]);
  const cx = pose.turned ? -own.cx : own.cx;
  const x = pose.x + Math.cos(pose.rotationRad) * cx - Math.sin(pose.rotationRad) * own.cy;
  const y = pose.y + Math.sin(pose.rotationRad) * cx + Math.cos(pose.rotationRad) * own.cy;
  return { x, y, width: own.width, height: own.height, turnDeg: (pose.rotationRad * 180) / Math.PI };
}

/** The body of a part footprint (see the header); null where no part of the project's list stands on it. */
function partBodyOf(ctx: PcbBodyContext, fp: LykillNjosn['footprints'][number]): PcbBody | null {
  const { board, body, parts, seats, switchType } = ctx;
  const seat = pcbPartSeatsOf(board, body === 'right' ? 'right' : 'left', parts, seats, switchType)
    .find((s) => s.footprint === fp.id && 'box' in s.made);
  if (!seat || !('box' in seat.made)) return null;
  const { min, max } = seat.made.box.outline;
  const own = rectOf(min[0], min[1], max[0], max[1]);
  const middle = new THREE.Vector3(own.cx, own.cy, 0).applyMatrix4(pcbSeatPoseOf(seat.seat, seat.stance));
  return { x: middle.x, y: middle.y, width: own.width, height: own.height, turnDeg: seat.seat.yawDeg };
}

/**
 * The body that stands over footprint `fp` of `category` (see the header), or null where the footprint's own `box` is
 * the only size there is.
 */
export function pcbBodyOf(ctx: PcbBodyContext, fp: LykillNjosn['footprints'][number], category: string): PcbBody | null {
  if (category === 'key') return keyBodyOf(ctx, fp);
  if (category === 'controller') return controllerBodyOf(ctx, fp);
  if (category === 'part') return partBodyOf(ctx, fp);
  return null;
}
