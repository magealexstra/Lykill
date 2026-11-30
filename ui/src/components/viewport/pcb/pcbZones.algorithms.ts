/**
 * The marks of one half of a PCB board (`PcbZone`): the footprints of the board's njosn the app interacts with as
 * rectangles turned with their footprint, the mounting holes as their holes, and the marks the user made, each at the
 * njosn's place. A mark is a group of the half's items (`pcbZones.items.ts`): a footprint's are its pads and holes. The
 * njosn holds the half the KiCad file draws; every other body of the board is its mirror across the board's own middle
 * (x negated, a turn negated), as the outline is (`withNjosnOutline`).
 *
 * A footprint's mark is the size of the switch, controller or part that stands over it (`pcbZones.body.ts`), not the
 * njosn's `box` of the KiCad footprint, which holds its pads, silk and courtyard; a footprint nothing is known to stand
 * over is drawn at its own `box`.
 *
 * WHAT DRAWS A MARK: a switch, the controller (a bay or a built-in chip), a part, a mounting hole footprint, and a
 * footprint the import has not classified (`other`) that is not a passive: it may take a part. No diode, resistor,
 * capacitor, light, test point or solder jumper draws one (a jumper by its reference, `JP`, or its library, a solder
 * jumper: the rule for every board, whatever the import made of it). A MOUNTING HOLE is a footprint that draws a mark,
 * holds no pad and holds a hole that may be a mount (any hole the import did not take for a part's peg or pin) or that
 * something marks: ONE mark under the footprint's id, on both faces, drawn as its hole or as the hull of the holes it
 * lists, carrying their built state. No hole draws a mark of its own: every other hole is an item of its footprint's.
 *
 * A MARK THE USER MADE (`LykillBoard.userMarks`) is a footprint zone of its half: the hull of its members' discs
 * (`njosnMarks.ts`, on a mirrored half their mirror), at the members' box, its bar along their pattern's long axis (the
 * other way when flipped), on its record's face, named by its record. A mark of the import the user set aside on a
 * half (`LykillMarkRecord.use` `unused`) is marked Unused there unless a part of the list stands on it.
 *
 * CLEAN AND DIRTY: a mark is CLEAN when it is ASSIGNED: something marks it (below) or it has a use (`PcbZone.use`: its
 * record's, else the mount use its built holes hold); every other mark is DIRTY, whatever its name. The viewport draws
 * the clean marks with the PCB and, in Markup, the dirty ones (`pcbZones.view.tsx`). A mark's name is the board file's
 * (`LykillBoard.marks`) unless the project holds another for it (`markNamesByBoard`; empty: none).
 *
 * A mark is marked when a record of the half in the board file stands on it, whatever its kind: a switch (`switches`),
 * the controller (`geometry.mcus`) or a peripheral record (`peripherals`: a connector such as the TRRS or the RJ45, an
 * encoder, a display, a part) on a footprint, a used hole (`geometry.mountingHoles`) on a mounting hole; the records
 * point to the njosn by `njosn`. A peripheral record is named by the part its `pcbPart` names, else by its kind and its
 * footprint's reference ("TRRS J2", "USB-C J1"). A footprint's mark names what stands there: the parts of the list that
 * name it (`PartInstance.footprint`), each with its face, over the file's record. A hole with a record in the file is
 * built unless the project set it not built (`unbuiltHolesByBoard`): its mounting hole says which (`PcbZoneHole.built`);
 * a round hole with no record that may be a mount is built once the project added it (`addedHolesByBoard`), else
 * nothing is built from it; a slot is never built, the file holds no slot.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { mcuOfHint } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { PERIPHERAL_CATALOG } from '@/data/peripheralCatalog';
import type { LykillBoard, LykillMarkUse } from '@/types/lykillBoard';
import type { LykillHoleUse } from '@/types/lykillBoard.marks';
import type { LykillNjosn } from '@/types/lykillNjosn';
import { partNameOn, partOnHalf } from '@/data/wallPartKinds';
import type { PcbHoleMarks, PcbMarkNames, PcbZone, PcbZoneFact, PcbZoneHole } from './pcbZones.types';
import type { BoardPartSeats, PartInstance } from '@/types/keyboardTypes.partSeat';
import type { SwitchType } from '@/types/keyboardTypes';
import { pcbBodyOf } from './pcbZones.body';
import { PCB_SEAT_ENGINE } from '@/components/viewport/mountToWall/mountToWall.seat';
import { engineSeatsOf } from '@/stores/keyboardStore/keyboardStore.partSeatMap';
import { userMarkShapeOf } from '@/data/njosnMarks';
import { pcbItemsOf } from './pcbZones.items';
import type { LykillSide } from '@/types/lykillBoard.side';

const fixed = (mm: number): string => `${Number(mm.toFixed(3))} mm`;

/** What a peripheral record of each type other than a connector is called on its zone when it names no part. */
const PERIPHERAL_KIND_NAMES: Record<Exclude<LykillBoard['peripherals'][number]['type'], 'connector'>, string> = {
  encoder: 'Encoder',
  oled: 'OLED',
  display: 'Display',
  trackball: 'Trackball',
  trackpad: 'Trackpad',
  joystick: 'Joystick',
  buzzer: 'Buzzer',
};

/** What a connector record is called on its zone and in the picker's part line, by the kind its file records. */
const CONNECTOR_KIND_NAMES: Record<Extract<LykillBoard['peripherals'][number], { type: 'connector' }>['connectorKind'], string> = {
  trrs: 'TRRS',
  'usb-c': 'USB-C',
  'micro-usb': 'Micro USB',
  usb: 'USB',
  rj45: 'RJ45',
  jst: 'JST',
};

/** The name of a peripheral record without a part: its kind (a connector's recorded kind) and the reference of the
 * footprint it stands on ("TRRS J2"). */
function peripheralNameOf(record: LykillBoard['peripherals'][number], reference: string): string {
  const kind = record.type === 'connector' ? CONNECTOR_KIND_NAMES[record.connectorKind] : PERIPHERAL_KIND_NAMES[record.type];
  return `${kind} ${reference}`;
}

/** Below this |cos 2 turn| a box cannot say which side of the rectangle is which (the turn is near 45 degrees). */
const AMBIGUOUS_TURN = 0.05;

/**
 * The rectangle of a footprint in its own frame, from its board-aligned `box` (min x, min y, max x, max y) and its turn:
 * the box is the turned rectangle's span, `W = w|cos| + h|sin|` and `H = w|sin| + h|cos|`, solved for `w` and `h`.
 * Near a 45 degree turn (or when the box is no turned rectangle's span) the rectangle is the square of the box's
 * mean span. The rectangle's middle is the box's.
 */
function ownRectOf(box: readonly [number, number, number, number], turnDeg: number): { width: number; height: number } {
  const spanX = box[2] - box[0];
  const spanY = box[3] - box[1];
  const turn = (turnDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(turn));
  const s = Math.abs(Math.sin(turn));
  const det = c * c - s * s;
  if (Math.abs(det) >= AMBIGUOUS_TURN) {
    const width = (spanX * c - spanY * s) / det;
    const height = (spanY * c - spanX * s) / det;
    if (width > 0 && height > 0) return { width, height };
  }
  const side = (spanX + spanY) / (2 * (c + s));
  return { width: side, height: side };
}

/** What the board file's records, the parts of `parts` on `body` and the holes the project added mark: footprint id to
 * what stands on it (Unused on a mark set aside), footprint id to the name its peripheral record gives it, hole id to
 * its mark, and the board file's listed holes by id with their use. */
function marksOf(
  board: LykillBoard, body: LykillSide, parts: readonly PartInstance[], holeMarks: PcbHoleMarks,
): { footprints: Map<string, string>; names: Map<string, string>; holes: Map<string, string>; listed: Map<string, LykillHoleUse> } {
  const footprints = new Map<string, string>();
  const names = new Map<string, string>();
  const holes = new Map<string, string>();
  const listed = new Map<string, LykillHoleUse>();
  for (const sw of board.switches) {
    if (sw.side === body && sw.njosn) footprints.set(sw.njosn, `Switch ${sw.id}`);
  }
  for (const mcu of board.geometry.mcus ?? []) {
    if (mcu.side === body && mcu.njosn) footprints.set(mcu.njosn, mcuOfHint(mcu.hint)?.label ?? 'MCU');
  }
  for (const record of board.peripherals) {
    if (record.side !== body || !record.njosn) continue;
    const name = peripheralNameOf(record, record.njosn);
    names.set(record.njosn, name);
    if (!record.pcbPart) {
      footprints.set(record.njosn, name);
      continue;
    }
    const part = PERIPHERAL_CATALOG[record.pcbPart];
    if (!part) throw new Error(`peripheral ${record.id}: its part ${record.pcbPart} is not in the peripheral catalog`);
    footprints.set(record.njosn, part.name);
  }
  for (const hole of board.geometry.mountingHoles ?? []) {
    if (hole.side !== body || !hole.njosn) continue;
    listed.set(hole.njosn, hole.use ?? 'board-mount');
    holes.set(hole.njosn, `${holeMarks.unbuilt.includes(hole.njosn) ? 'Not built' : 'Built'} (${hole.use ?? 'used'})`);
  }
  for (const hole of holeMarks.added) {
    if (!listed.has(hole.njosn)) holes.set(hole.njosn, 'Built (added)');
  }
  for (const mark of board.marks ?? []) {
    if (mark.side === body && mark.use === 'unused') footprints.set(mark.njosn, 'Unused');
  }
  const placed = new Map<string, string[]>();
  for (const part of parts) {
    if (!part.footprint || !partOnHalf(part, body)) continue;
    const named = `${partNameOn(parts, part.id, body)} (${part.mount === 'bottom' ? 'underside' : 'top'})`;
    placed.set(part.footprint, [...(placed.get(part.footprint) ?? []), named]);
  }
  for (const [id, names] of placed) footprints.set(id, names.join(', '));
  return { footprints, names, holes, listed };
}

/** The categories of footprint the import has decided that draw a zone: what the app seats, wires or cuts. */
const INTERACTIVE_CATEGORIES: ReadonlySet<string> = new Set(['key', 'controller', 'built-in', 'part', 'hole']);

/** A passive's reference as KiCad numbers it (`R12`, `C3`, `D7`): the import leaves one it does not know as `other`. */
const PASSIVE_REFERENCE = /^[RCD]\d+$/;

/** A solder jumper, by its reference (`JP3`) or its library's name: a passive whatever the import took it for. */
const JUMPER_REFERENCE = /^JP\d+$/;
const SOLDER_JUMPER_LIBRARY = /solder_?jumper/i;

/** The categories of hole the import has decided that are no mount: a part's peg or pin. */
const NO_MOUNT_HOLES: ReadonlySet<string> = new Set(['part-peg']);

/** Whether `fp` draws a zone (see the header). Throws, naming it, for a footprint the njosn concludes nothing about. */
function drawsZone(njosn: LykillNjosn, fp: LykillNjosn['footprints'][number]): boolean {
  const conclusion = njosn.concluded.footprints[fp.id];
  if (!conclusion) throw new Error(`njosn of ${njosn.boardId}: footprint ${fp.id} has no conclusion`);
  if (JUMPER_REFERENCE.test(fp.reference) || SOLDER_JUMPER_LIBRARY.test(fp.library)) return false;
  if (INTERACTIVE_CATEGORIES.has(conclusion.category)) return true;
  return conclusion.category === 'other' && !PASSIVE_REFERENCE.test(fp.reference);
}

/** Whether the hole `id` may be a mount (see the header). Throws, naming it, for a hole the njosn concludes nothing about. */
function mayBeMount(njosn: LykillNjosn, id: string): boolean {
  const conclusion = njosn.concluded.holes[id];
  if (!conclusion) throw new Error(`njosn of ${njosn.boardId}: hole ${id} has no conclusion`);
  return !NO_MOUNT_HOLES.has(conclusion.category);
}

/** The names of `body`'s marks, by njosn id: the board file's, with the project's `names` over them (an empty one takes
 * the file's off); and every mark the user made on the half, by its id. */
export function markNamesOf(board: LykillBoard, body: LykillSide, names: PcbMarkNames): Map<string, string> {
  const named = new Map((board.marks ?? []).flatMap((m): [string, string][] => (m.side === body && m.name ? [[m.njosn, m.name]] : [])));
  for (const mark of board.userMarks ?? []) if (mark.side === body) named.set(mark.id, mark.name);
  for (const [id, name] of Object.entries(names)) {
    if (name) named.set(id, name);
    else named.delete(id);
  }
  return named;
}

/** A hole's facts on a card line: its size. */
const holeSizeOf = (hole: LykillNjosn['holes'][number]): string =>
  (hole.slot ? `${fixed(hole.slot.lengthMm)} by ${fixed(hole.diameterMm)}` : fixed(hole.diameterMm));

/**
 * Every mark of `body`'s half of the board: one per footprint of `njosn` that draws one (see the header), a mounting
 * hole's as its holes, and one per mark the user made; marked by the board file, the parts of `parts` and `holeMarks`,
 * what the project decided of the holes, and named by the file and `names`, the project's names of the half; the bodies
 * standing over the footprints at the project's seats `partSeatsByBoard`. `body` is a body of the board
 * (`topology.bodies`).
 */
export function pcbZonesOf(
  njosn: LykillNjosn, board: LykillBoard, body: LykillSide, parts: readonly PartInstance[], holeMarks: PcbHoleMarks,
  switchType: SwitchType, names: PcbMarkNames, partSeatsByBoard: Readonly<Record<string, BoardPartSeats>>,
): PcbZone[] {
  const mirrored = body !== njosn.side;
  const bodyContext = { njosn, board, body, parts, seats: engineSeatsOf(partSeatsByBoard, board.id, PCB_SEAT_ENGINE), switchType };
  const marks = marksOf(board, body, parts, holeMarks);
  const named = markNamesOf(board, body, names);
  const mx = (x: number): number => (mirrored ? -x || 0 : x);
  const mturn = (deg: number): number => (mirrored ? -deg || 0 : deg);
  const itemsOfFootprint = new Map<string, string[]>();
  for (const item of pcbItemsOf(njosn, body)) itemsOfFootprint.set(item.footprint, [...(itemsOfFootprint.get(item.footprint) ?? []), item.id]);
  const holesOfFootprint = new Map<string, LykillNjosn['holes']>();
  for (const hole of njosn.holes) holesOfFootprint.set(hole.footprint, [...(holesOfFootprint.get(hole.footprint) ?? []), hole]);

  const njosnHoles = new Map(njosn.holes.map((hole) => [hole.id, hole]));

  /** The hole `hole` as its mark lists it (see `PcbZoneHole`). */
  const zoneHoleOf = (hole: LykillNjosn['holes'][number]): PcbZoneHole => {
    const mark = marks.holes.get(hole.id) ?? null;
    const listed = marks.listed.has(hole.id);
    const built = listed ? !holeMarks.unbuilt.includes(hole.id) : hole.slot || !mayBeMount(njosn, hole.id) ? null : mark !== null;
    return { id: hole.id, x: mx(hole.x), y: hole.y, listed, built, mark };
  };

  /** The mount use `holes` hold: where every one of them that can be built is built, the one use the file lists them
   * with (a hole the project added: what the import took it for, else a board mount); null otherwise. */
  const holeUseOf = (holes: readonly PcbZoneHole[]): LykillHoleUse | null => {
    const buildable = holes.filter((hole) => hole.built !== null);
    if (buildable.length === 0 || buildable.some((hole) => hole.built !== true)) return null;
    const uses = new Set(buildable.map((hole): LykillHoleUse => marks.listed.get(hole.id)
      ?? (njosn.concluded.holes[hole.id]?.category === 'cover-mount' ? 'cover-mount' : 'board-mount')));
    return uses.size === 1 ? [...uses][0] : null;
  };

  /** What the import's mark `id` is assigned as: its record's use, else its holes' (`holeUseOf`). */
  const importUseOf = (id: string, holes: readonly PcbZoneHole[]): LykillMarkUse | null =>
    (board.marks ?? []).find((m) => m.side === body && m.njosn === id)?.use ?? holeUseOf(holes);

  /** Whether `holes` are built: every one that can be; null where none can be. */
  const builtOf = (holes: readonly PcbZoneHole[]): boolean | null => {
    const buildable = holes.filter((hole) => hole.built !== null);
    return buildable.length === 0 ? null : buildable.every((hole) => hole.built === true);
  };

  /** Whether `fp` is a mounting hole: its content holes alone, one of them a mount or marked as one. */
  const isMountingHole = (fp: LykillNjosn['footprints'][number]): boolean => (njosn.pads[fp.id] ?? []).length === 0
    && (holesOfFootprint.get(fp.id) ?? []).some((hole) => marks.holes.has(hole.id) || mayBeMount(njosn, hole.id));

  const footprintZoneOf = (fp: LykillNjosn['footprints'][number]): PcbZone => {
    // THE ZONE'S SIZE: the body that stands over the footprint (the switch's, the controller's or the part's own plan,
    // `pcbBodyOf`), no margin and no inflation; a footprint with no such body is drawn at its own box.
    const [minX, minY, maxX, maxY] = fp.box;
    const x0 = mirrored ? -maxX : minX;
    const x1 = mirrored ? -minX : maxX;
    const own = ownRectOf(fp.box, fp.rotationDeg);
    const standing = pcbBodyOf(bodyContext, fp, njosn.concluded.footprints[fp.id].category);
    const rect = standing ?? { x: (x0 + x1) / 2, y: (minY + maxY) / 2, width: own.width, height: own.height, turnDeg: mturn(fp.rotationDeg) };
    const mark = marks.footprints.get(fp.id) ?? null;
    const markName = named.get(fp.id) ?? null;
    const holes = (holesOfFootprint.get(fp.id) ?? []).map(zoneHoleOf);
    const use = importUseOf(fp.id, holes);
    const facts: PcbZoneFact[] = [
      { label: 'Reference', value: fp.reference },
      { label: 'Stands here', value: mark ?? 'Nothing' },
      { label: 'Library', value: fp.library },
      { label: 'Value', value: fp.value },
      { label: 'Face', value: fp.face === 'back' ? 'Back' : 'Front' },
    ];
    return {
      id: fp.id,
      name: marks.names.get(fp.id) ?? fp.id,
      kind: 'footprint',
      side: body,
      face: fp.face,
      faces: [fp.face],
      members: itemsOfFootprint.get(fp.id) ?? [],
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      turnDeg: rect.turnDeg,
      round: false,
      place: { x: mx(fp.x), y: fp.y, turnDeg: mturn(fp.rotationDeg) },
      mark,
      markName,
      use,
      clean: mark !== null || use !== null,
      listed: holes.some((hole) => hole.listed),
      built: builtOf(holes),
      holes,
      made: null,
      hull: null,
      facts,
    };
  };

  // A MOUNTING HOLE is one mark, the hole (a disc, or a slot's rectangle) or the hull of the holes it lists, under the
  // footprint's id: built where every hole of it that can be is built.
  const holeZoneOf = (fp: LykillNjosn['footprints'][number]): PcbZone => {
    const own = holesOfFootprint.get(fp.id) ?? [];
    const holes = own.map(zoneHoleOf);
    const marked = holes.filter((hole) => hole.mark !== null);
    const mark = marked.length === 0 ? marks.footprints.get(fp.id) ?? null
      : own.length === 1 ? marked[0].mark : marked.map((hole) => `${hole.id} ${hole.mark}`).join(', ');
    const markName = named.get(fp.id) ?? null;
    const use = importUseOf(fp.id, holes);
    const facts: PcbZoneFact[] = [
      { label: 'Reference', value: fp.reference },
      { label: own.length === 1 ? 'Hole' : 'Holes', value: own.map((hole) => hole.id).join(', ') },
      { label: 'Size', value: [...new Set(own.map(holeSizeOf))].join(', ') },
      { label: 'Plated', value: own.every((hole) => hole.plated) ? 'Yes' : own.some((hole) => hole.plated) ? 'Some' : 'No' },
      { label: 'Mark', value: mark ?? 'None' },
      { label: 'Face', value: 'Both' },
    ];
    const shared = {
      id: fp.id,
      name: marks.names.get(fp.id) ?? fp.id,
      kind: 'hole' as const,
      side: body,
      face: fp.face,
      faces: ['front', 'back'] as const,
      members: own.map((hole) => hole.id),
      place: null,
      mark,
      markName,
      use,
      clean: mark !== null || use !== null,
      listed: holes.some((hole) => hole.listed),
      built: builtOf(holes),
      holes,
      made: null,
      facts,
    };
    if (own.length === 1) {
      const [hole] = own;
      return {
        ...shared,
        x: mx(hole.x),
        y: hole.y,
        width: hole.slot ? hole.slot.lengthMm : hole.diameterMm,
        height: hole.diameterMm,
        turnDeg: hole.slot ? mturn(hole.slot.rotationDeg) : 0,
        round: !hole.slot,
        hull: null,
      };
    }
    const shape = userMarkShapeOf(njosn, { members: shared.members }, mirrored);
    if (!shape) throw new Error(`njosn of ${njosn.boardId}: the holes of footprint ${fp.id} are not in its holes`);
    const [minX, minY, maxX, maxY] = boxOf(shape.hull);
    const [x, y] = [(minX + maxX) / 2, (minY + maxY) / 2];
    return {
      ...shared,
      x,
      y,
      width: maxX - minX,
      height: maxY - minY,
      turnDeg: 0,
      round: false,
      hull: shape.hull.map(([hx, hy]): [number, number] => [hx - x, hy - y]),
    };
  };

  const imported = njosn.footprints.filter((fp) => drawsZone(njosn, fp))
    .map((fp) => (isMountingHole(fp) ? holeZoneOf(fp) : footprintZoneOf(fp)));

  const made = (board.userMarks ?? []).flatMap((record): PcbZone[] => {
    const shape = record.side === body ? userMarkShapeOf(njosn, record, mirrored) : null;
    if (!shape) return [];
    const [minX, minY, maxX, maxY] = boxOf(shape.hull);
    const [x, y] = [(minX + maxX) / 2, (minY + maxY) / 2];
    const flip = record.flip === true && shape.symmetric;
    const mark = marks.footprints.get(record.id) ?? null;
    const face = record.face ?? shape.face;
    const holes = record.members.flatMap((id) => {
      const hole = njosnHoles.get(id);
      return hole ? [zoneHoleOf(hole)] : [];
    });
    const use = record.use ?? holeUseOf(holes);
    const facts: PcbZoneFact[] = [
      { label: 'Made of', value: record.members.join(', ') },
      { label: 'Stands here', value: mark ?? 'Nothing' },
      ...(shape.missing.length > 0 ? [{ label: 'Not in the njosn', value: shape.missing.join(', ') }] : []),
      { label: 'Face', value: face === 'back' ? 'Back' : 'Front' },
    ];
    return [{
      id: record.id,
      name: record.name,
      kind: 'footprint',
      side: body,
      face,
      faces: [face],
      members: record.members,
      x,
      y,
      width: maxX - minX,
      height: maxY - minY,
      turnDeg: 0,
      round: false,
      // The bar runs from the members' middle along their long axis (a footprint's bar runs along its turn's +Y).
      place: { x: shape.middle[0], y: shape.middle[1], turnDeg: shape.axisDeg - 90 + (flip ? 180 : 0) },
      mark,
      markName: record.name,
      use,
      clean: mark !== null || use !== null,
      listed: holes.some((hole) => hole.listed),
      built: builtOf(holes),
      holes,
      made: { members: record.members, missing: shape.missing, symmetric: shape.symmetric, flip },
      hull: shape.hull.map(([hx, hy]): [number, number] => [hx - x, hy - y]),
      facts,
    }];
  });

  return [...imported, ...made];
}

/** The box of `points`: min x, min y, max x, max y. */
function boxOf(points: readonly (readonly [number, number])[]): [number, number, number, number] {
  return points.reduce<[number, number, number, number]>(
    ([x0, y0, x1, y1], [x, y]) => [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}
