/**
 * mountToWall.mcuBayFit -- WHICH MCU A PCB BOARD'S CONTROLLER BAY TAKES, and where that MCU stands.
 *
 * A PCB board's file gives its controller as a bay: the pin rows (pins, pitch, spacing), the middle of the rows, the
 * turn that puts the USB end toward +Y, the face, and the module its footprint names (`hint`). The MCU on it is the
 * file's MCU part (`parts`, the hint read through the MCUs' footprint names, `mcuOfHint`); a hint no MCU is named for, with
 * no MCU listed, is the collisions bar's line (`bayHintLine`) and the user picks. An MCU fits the bay when its own pin holes (`pinHolesMm`
 * in its `dimensions.json`, the MCU's frame: origin the board's middle, +y toward the USB end) hold every row of the
 * bay: a column of holes with exactly the row's pins, at its pitch, the columns the bay's spacing apart. Holes the bay
 * has no row for (the RP2040-Zero's bottom row, the Pico's debug pins) are ignored. A board with no bay (its chip is
 * soldered on) lists none and takes any MCU on a footprint or mark of its half.
 *
 * WHICH STAND: a board may list several bays on a half (the ErgoDash's two, one drawn on each face). Every MCU of the
 * list stands on the footprint its instance names (`footprint`, the one the user chose through the picker), on the face
 * its `mount` names; a footprint holds one MCU per face. That footprint is a bay of the file's, else a footprint or a mark
 * the user made on the half, whose plan is the bay: the middle of the MCU's pin holes on the footprint's box middle, its rows along
 * the box's long side, its USB end toward the nearer edge of the outline, then placed by the seat the project or the
 * file holds on the instance. An MCU that names none stands on the half's first bay, where the board file puts its
 * controller, else on the outline's middle (`mcuStandOf`).
 *
 * A PCB board's encoder records are the other part it takes. A record is a socket in the faceplate at the record's
 * place and turn; a record that overlaps another (an encoder drawn where the controller bay is) is drawn on a half only
 * once the user applies an encoder to it, the same Left / Both / Right the MCU takes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillBoard, LykillGeometry, LykillPartFitsByEngine, LykillPartPlanSeat } from '@/types/lykillBoard';
import { boardFrameBoxOf } from './mountToWall.box';
import { fitOfEngine } from './mountToWall.fit';
import { hasOneBody, isWallSeat, mergedPartSeats, PCB_SEAT_ENGINE, seatForHalf, type ProjectPartSeats } from './mountToWall.seat';
import { encoderSocketOf } from '@/data/encoderRegistry';
import { MCU_OPTIONS } from '@/data/partCatalog';
import { PERIPHERAL_CATALOG } from '@/data/peripheralCatalog';
import { NO_PLACEMENT, type BoardPartKind } from '@/data/wallPartKinds';
import type { McuOption } from '@/data/partCatalog.options';
import type { RotarySocketModel } from '@/data/partCatalog.sockets';
import type { PartComponents, PartInstance, PartMount, PartPlacement } from '@/types/keyboardTypes.partSeat';
import { outlineMiddleOf, rayToOutlineMm } from './mountToWall.outline';
import type { LykillSide } from '@/types/lykillBoard.side';
import type { LykillPartFit } from '@/types/lykillBoard.partSeat';

/** How far a drilled hole may sit from the model's, mm (a PCB reads the Pro Micro's 15.24 mm row spacing as 15.22). */
const PIN_FIT_TOLERANCE_MM = 0.25;

type BoardController = NonNullable<LykillGeometry['mcus']>[number];
type ControllerBay = NonNullable<BoardController['bay']>;

/** A controller record that carries a bay. */
export type BayController = BoardController & { bay: ControllerBay };

/** A placement with the footprint the part stands on (`PartInstance.footprint`) and its instance's id, which names its seat. */
type BayPlacement = PartPlacement & { footprint?: string; id?: string };

/** Whether the board is a PCB board: its file points to an njosn. */
export const isPcbBoardFile = (board: LykillBoard | null | undefined): boolean => Boolean(board?.assets.njosnPath);

/** The controller record of `side` an MCU stands on: the bay whose njosn id is `footprint` (the instance's, the bay the
 * user chose), else the side's first bay (where the board file puts its controller); `undefined` where the file has
 * none. */
export function bayOf(board: LykillBoard | null | undefined, side: string, footprint: string | undefined): BayController | undefined {
  return (board?.geometry.mcus ?? []).find((m): m is BayController =>
    m.side === side && m.bay !== undefined && (footprint === undefined || m.njosn === footprint));
}

/** Where an MCU stands before any seat of the user's: the middle of its rows, the turn that puts its USB end
 * toward +Y, and the face of the PCB. `bay` is the file's pin rows where it stands on a bay of the file (which places it),
 * absent where it stands on a footprint, a mark or the outline's middle (which the seat moves). */
export interface McuStand {
  x: number;
  y: number;
  rotationDeg: number;
  face: 'front' | 'back' | undefined;
  /** The njosn id of the footprint or mark it stands on; absent on the outline's middle. */
  njosn: string | undefined;
  bay: ControllerBay | undefined;
}

/** The turn of an MCU on a footprint or mark plan that puts its rows along the box's long side and its USB end toward the
 * nearer edge of the half's outline (`outline`), degrees; the first of the two where the outline is not known. */
function markedTurnDeg(box: readonly [number, number, number, number], outline: readonly (readonly [number, number])[] | undefined): number {
  const [x0, y0, x1, y1] = box;
  const alongY = y1 - y0 >= x1 - x0;
  const turns = alongY ? [0, 180] : [90, 270];
  const middle: [number, number] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const reach = (deg: number): number => {
    const rad = (deg * Math.PI) / 180;
    return (outline && outline.length >= 3 ? rayToOutlineMm(middle, [-Math.sin(rad), Math.cos(rad)], outline) : null) ?? Infinity;
  };
  return reach(turns[1]) < reach(turns[0]) ? turns[1] : turns[0];
}

/**
 * Where an MCU stands on `side`'s half of a PCB board: the file's bay `footprint` names (the half's first with none, see
 * the header), else the footprint or mark `footprint` names, by its plan (`geometry.footprintPlans`), else with no
 * footprint named and no bay on the half the outline's middle. `null` off a PCB board, and where the footprint named has no
 * plan on the half.
 */
export function mcuStandOf(board: LykillBoard | null | undefined, side: string, footprint: string | undefined): McuStand | null {
  if (!board) return null;
  const bay = bayOf(board, side, footprint);
  if (bay) return { x: bay.x, y: bay.y, rotationDeg: bay.rotationDeg, face: bay.face, njosn: bay.njosn, bay: bay.bay };
  if (!isPcbBoardFile(board)) return null;
  if (footprint === undefined) {
    const [x, y] = outlineMiddleOf(board, side);
    return { x, y, rotationDeg: 0, face: undefined, njosn: undefined, bay: undefined };
  }
  const plan = board.geometry.footprintPlans?.[side as LykillSide]?.[footprint];
  if (!plan) return null;
  const [x0, y0, x1, y1] = plan.box;
  return {
    x: (x0 + x1) / 2, y: (y0 + y1) / 2, rotationDeg: markedTurnDeg(plan.box, board.geometry.contours?.[side as LykillSide]),
    face: plan.face, njosn: footprint, bay: undefined,
  };
}

/** The njosn id of the footprint the MCU `part` stands on on `side`'s half (`mcuStandOf`); `null` where it stands on none. */
export const mcuFootprintOn = (board: LykillBoard | null | undefined, side: string, part: Pick<PartInstance, 'footprint'>): string | null =>
  mcuStandOf(board, side, part.footprint)?.njosn ?? null;

/** The entry of `option`'s `dimensions.json` that holds its own figures: its variant's where it names one. */
function figuresOf(option: McuOption): Record<string, unknown> | undefined {
  const dimensions = PERIPHERAL_CATALOG[option.partFolder]?.dimensions as Record<string, unknown> | undefined;
  return option.pinHolesVariant
    ? (dimensions?.variants as Record<string, Record<string, unknown>> | undefined)?.[option.pinHolesVariant]
    : dimensions;
}

/**
 * The pin holes `option` is fitted by, mm, in its frame: the rows its `dimensions.json` types (`row_spacing_mm`,
 * `pins_per_row`, `pin_pitch_mm`) where it types them, since a castellated board's model reads its hole centres off;
 * else the holes read from its model (`pinHolesMm`); empty where it has neither. Throws, named, for rows typed with
 * no pitch.
 */
function pinHolesOf(option: McuOption): readonly (readonly [number, number])[] {
  const holder = figuresOf(option);
  const spacing = holder?.row_spacing_mm;
  const pins = holder?.pins_per_row;
  if (typeof spacing === 'number' && typeof pins === 'number') {
    const pitch = holder?.pin_pitch_mm;
    if (typeof pitch !== 'number') throw new Error(`MCU ${option.value}: its dimensions.json types row_spacing_mm and pins_per_row with no pin_pitch_mm`);
    const holes: [number, number][] = [];
    for (let i = 0; i < pins; i += 1) {
      const y = (i - (pins - 1) / 2) * pitch;
      holes.push([-spacing / 2, y], [spacing / 2, y]);
    }
    return holes;
  }
  return (holder?.pinHolesMm as [number, number][] | undefined) ?? [];
}

/**
 * How far the MCU frame's origin (its board's underside) stands off the PCB's face, mm, and the words for why. The lift
 * is the part's own: its header holds its board `headerStandoffMm` off the PCB. Its components away from the PCB: its
 * board's underside stands that standoff over the PCB. Its components toward the PCB: its board's component face stands
 * over the PCB by the larger of the standoff and its tallest component plus the box's clearance over it (`over`, the
 * instance's own where `fit` moves it), and its board's underside its board's thickness higher. The box's clearances
 * lie round this pose; they never set it. Where the figures the turned board needs are missing it stands on its
 * standoff alone (its cut names the figure).
 */
function liftOf(option: McuOption, facesPcb: boolean, fit: LykillPartFit | undefined): { liftMm: number; liftLine: string } {
  const standoff = option.headerStandoffMm;
  const onHeader = { liftMm: standoff, liftLine: `its board stands ${standoff.toFixed(2)} mm off the PCB on its header` };
  if (!facesPcb) return onHeader;
  const declared = boardFrameBoxOf(option, fit);
  const board = figuresOf(option)?.pcb_thickness_mm ?? (PERIPHERAL_CATALOG[option.partFolder]?.dimensions as Record<string, unknown> | undefined)?.pcb_thickness_mm;
  if ('missing' in declared || typeof board !== 'number') return onHeader;
  const { outline, clearance } = declared.box;
  const components = outline.max[2] - board;
  const byComponents = components + clearance.over;
  const face = Math.max(standoff, byComponents);
  const held = byComponents > standoff
    ? `held by its components (${components.toFixed(2)} mm) and the box's over (${clearance.over.toFixed(2)} mm), over its header's ${standoff.toFixed(2)} mm`
    : `held by its header (${standoff.toFixed(2)} mm), over its components (${components.toFixed(2)} mm) and the box's over (${clearance.over.toFixed(2)} mm)`;
  return { liftMm: board + face, liftLine: `its components face the PCB: its component face stands ${face.toFixed(2)} mm off it, ${held}` };
}

interface HoleColumn {
  x: number;
  ys: number[];
}

/** The holes grouped into columns along y (holes whose x agree within the tolerance), each column's y ascending. */
function columnsOf(holes: readonly (readonly [number, number])[]): HoleColumn[] {
  const columns: { xs: number[]; ys: number[] }[] = [];
  for (const [x, y] of [...holes].sort((a, b) => a[0] - b[0])) {
    const last = columns[columns.length - 1];
    if (last && Math.abs(x - last.xs[0]) <= PIN_FIT_TOLERANCE_MM) { last.xs.push(x); last.ys.push(y); } else columns.push({ xs: [x], ys: [y] });
  }
  return columns.map((c) => ({ x: c.xs.reduce((a, b) => a + b, 0) / c.xs.length, ys: c.ys.sort((a, b) => a - b) }));
}

/** Whether the column is a row of `pins` holes `pitchMm` apart, and nothing else. */
const isRow = (column: HoleColumn, row: ControllerBay['rows'][number]): boolean =>
  column.ys.length === row.pins
  && column.ys.every((y, i) => i === 0 || Math.abs(y - column.ys[i - 1] - row.pitchMm) <= PIN_FIT_TOLERANCE_MM);

/** The middle of the bay's rows in `option`'s frame, mm, when its pin holes hold every row; `null` when they do not. */
function bayCentreInMcu(bay: ControllerBay, option: McuOption): [number, number] | null {
  const columns = columnsOf(pinHolesOf(option));
  for (const first of columns) {
    if (!isRow(first, bay.rows[0])) continue;
    const used = [first];
    for (let i = 1; i < bay.rows.length; i += 1) {
      const next = columns.find((c) => Math.abs(c.x - (first.x + i * bay.rowSpacingMm)) <= PIN_FIT_TOLERANCE_MM && isRow(c, bay.rows[i]));
      if (!next) break;
      used.push(next);
    }
    if (used.length < bay.rows.length) continue;
    const mid = (c: HoleColumn): number => (c.ys[0] + c.ys[c.ys.length - 1]) / 2;
    return [used.reduce((a, c) => a + c.x, 0) / used.length, used.reduce((a, c) => a + mid(c), 0) / used.length];
  }
  return null;
}

/** The middle of `option`'s pin holes in its frame, mm: the middle of their bounds; the frame's origin where it types none.
 * The MCU's rows' middle lands on the middle of a footprint or mark it stands on. */
function pinsMiddleOf(option: McuOption): [number, number] {
  const holes = pinHolesOf(option);
  if (holes.length === 0) return [0, 0];
  const xs = holes.map(([x]) => x);
  const ys = holes.map(([, y]) => y);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** What a PCB board takes: the bays its file gives, and the MCUs that fit every one of them. */
export interface BoardMcuFit {
  bays: readonly BayController[];
  fitting: readonly McuOption[];
}

/** The MCUs a PCB board takes; `null` for a board that is not a PCB board (its MCU is the project's pick). A board whose
 * file lists no bay takes every MCU, on a footprint or mark of the user's. */
export function boardMcuFit(board: LykillBoard | null | undefined): BoardMcuFit | null {
  if (!board || !isPcbBoardFile(board)) return null;
  const bays = (board.geometry.mcus ?? []).filter((m): m is BayController => m.bay !== undefined);
  const fitting = bays.length === 0 ? [...MCU_OPTIONS] : MCU_OPTIONS.filter((o) => bays.every((b) => bayCentreInMcu(b.bay, o) !== null));
  return { bays, fitting };
}

/** Letters and digits alone, lower case: how a hint and a footprint name are compared. */
const nameKey = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The catalog's MCU a bay's hint names (`LykillMcu.hint`): the one whose id or one of whose footprint names
 * (`part.mcu.footprintNames`) reads the same, letters and digits alone, case aside (`RP2040-Zero` is `rp2040_zero`,
 * `ProMicro` is `pro_micro`); `null` where none does. */
export function mcuOfHint(hint: string | undefined): McuOption | null {
  if (!hint) return null;
  const key = nameKey(hint);
  return MCU_OPTIONS.find((o) => [o.value, ...o.footprintNames].some((n) => nameKey(n) === key)) ?? null;
}

/**
 * The collisions bar's line for `body`'s bay on a PCB board whose parts list no MCU there: the module its footprint
 * names (`hint`) where no MCU of the catalog is named so, or the one named does not fit the bay, or the file lists
 * none; the user picks. `null` with no bay, no hint, or off a PCB board.
 */
export function bayHintLine(board: LykillBoard | null | undefined, body: string): string | null {
  if (!isPcbBoardFile(board)) return null;
  const bay = bayOf(board, body, undefined);
  if (!bay?.hint) return null;
  const at = `the PCB's bay ${bay.njosn ?? ''} on the ${body} half is drawn for ${bay.hint}`;
  const named = mcuOfHint(bay.hint);
  if (!named) return `${at}, which no MCU of the catalog is named: pick its MCU`;
  if (!bayCentreInMcu(bay.bay, named)) return `${at} (${named.label}), which does not fit its ${describeBay(bay.bay)}: pick its MCU`;
  return `${at} (${named.label}) and the file lists no MCU: pick its MCU`;
}

/** The bay's rows in words, for a reason: `2 rows of 12 pins at 2.54 mm, 15.22 mm apart`. */
export function describeBay(bay: ControllerBay): string {
  const rows = bay.rows.map((r) => r.pins).join(' and ');
  const pitch = bay.rows[0]?.pitchMm;
  return `${bay.rows.length} rows of ${rows} pins at ${pitch} mm, ${bay.rowSpacingMm} mm apart`;
}

/** What the project holds when a board opens: the board's parts and the encoder's pick. */
export interface HeldParts {
  parts: PartInstance[];
  encoderType: string;
  encoderPicked: boolean;
  encoderPlacement: PartPlacement;
}

/**
 * The encoder held when `board` opens. A PCB board: the part its encoder records chose, else the user's pick carried
 * over, else `none`: the app assigns none, so an encoder record that shares its place draws nothing until one is
 * applied. Any other board has no encoder records: `none`.
 */
function encoderOnLoad(board: LykillBoard, current: HeldParts): { type: string; picked: boolean } {
  const named = isPcbBoardFile(board) ? encoderRecordsOf(board).find((r) => r.part !== undefined)?.part : undefined;
  if (named !== undefined) return { type: named, picked: true };
  if (current.encoderPicked) return { type: current.encoderType, picked: true };
  return { type: 'none', picked: false };
}

/**
 * What the project holds when `board` opens: the parts its file lists, each record as an instance (its seat stays the
 * file's, read by the instance's id; its `fit` is the file's, per engine; `cut` and
 * `cutThrough` stay as the file holds them, one value or per half, read by half through `partFlagOf`), none where
 * the file lists none; and the encoder (`encoderOnLoad`), its halves
 * cleared (the file's reading stands until the user picks).
 */
export function partsOnLoad(board: LykillBoard, current: HeldParts): HeldParts {
  const encoder = encoderOnLoad(board, current);
  return {
    parts: (board.parts ?? []).map(({ id, kind, type, halves, mount, components, cut, cutThrough, faceplate, fit, socket, footprint }) => ({
      id, kind, type, halves, mount, components, cut, ...(cutThrough ? { cutThrough } : {}), ...(faceplate ? { faceplate } : {}), ...(fit ? { fit } : {}),
      ...(socket ? { socket } : {}), ...(footprint ? { footprint } : {}),
    })),
    encoderType: encoder.type,
    encoderPicked: encoder.picked,
    encoderPlacement: { ...current.encoderPlacement, halves: null },
  };
}

type BoardPeripheral = NonNullable<LykillBoard['peripherals']>[number];

/** An encoder record of a PCB board's file. */
export type EncoderRecord = BoardPeripheral & { type: 'encoder' };

/** The board's encoder records, those of `side` where one is named. */
export function encoderRecordsOf(board: LykillBoard | null | undefined, side?: string): EncoderRecord[] {
  return (board?.peripherals ?? []).filter((r): r is EncoderRecord => r.type === 'encoder' && (side === undefined || r.side === side));
}

/** Whether the encoder record stands alone: it shares its place with no other record. */
const encoderRecordAlone = (record: EncoderRecord): boolean => (record.overlaps ?? []).length === 0;

/**
 * Whether the encoder record carries an encoder: where the file names a part for a record that stands alone, else where
 * the user's halves name its half, else where the file chose a part for a record that shares its place (`overlaps`). A
 * record that names no part stays empty until the user picks one.
 */
function encoderOnRecord(record: EncoderRecord, placement: PartPlacement, body: string): boolean {
  if (encoderRecordAlone(record) && record.part !== undefined) return true;
  if (placement.halves !== null) return body === 'center' || placement.halves === 'both' || placement.halves === body;
  return record.part !== undefined;
}

/** Where the encoder of a PCB board's record stands: the socket in the faceplate, at the record's place and turn. */
export interface EncoderPose {
  record: EncoderRecord;
  /** The rotary part in the socket. */
  part: string;
  socket: RotarySocketModel;
  /** In the half's frame, mm. */
  x: number;
  y: number;
  /** The record's turn about the vertical, radians. */
  rotationRad: number;
}

/**
 * The encoders on `side`'s half of a PCB board, one per record that carries one: the record's own part where the file
 * names one for a record that shares its place with no other, else the project's `encoderType`, in the project's
 * `encoderSocket`. A part that takes no such socket is drawn nowhere. Empty off a PCB board.
 */
export function encoderPosesOf(
  board: LykillBoard | null | undefined, side: string, encoderType: string, placement: PartPlacement, encoderSocket: string,
): EncoderPose[] {
  if (!isPcbBoardFile(board)) return [];
  return encoderRecordsOf(board, side).flatMap((record) => {
    if (!encoderOnRecord(record, placement, side)) return [];
    const part = encoderRecordAlone(record) && record.part !== undefined ? record.part : encoderType;
    const socket = encoderSocketOf(part, encoderSocket);
    return socket ? [{ record, part, socket, x: record.x, y: record.y, rotationRad: (record.rotationDeg * Math.PI) / 180 }] : [];
  });
}

/**
 * The encoder records on `side`'s half (`id`) whose socket stands on the same face of the PCB as an MCU of `mcus`
 * (`mcuId`, its part instance) on a controller record they overlap: both on the top face (an encoder's socket is always
 * on the top). An MCU mounted to the underside, or no MCU on the half, is no collision.
 */
export function encoderSameFaceAsMcu(
  board: LykillBoard | null | undefined, side: string, mcus: readonly PartInstance[], encoderType: string, encoderPlacement: PartPlacement, encoderSocket: string,
): { id: string; mcuId: string }[] {
  const onTop = new Map(mcus.flatMap((mcu): [string, string][] => {
    const bay = bayOf(board, side, mcu.footprint);
    if (!bay?.njosn || mcu.kind !== 'mcu' || !partOnBody(board, 'mcu', mcu, side)) return [];
    const pose = mcuBayPoseOf(board, side, mcu.type, mcu);
    return pose && !pose.back ? [[bay.njosn, mcu.id]] : [];
  }));
  if (onTop.size === 0) return [];
  return encoderPosesOf(board, side, encoderType, encoderPlacement, encoderSocket).flatMap((pose) => {
    const mcuId = (pose.record.overlaps ?? []).map((id) => onTop.get(id)).find((id) => id !== undefined);
    return mcuId === undefined ? [] : [{ id: pose.record.id, mcuId }];
  });
}

/**
 * Whether the part of `kind` is on `body`'s half. The halves decide where set (a part of the list always sets them).
 * Otherwise the file does: a PCB board's controller record that overlaps another record draws
 * nothing until the user applies a part to its half; any other half carries it. The encoder is on a half when one of
 * its records carries one (`encoderOnRecord`).
 */
export function partOnBody(board: LykillBoard | null | undefined, kind: BoardPartKind, placement: BayPlacement, body: string): boolean {
  if (kind === 'pcbEncoder') return encoderRecordsOf(board, body).some((record) => encoderOnRecord(record, placement, body));
  if (placement.halves !== null) return body === 'center' || placement.halves === 'both' || placement.halves === body;
  if (!board) return true;
  if (kind === 'mcu' && isPcbBoardFile(board)) {
    const record = bayOf(board, body, placement.footprint);
    return !record || (record.overlaps ?? []).length === 0;
  }
  return true;
}

/** The halves the file reads for the part of `kind`, as the selector shows them before the user picks: both halves
 * carry it, or one. */
export function fileHalvesOf(board: LykillBoard | null | undefined, kind: BoardPartKind, placement: PartPlacement): 'left' | 'both' | 'right' {
  if (placement.halves !== null) return placement.halves;
  const bodies = board?.topology.bodies ?? [];
  if (!bodies.includes('left') || !bodies.includes('right')) return 'both';
  const onLeft = partOnBody(board, kind, placement, 'left');
  const onRight = partOnBody(board, kind, placement, 'right');
  return onLeft === onRight ? 'both' : onLeft ? 'left' : 'right';
}

/** How an MCU on a PCB board is mounted: the face of the PCB it mounts to (the user's, else the face its stand is drawn
 * on, `mcuStandOf`) and which way its components point (the user's, else away from the PCB). */
export function mcuMountingOf(board: LykillBoard | null | undefined, body: string, placement: BayPlacement): { mount: PartMount; components: PartComponents } {
  const record = mcuStandOf(board, body, placement.footprint);
  return { mount: placement.mount ?? (record?.face === 'back' ? 'bottom' : 'top'), components: placement.components ?? 'up' };
}

/** Where an MCU stands on its bay: the MCU frame's origin on the PCB, the bay's turn, the face of the PCB it stands
 * on and whether the MCU is turned over. */
export interface McuBayPose {
  option: McuOption;
  /** The MCU frame's origin (its board's middle, where a faceplate cut is centred) in the half's frame, mm. */
  x: number;
  y: number;
  /** The bay's turn about the vertical, radians. */
  rotationRad: number;
  /** On the PCB's underside (mount bottom). */
  back: boolean;
  /** Turned over about its own Y axis, keeping the USB end toward the bay's +Y: its components point away from the PCB
   * on the underside, toward it on the top face, or the other way about. */
  turned: boolean;
  /** How far the MCU frame's origin (its board's underside) stands off the PCB's face, mm (`liftOf`). */
  liftMm: number;
  /** What holds it there, in words: its header, or its components and the box's clearance over them. */
  liftLine: string;
}

/** The plan seat the project (`project`, the flat engine's: a PCB board has no other) or the board file holds on the
 * instance `id` for `side`'s half, as that half reads it (`seatForHalf`); `null` with none, or a wall's. */
function heldSeatOf(board: LykillBoard, side: string, id: string | undefined, project: ProjectPartSeats): LykillPartPlanSeat | null {
  if (id === undefined) return null;
  const bodies = board.topology.bodies;
  const hand = bodies.includes('left') && bodies.includes('right') && (side === 'left' || side === 'right') ? side : 'center';
  const held = seatForHalf(mergedPartSeats(board.parts?.find((record) => record.id === id)?.seat?.[PCB_SEAT_ENGINE], project?.[id]), hand, hasOneBody(bodies));
  return held && !isWallSeat(held) ? held : null;
}

/**
 * The pose of the MCU `type` on `side`'s stand (`mcuStandOf`: the placement's footprint, else the side's first bay), or
 * `null` when there is none or the MCU does not fit the file's bay. The MCU's rows' middle lands on the bay's middle (on a
 * footprint, a mark or the outline, the middle of its pin holes on the stand's); the frame is turned by the stand's turn and, when
 * turned over, turned over first (x and z negated). On a stand that is no bay of the file, the seat the instance holds
 * (`project` over the file's) sets the MCU frame's origin, its board's middle, and its yaw in place of the stand's. The mount and the
 * face are `mcuMountingOf`'s. The face is the desk's: Up is the MCU's own top (its components) toward the sky whichever
 * face of the PCB it mounts to, Down toward the desk; so Down turns it over. Its components face the PCB on a top mount
 * face down or a bottom mount face up. It stands off the PCB by its own lift (`liftOf`, the instance's own clearance
 * where `placement.fit` moves it).
 */
export function mcuBayPoseOf(
  board: LykillBoard | null | undefined, side: string, type: string | null | undefined, placement?: BayPlacement & { fit?: LykillPartFitsByEngine },
  project?: ProjectPartSeats,
): McuBayPose | null {
  const stand = mcuStandOf(board, side, placement?.footprint);
  const option = type && type !== 'none' ? MCU_OPTIONS.find((o) => o.value === type) : undefined;
  if (!board || !stand || !option) return null;
  const centre: [number, number] | null = stand.bay ? bayCentreInMcu(stand.bay, option) : pinsMiddleOf(option);
  if (!centre) return null;
  const { mount, components } = mcuMountingOf(board, side, placement ?? NO_PLACEMENT);
  const back = mount === 'bottom';
  const turned = components === 'down';
  const facesPcb = back !== turned;
  const held = stand.bay ? null : heldSeatOf(board, side, placement?.id, project);
  const lift = liftOf(option, facesPcb, fitOfEngine(placement?.fit, side === 'left' || side === 'right' ? side : 'center', PCB_SEAT_ENGINE));
  if (held) return { option, x: held.x, y: held.y, rotationRad: (held.yawDeg * Math.PI) / 180, back, turned, ...lift };
  const theta = (stand.rotationDeg * Math.PI) / 180;
  const flipped: [number, number] = [turned ? -centre[0] : centre[0], centre[1]];
  const offset = (dx: number, dy: number): [number, number] => [
    Math.cos(theta) * dx - Math.sin(theta) * dy, Math.sin(theta) * dx + Math.cos(theta) * dy,
  ];
  const [ox, oy] = offset(-flipped[0], -flipped[1]);
  return { option, x: stand.x + ox, y: stand.y + oy, rotationRad: theta, back, turned, ...lift };
}
