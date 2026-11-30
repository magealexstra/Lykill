/**
 * mountToWall.pcbSeat.ts -- A PCB PART AS AN INSTANCE OF THE BOARD'S LIST, standing at its seat on a PCB board's PCB
 * (`isPcbPartOption`: a part soldered on the PCB, with no mount, and no MCU, which stands on its own stand, `pcbMcuSeatOf`). The picker adds,
 * swaps and removes it as any part; a click selects it, the keys' controls move it (`mountToWall.move.ts`) and Delete
 * takes it out.
 *
 * ONE RULE FOR EVERY BOARD FILE: THE FILE'S RECORD IS THE SEAT, as the controller's is its bay. Each PCB part of the
 * list on a half, in the list's order, stands on that half's first peripheral record whose `pcbPart` names its folder
 * and no earlier instance took. The instance's own seat (a pose, written by a move; the file holds it as the `seat` of
 * the instance's record in `parts` once a Save wrote it, and the project's seat stands over the file's: `movedSeatOf`)
 * stands over the peripheral record; with neither, the part stands at the middle of the half's PCB outline (`geometry.contours`; the
 * half's origin with none), to be moved by hand. An instance removed leaves its record empty; one added takes the first
 * record free.
 *
 * STANDING ON A FOOTPRINT (`footprintSeatOf`): a record's place and turn are its KiCad footprint's origin and rotation,
 * which say nothing of where a part's model stands, so a part on a record stands on the record's FOOTPRINT, read from
 * the footprint as it lies on the half (`geometry.footprintPlans`, from the njosn) and the half's outline, the same for
 * every board and every footprint library. Its pin 1 (its file's `pin1Mm`) stands on the footprint's pad "1" where the
 * file names one, the footprint has one alone, and the footprint is drawn for the face the part is on (its pins then
 * go into its holes); else its plan box's middle stands on the footprint box's middle. It faces along one of
 * the footprint's own four directions (its rotation and its quarter turns), the one that scores least: how far that
 * side of the footprint's box stands in from the outline along it (from the box's middle to the outline's nearest
 * crossing, less the box's reach that way: negative past the outline, and a direction that meets no outline, the box
 * standing off the board that way, is taken outright), plus how far the part's plan, turned to face it, is from the
 * box's size along and across it. A connector's mouth meets the board's edge; the size reads which of the box's axes
 * the part lies along where the box stands in a corner of the outline. A footprint on the back face is read as it
 * lies in plan, and a mirrored half from its mirrored box and outline, so the facing mirrors with them. On a board with
 * no footprint plans (no njosn) the part stands at the record's place and turn, its model frame's origin there.
 *
 * ON A MARK THE USER MADE (`LykillBoard.userMarks`, its plan's `members`): the part stands by ITS PINS MATCHED TO THE
 * MEMBERS. Its pins and pegs (its file's `pinsMm` and `pegsMm`, at its PCB face), as it stands, are set on the members
 * by the rigid motion in plan that brings the most of them within reach of a member (`pinFitOf`, `njosnMarks.ts`), so
 * the members' pattern gives its turn; a pattern the same turned half a turn takes it the other way with the mark's
 * flip. A pin that reaches no member is the bar's line, and the part stands all the same (`PcbPartSeat.misses`). A part
 * with fewer than two pins, or none of whose pairs match the members, stands as on a footprint, on the box of the
 * members turned along their pattern, with that line.
 *
 * SET ASIDE: a footprint the user set unused on a half (`LykillMarkRecord.use` `unused`) gives its record to no part without
 * a footprint of its own.
 *
 * ON A FOOTPRINT: an instance that names one (`footprint`, given through the picker with the footprint's zone
 * selected) stands on that footprint on each half it goes to, as STANDING ON A FOOTPRINT sets it (its record a
 * peripheral record, else a controller bay; on a mark the user made, as that paragraph sets it). That is its base: the
 * footprint's place and turn. ITS ADJUSTMENT is the seat it holds (`movedSeatOf`: the project's over the file's
 * record's), a pose the keys' controls write (`partCategoryOf` 'pcb') and the header's Save writes on its record; the
 * part stands at that seat when it holds one, the base's own pose replaced. Its record is its own; no instance without a
 * footprint takes it. A footprint the half has no record for is the bar's line, and the part is drawn and cut nowhere
 * there.
 *
 * THE SEAT is a pose of the part's PCB frame (`pcbPartBoxOf`: x and y in plan, z up from the part's own PCB face) on
 * the PCB, in the half's frame: `x`, `y` the frame's origin, `yawDeg` its turn about the vertical (a record's
 * `rotationDeg`); its `z`, pitch and roll are 0, as it stands on the PCB.
 *
 * TOP OR BOTTOM (the instance's `mount`, the MCU's choice): on the top, the part's PCB face on the PCB's top face; on
 * the bottom, on the PCB's underside, turned over through the PCB (its pins up through the board) about the axis its
 * first port lies along, as the MCU turns about the length its USB end lies along (with no port, its y), so its port
 * still faces where it faced. FACE (`components`, the desk's way, as the MCU's): a double-faced part turned over on its
 * own seat, its top on the face; a single-faced part takes its declared stance alone (`stanceOf`).
 *
 * MIRRORED, ONE RULE FOR EVERY PCB PART: on the right half of a split board the part stands as the left's MIRROR TWIN,
 * facing toward it. Its seat is held as every right seat is, the left's mirrored (x and yaw negated: a `both` seat, the
 * file's right record, the outline's middle), and the part, which is not mirrored, is set in that seat turned so its
 * facing axis (the one it turns over about: its first port's, else its measured mouth's, `portFacts.axis`) mirrors: its PCB frame mirrored across that axis's line
 * through its box's middle, then across its own x (`pcbTwinOf`). A part facing along its x turns a half turn; one facing
 * along its y stays as it is. A move reads and writes the seat alone, so the rule holds through every move.
 *
 * THE MCU ON A PCB BOARD (`pcbMcuSeatOf`): an MCU of the list stands where `mcuBayPoseOf` puts it (its stand, and on a
 * stand that is no bay of the file the seat the project or the file holds on it), its MCU frame (its board's underside
 * middle) lifted off the face its mount names by its own lift and turned over about its y where its components point
 * down. Its seat is that frame's origin in plan and its yaw; the node draws it, the gizmo stands on it and a move
 * writes it from the same answer.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { pcbThicknessMmFor, type LykillBoard, type LykillPartPlanSeat } from '@/types/lykillBoard';
import type { SwitchType } from '@/types/keyboardTypes';
import { PERIPHERAL_CATALOG } from '@/data/peripheralCatalog';
import { isPcbPartOption, partOnHalf, partOptionOf, stanceOf } from '@/data/wallPartKinds';
import type { WallPartOption } from '@/data/wallParts';
import { resolveRenderedPcbDatum } from '../enclosure/baseplateZDatums';
import { portOpeningsOf } from './mountToWall.asset';
import { boardBoxOf, boardFrameBoxOf, pcbOptionBoxOf, type DeclaredBox } from './mountToWall.box';
import { mcuBayPoseOf, partOnBody } from './mountToWall.mcuBayFit';
import type { McuOption } from '@/data/partCatalog.options';
import type { PartBoxMm } from '@/data/peripheralCatalog.part';
import { fitOfEngine } from './mountToWall.fit';
import { hasOneBody, isWallSeat, mergedPartSeats, PCB_SEAT_ENGINE, seatForHalf, type ProjectPartSeats } from './mountToWall.seat';
import { pinFitOf } from '@/data/njosnMarks';
import { wrappedDeg } from '@/data/wrappedDeg';
import type { MountHand, MountOpening } from './mountToWall.types';
import type { PartInstance } from '@/types/keyboardTypes.partSeat';
import { outlineMiddleOf, rayToOutlineMm } from './mountToWall.outline';
import type { LykillSide } from '@/types/lykillBoard.side';

/** How a PCB part stands on its seat: the PCB face it is against (z in the half's frame), whether that is the
 * underside, whether it is turned over and about which axis of its PCB frame (0: x, 1: y), its height over its
 * own PCB face, mm, and on the right half of a split board its box's middle across that axis (the line it is mirrored
 * across, see the header, MIRRORED); `null` elsewhere. */
export interface PcbPartStance {
  faceZ: number;
  back: boolean;
  turned: boolean;
  turnAxis: 0 | 1;
  heightMm: number;
  twinMiddleMm: number | null;
}

/** A PCB part's box and ports, made: the outline in its PCB frame with its clearance (`pcbPartBoxOf`, the instance's
 * own clearance where its `fit` moves it), the model into that frame, its ports in that frame, and the way its mouth
 * faces there (`facing`). */
interface PcbPartMade {
  box: DeclaredBox;
  toPcb: THREE.Matrix4;
  openings: MountOpening[];
  /** The way the part faces in its PCB frame: its first port's axis; with no port declared, its measured mouth's
   * (`portFacts.axis`: the PJ-320A's); `null` with neither. */
  facing: V3 | null;
  /** The corner radius of its run's section (`portFacts.cornerMm`, its folder's declaration); `null` with no measured
   * mouth. */
  runCornerMm: number | null;
  /** Its pin 1 in its PCB frame (its file's `pin1Mm`, the variant's where it gives one); `null` where it names none. */
  pin1: V3 | null;
  /** Its pins and pegs in its PCB frame, at its PCB face, each with what the bar calls it ("pin 2", "peg 1"). */
  pins: { name: string; at: V3 }[];
}

/** A PCB part of the list where it stands on a half (see the header). */
export interface PcbPartSeat {
  part: PartInstance;
  option: WallPartOption;
  /** What the bar and the log call it: the record's id where it stands on one, else the instance's, with the part's
   * name. */
  name: string;
  /** The njosn id of the footprint it stands on: its instance's own, else the record's it took while no seat of the
   * project moves it off; `null` with none. */
  footprint: string | null;
  seat: LykillPartPlanSeat;
  stance: PcbPartStance;
  /** Its box and ports, or why they cannot be made (the bar's line): the part is then drawn and cut nowhere. */
  made: PcbPartMade | { failure: string };
  /** The bar's lines that do not stop the part: on a mark the user made, a pin that reaches no member. */
  misses: string[];
}

type V3 = [number, number, number];

const xyOf = ([x, y]: [number, number]): { x: number; y: number } => ({ x, y });
/** `v`, a direction, through the linear map `m`. */
const dirThrough = (v: V3, m: THREE.Matrix4): V3 =>
  new THREE.Vector3(...v).transformDirection(m).toArray().map((n) => Math.round(n * 1e9) / 1e9) as V3;

/** `o` through the linear map `m` (a point for the face, a direction for the axes). */
export function openingThrough(o: MountOpening, m: THREE.Matrix4): MountOpening {
  const point = (v: V3): V3 => new THREE.Vector3(...v).applyMatrix4(m).toArray() as V3;
  return { ...o, faceCentreMm: point(o.faceCentreMm), axis: dirThrough(o.axis, m), widthAxis: dirThrough(o.widthAxis, m) };
}

/** The ports of a part's file in its model frame (`variant`'s where it names one), or the bar's line where they are
 * not whole. */
export function portsOf(folder: string, variant: string | undefined): { openings: MountOpening[] } | { failure: string } {
  try {
    return { openings: portOpeningsOf(PERIPHERAL_CATALOG[folder]?.dimensions, variant, `${folder}/dimensions.json`) };
  } catch (err) {
    return { failure: err instanceof Error ? err.message : String(err) };
  }
}

/** The box and ports of `option` (in its PCB frame; a variant's own box), the instance's own clearance from
 * `part.fit`; else the bar's line, naming `name`. */
function madeOf(folder: string, option: WallPartOption, part: PartInstance, hand: MountHand, name: string): PcbPartMade | { failure: string } {
  const declared = pcbOptionBoxOf(option, fitOfEngine(part.fit, hand, PCB_SEAT_ENGINE));
  if ('missing' in declared) return { failure: `${name}: its box cannot be made: ${declared.missing}` };
  const ports = portsOf(folder, undefined);
  if ('failure' in ports) return { failure: `${name}: its ports cannot be read: ${ports.failure}` };
  const openings = ports.openings.map((o) => openingThrough(o, declared.toPcb));
  const mouth = openings.length === 0 ? mouthAxisOf(folder) : null;
  const runCornerMm = mouth ? mouthCornerOf(folder) : null;
  if (mouth && runCornerMm === null) return { failure: `${name}: ${folder}/dimensions.json declares no portFacts.cornerMm` };
  const facing = openings[0]?.axis ?? (mouth ? dirThrough(mouth, declared.toPcb) : null);
  const pin1 = pin1Of(folder, option.group ? option.value : undefined);
  const pins = pinsOf(folder).map(({ name, at }) => ({ name, at: new THREE.Vector3(...at).applyMatrix4(declared.toPcb).toArray() as V3 }));
  return { box: declared.box, toPcb: declared.toPcb, openings, facing, runCornerMm, pin1: pin1 ? (new THREE.Vector3(...pin1).applyMatrix4(declared.toPcb).toArray() as V3) : null, pins };
}

/** A pair of finite numbers. */
const isPlace = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length >= 2 && typeof v[0] === 'number' && Number.isFinite(v[0]) && typeof v[1] === 'number' && Number.isFinite(v[1]);

/** A part's pins and pegs in its model frame, at its PCB face (its file's `pcbFaceMm`, else 0): its `pinsMm`, then its
 * `pegsMm.centresMm`, named in that order; none where its file gives none. */
function pinsOf(folder: string): { name: string; at: V3 }[] {
  const dims = PERIPHERAL_CATALOG[folder]?.dimensions;
  const face = dims?.pcbFaceMm;
  const z = typeof face === 'number' && Number.isFinite(face) ? face : 0;
  const listed = dims?.pinsMm;
  const pins = Array.isArray(listed) ? listed.filter(isPlace) : [];
  const pegs = dims?.pegsMm;
  const centres: unknown = typeof pegs === 'object' && pegs !== null ? (pegs as { centresMm?: unknown }).centresMm : undefined;
  const pegPlaces = Array.isArray(centres) ? centres.filter(isPlace) : [];
  return [
    ...pins.map(([x, y], i) => ({ name: `pin ${i + 1}`, at: [x, y, z] as V3 })),
    ...pegPlaces.map(([x, y], i) => ({ name: `peg ${i + 1}`, at: [x, y, z] as V3 })),
  ];
}

/** A part's pin 1 in its model frame: its folder's `pin1Mm`, `variant`'s own where it gives one; `null` with none. */
function pin1Of(folder: string, variant: string | undefined): V3 | null {
  const dims = PERIPHERAL_CATALOG[folder]?.dimensions;
  const own = variant !== undefined ? (dims?.variants as Record<string, { pin1Mm?: unknown } | undefined> | undefined)?.[variant]?.pin1Mm : undefined;
  const pin = own ?? dims?.pin1Mm;
  return Array.isArray(pin) && pin.length === 3 && pin.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (pin as V3) : null;
}

/** The way a part's measured mouth faces in its model frame (its folder's `portFacts.axis`), for a part that declares
 * no port; `null` where it measured none. */
function mouthAxisOf(folder: string): V3 | null {
  const facts = PERIPHERAL_CATALOG[folder]?.dimensions?.portFacts;
  const axis = typeof facts === 'object' && facts !== null ? (facts as { axis?: unknown }).axis : undefined;
  return Array.isArray(axis) && axis.length === 3 && axis.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (axis as V3) : null;
}

/** The corner radius of the run of a part's measured mouth (its folder's `portFacts.cornerMm`); `null` where it declares none. */
function mouthCornerOf(folder: string): number | null {
  const facts = PERIPHERAL_CATALOG[folder]?.dimensions?.portFacts;
  const corner = typeof facts === 'object' && facts !== null ? (facts as { cornerMm?: unknown }).cornerMm : undefined;
  return typeof corner === 'number' && Number.isFinite(corner) && corner >= 0 ? corner : null;
}

/** The axis of its PCB frame a part turns over about: the one it faces along most (x or y, `PcbPartMade.facing`); y
 * with none. */
const turnAxisOf = (made: PcbPartMade | { failure: string }): 0 | 1 => {
  const a = 'failure' in made ? null : made.facing;
  return a && Math.abs(a[0]) > Math.abs(a[1]) ? 0 : 1;
};

/**
 * THE PCB PARTS of `parts` on `side`'s half of `board`, each at its seat (see the header): its footprint's record, else
 * the project's (`project`) over the file's record, else the outline's middle; on the PCB face its `mount` names, at the datum the PCB is drawn at
 * for `switchType`. A part on the other half alone is left out; so is every part that is no PCB part.
 */
export function pcbPartSeatsOf(
  board: LykillBoard, side: 'left' | 'right', parts: readonly PartInstance[], project: ProjectPartSeats, switchType: SwitchType,
): PcbPartSeat[] {
  const bodies = board.topology.bodies;
  const body = bodies.includes(side) ? side : 'center';
  const hand: MountHand = bodies.includes('left') && bodies.includes('right') ? side : 'center';
  const datum = resolveRenderedPcbDatum(switchType, pcbThicknessMmFor(board, body as LykillSide));
  // The records the parts on a footprint stand on are theirs: no part without one takes them.
  const taken = new Set(parts.flatMap((part) => {
    const record = part.footprint && partOnHalf(part, body) ? footprintRecordOf(board, body, part.footprint) : null;
    return record ? [record.id] : [];
  }));
  return parts.flatMap((part): PcbPartSeat[] => {
    const option = partOptionOf(part);
    const folder = option?.partFolder;
    if (!option || !folder || !isPcbPartOption(part.kind, option) || !partOnHalf(part, body)) return [];
    const partName = PERIPHERAL_CATALOG[folder]?.name ?? folder;
    const moved = movedSeatOf(board, part, project, hand);
    if (part.footprint) {
      const record = footprintRecordOf(board, body, part.footprint);
      const name = `${record?.id ?? part.id} (${partName}) on the PCB`;
      const made = record ? madeOf(folder, option, part, hand, name)
        : { failure: `${name}: its footprint ${part.footprint} has no record on the ${body} half` };
      const stance = pcbStanceOf(part, option, made, datum, hand);
      const onMembers = record ? memberSeatOf(board, body, part.footprint, made, stance, name) : null;
      const base = onMembers?.seat ?? (record ? footprintSeatOf(board, body, part.footprint, record, made, stance) : { x: 0, y: 0, z: 0, yawDeg: 0 });
      const seat: LykillPartPlanSeat = moved ? { x: moved.x, y: moved.y, z: 0, yawDeg: moved.yawDeg } : base;
      return [{ part, option, name, footprint: part.footprint, seat, stance, made, misses: onMembers?.misses ?? [] }];
    }
    const unused = new Set((board.marks ?? []).filter((m) => m.side === body && m.use === 'unused').map((m) => m.njosn));
    const record = board.peripherals.find((r) => r.side === body && r.pcbPart === folder && !taken.has(r.id) && !(r.njosn && unused.has(r.njosn))) ?? null;
    if (record) taken.add(record.id);
    const name = `${record?.id ?? part.id} (${partName}) on the PCB`;
    const made = madeOf(folder, option, part, hand, name);
    const stance = pcbStanceOf(part, option, made, datum, hand);
    const seat: LykillPartPlanSeat = moved ? { x: moved.x, y: moved.y, z: 0, yawDeg: moved.yawDeg }
      : record ? footprintSeatOf(board, body, record.njosn, record, made, stance)
        : { ...xyOf(outlineMiddleOf(board, body)), z: 0, yawDeg: 0 };
    const footprint = !moved && record?.njosn ? record.njosn : null;
    return [{ part, option, name, footprint, seat, stance, made, misses: [] }];
  });
}

/** The plan seat set for `part` on `hand`'s half: the project's seat (`project`, the flat engine's, a PCB board having no
 * other) over the file's record's (`mergedPartSeats`), as that half reads it (`seatForHalf`); `null` where neither
 * holds one, or the seat is a wall's. */
function movedSeatOf(board: LykillBoard, part: PartInstance, project: ProjectPartSeats, hand: MountHand): LykillPartPlanSeat | null {
  const own = seatForHalf(mergedPartSeats(board.parts?.find((record) => record.id === part.id)?.seat?.[PCB_SEAT_ENGINE], project?.[part.id]), hand, hasOneBody(board.topology.bodies));
  return own && !isWallSeat(own) ? own : null;
}

/** The half extents of a footprint's box along its own axes (x and y turned by `rotationDeg`): of the rectangle so
 * turned whose bounds in plan are the box; near an eighth turn, where the two cannot be told apart, a square's. */
function ownHalvesOf(box: readonly [number, number, number, number], rotationDeg: number): [number, number] {
  const [w, h] = [(box[2] - box[0]) / 2, (box[3] - box[1]) / 2];
  const turn = THREE.MathUtils.degToRad(rotationDeg);
  const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const d = c * c - s * s;
  if (Math.abs(d) < 0.1) return [(w + h) / 2 / (c + s), (w + h) / 2 / (c + s)];
  return [Math.max(0, (w * c - h * s) / d), Math.max(0, (h * c - w * s) / d)];
}

/** `v` turned by `deg` about the vertical. */
const turnedBy = (v: readonly [number, number], deg: number): [number, number] => {
  const t = THREE.MathUtils.degToRad(deg);
  return [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];
};

/**
 * THE SEAT of a part on `record`, standing as `stance` says, on its footprint `footprint` of `body`'s half (see the
 * header, STANDING ON A FOOTPRINT): its pin 1 on the footprint's, else its plan box's middle on the footprint box's
 * middle, facing the footprint's way.
 * With no facing (no port and no measured mouth) it keeps the footprint's turn; with no footprint box, or no box made,
 * it stands at the record's place and turn.
 */
function footprintSeatOf(
  board: LykillBoard, body: string, footprint: string | undefined, record: { x: number; y: number; rotationDeg: number },
  made: PcbPartMade | { failure: string }, stance: PcbPartStance,
): LykillPartPlanSeat {
  const fp = footprint ? board.geometry.footprintPlans?.[body as LykillSide]?.[footprint] : undefined;
  if (!fp || 'failure' in made) return { x: record.x, y: record.y, z: 0, yawDeg: record.rotationDeg };
  const set = pcbStanceTurnOf(stance);
  const o = made.box.outline;
  const facing = made.facing ? new THREE.Vector3(...made.facing).transformDirection(set) : null;
  const [x0, y0, x1, y1] = fp.box;
  const centre: [number, number] = [(x0 + x1) / 2, (y0 + y1) / 2];
  // What of the part stands on what of the footprint: pin 1 on pad 1, else box middle on box middle.
  const pinned = made.pin1 && fp.pin1 && fp.face === (stance.back ? 'back' : 'front') ? { part: made.pin1, footprint: fp.pin1 } : null;
  const middle: V3 = [(o.min[0] + o.max[0]) / 2, (o.min[1] + o.max[1]) / 2, 0];
  const anchor = new THREE.Vector3(...(pinned?.part ?? middle)).applyMatrix4(set);
  const target = pinned?.footprint ?? centre;
  let yawDeg = fp.rotationDeg;
  if (facing && Math.hypot(facing.x, facing.y) > 1e-6) {
    const halves = ownHalvesOf(fp.box, fp.rotationDeg);
    const loop = board.geometry.contours?.[body as LykillSide] ?? [];
    // The part's plan along and across the way it faces (its turn axis), to read against the box's size.
    const along = stance.turnAxis;
    const [lengthMm, widthMm] = [o.max[along] - o.min[along], o.max[1 - along] - o.min[1 - along]];
    const scored = [0, 1, 2, 3].map((k) => {
      const deg = fp.rotationDeg + 90 * k;
      const d = turnedBy([1, 0], deg);
      const reach = halves[k % 2];
      const hit = loop.length >= 3 ? rayToOutlineMm(centre, d, loop) : null;
      const inMm = hit === null ? -Infinity : hit - reach;
      const sizeMm = Math.abs(lengthMm - 2 * reach) + Math.abs(widthMm - 2 * halves[(k + 1) % 2]);
      return { deg, score: inMm + sizeMm };
    });
    const best = scored.reduce((a, b) => (b.score < a.score ? b : a));
    yawDeg = best.deg - THREE.MathUtils.radToDeg(Math.atan2(facing.y, facing.x));
  }
  const [ax, ay] = turnedBy([anchor.x, anchor.y], yawDeg);
  const round = (n: number): number => Math.round(n * 1e6) / 1e6;
  return { x: round(target[0] - ax), y: round(target[1] - ay), z: 0, yawDeg: round(wrappedDeg(yawDeg)) };
}

/**
 * THE SEAT of a part on a mark the user made, `footprint` of `body`'s half, standing as `stance` says (see the header,
 * ON A MARK THE USER MADE): its pins as it stands fitted to the members, and a line for each pin that reaches none. A
 * part that cannot be fitted has no seat here, the line saying so: it stands as on a footprint. `null` off such a mark,
 * and for a part whose box cannot be made.
 */
function memberSeatOf(
  board: LykillBoard, body: string, footprint: string, made: PcbPartMade | { failure: string }, stance: PcbPartStance, name: string,
): { seat: LykillPartPlanSeat | null; misses: string[] } | null {
  const fp = board.geometry.footprintPlans?.[body as LykillSide]?.[footprint];
  if (!fp?.members || 'failure' in made) return null;
  const set = pcbStanceTurnOf(stance);
  const pins = made.pins.map(({ at }): [number, number] => {
    const v = new THREE.Vector3(...at).applyMatrix4(set);
    return [v.x, v.y];
  });
  const fit = pinFitOf(pins, fp.members, fp.flip === true);
  if (!fit) {
    const why = made.pins.length < 2 ? 'its file gives fewer than two pins' : 'no two of its pins match two of the members';
    return { seat: null, misses: [`${name}: ${why} of mark ${footprint}, so it stands on the members' box`] };
  }
  const misses = made.pins.flatMap(({ name: pin }, i) => (fit.reached[i] ? [] : [`${name}: its ${pin} reaches no member of mark ${footprint}`]));
  return { seat: { x: fit.x, y: fit.y, z: 0, yawDeg: fit.yawDeg }, misses };
}

/** The record of `body`'s half on the footprint `footprint` (its njosn id): a peripheral record's, else a controller
 * bay's (whose id is its footprint's), else the footprint's own plan from the njosn (`geometry.footprintPlans`: its
 * box's middle and its turn), so a footprint the file holds no record on can still take a part; `null` where the half
 * has none of the three. */
export function footprintRecordOf(board: LykillBoard, body: string, footprint: string): { id: string; x: number; y: number; rotationDeg: number } | null {
  const record = board.peripherals.find((r) => r.side === body && r.njosn === footprint);
  if (record) return record;
  const bay = (board.geometry.mcus ?? []).find((m) => m.side === body && m.njosn === footprint);
  if (bay) return { id: footprint, x: bay.x, y: bay.y, rotationDeg: bay.rotationDeg };
  const plan = board.geometry.footprintPlans?.[body as LykillSide]?.[footprint];
  return plan ? { id: footprint, x: (plan.box[0] + plan.box[2]) / 2, y: (plan.box[1] + plan.box[3]) / 2, rotationDeg: plan.rotationDeg } : null;
}

/** How `part` stands on its seat (`PcbPartStance`), on the PCB face its `mount` names at `datum`, on `hand`'s half. */
function pcbStanceOf(
  part: PartInstance, option: WallPartOption, made: PcbPartMade | { failure: string }, datum: { topZ: number; undersideZ: number }, hand: MountHand,
): PcbPartStance {
  const back = part.mount === 'bottom';
  const turnAxis = turnAxisOf(made);
  // The other plan axis: the right half's twin is mirrored across the facing axis's line through the box's middle.
  const across = turnAxis === 0 ? 1 : 0;
  return {
    faceZ: back ? datum.undersideZ : datum.topZ,
    back,
    turned: stanceOf(option, part.mount, part.components) === 'down',
    turnAxis,
    heightMm: 'failure' in made ? 0 : made.box.outline.max[2],
    twinMiddleMm: hand === 'right' && !('failure' in made) ? (made.box.outline.min[across] + made.box.outline.max[across]) / 2 : null,
  };
}

/** How far a part's PCB frame is lifted off its face as it stands: turned over on the top, by its height (its top on
 * the face); not turned on the underside, down by its height (its top against it); else not at all. */
export const pcbStanceLiftMm = (stance: PcbPartStance): number =>
  (stance.back === stance.turned ? 0 : stance.back ? -stance.heightMm : stance.heightMm);

/** THE TWIN of `stance` in the part's PCB frame (see the header, MIRRORED): mirrored across its facing axis's line
 * through its box's middle, then across its own x. Facing along x, a half turn about the vertical through
 * (0, middle); along y, a shift of twice the middle along x. The identity off a split board's right half. */
function pcbTwinOf(stance: PcbPartStance): THREE.Matrix4 {
  const c = stance.twinMiddleMm;
  if (c === null) return new THREE.Matrix4();
  return stance.turnAxis === 0
    ? new THREE.Matrix4().makeScale(-1, -1, 1).setPosition(0, 2 * c, 0)
    : new THREE.Matrix4().makeTranslation(-2 * c, 0, 0);
}

/** How `stance` sets the part in its PCB frame as it stands: its twin (`pcbTwinOf`), then its turn over (a half turn
 * about its turn axis); the identity where it is neither. Every axis kept or negated, with a shift. */
export function pcbStanceTurnOf(stance: PcbPartStance): THREE.Matrix4 {
  const turn = !stance.turned ? new THREE.Matrix4()
    : stance.turnAxis === 0 ? new THREE.Matrix4().makeScale(1, -1, -1) : new THREE.Matrix4().makeScale(-1, 1, -1);
  return turn.multiply(pcbTwinOf(stance));
}

/** THE POSE of a PCB part on `seat` standing as `stance` says: its PCB frame into the half's frame (see the header). */
export function pcbSeatPoseOf(seat: LykillPartPlanSeat, stance: PcbPartStance): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(seat.yawDeg))
    .setPosition(seat.x, seat.y, stance.faceZ + pcbStanceLiftMm(stance))
    .multiply(pcbStanceTurnOf(stance));
}

/** An MCU of the list where it stands on a PCB board's half (see the header, THE MCU ON A PCB BOARD). */
export interface PcbMcuSeat {
  option: McuOption;
  /** Its MCU frame's origin in plan and its yaw: what a move reads and writes. */
  seat: LykillPartPlanSeat;
  /** The face it is against, and whether it is turned over (about its y). */
  stance: PcbPartStance;
  /** Its board's box with its clearances in its MCU frame; `null` where its file lacks the figures. */
  box: PartBoxMm | null;
  /** Its board's bare outline in its MCU frame, no clearance (what a selection shows, as a PCB part's); `null` where its
   * file lacks the figures. */
  outline: PartBoxMm | null;
  /** Its MCU frame into the half's frame, as it is drawn. */
  pose: THREE.Matrix4;
}

/** The MCU `part` where it stands on `side`'s half of the PCB board `board`, at the seats `project` holds (the flat
 * engine's); `null` for any other part, an MCU not on the half, and one that stands nowhere (`mcuBayPoseOf`). */
export function pcbMcuSeatOf(
  board: LykillBoard, side: 'left' | 'right', part: PartInstance, project: ProjectPartSeats, switchType: SwitchType,
): PcbMcuSeat | null {
  const body = board.topology.bodies.includes(side) ? side : 'center';
  if (part.kind !== 'mcu' || !partOnBody(board, 'mcu', part, body)) return null;
  const at = mcuBayPoseOf(board, body, part.type, part, project);
  if (!at) return null;
  const datum = resolveRenderedPcbDatum(switchType, pcbThicknessMmFor(board, body));
  const declared = boardFrameBoxOf(at.option, fitOfEngine(part.fit, body, PCB_SEAT_ENGINE));
  const box = 'box' in declared ? boardBoxOf(declared.box) : null;
  const stance: PcbPartStance = {
    faceZ: at.back ? datum.undersideZ : datum.topZ, back: at.back, turned: at.turned, turnAxis: 1,
    heightMm: 'box' in declared ? declared.box.outline.max[2] : 0, twinMiddleMm: null,
  };
  const pose = new THREE.Matrix4().makeRotationZ(at.rotationRad)
    .setPosition(at.x, at.y, at.back ? datum.undersideZ - at.liftMm : datum.topZ + at.liftMm)
    .multiply(pcbStanceTurnOf(stance));
  const outline = 'box' in declared ? { min: declared.box.outline.min, max: declared.box.outline.max } : null;
  return { option: at.option, seat: { x: at.x, y: at.y, z: 0, yawDeg: THREE.MathUtils.radToDeg(at.rotationRad) }, stance, box, outline, pose };
}
