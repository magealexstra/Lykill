/**
 * boardBuild.derive -- the boards and blocks a save writes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { WelledInput } from './boardBuild.checks';
import { carriedParts, withoutPcbSeats, type CounterpartTable } from './boardBuild.counterparts';
import { isObject, without, type Json } from './boardBuild.types';

/** `board` with `hardware.switchCompatibility` set to `list` (the board itself when undefined). */
export function withSwitchCompatibility(board: Json, list: string[] | undefined): Json {
  if (!list) return board;
  return { ...board, hardware: { ...(isObject(board.hardware) ? board.hardware : {}), switchCompatibility: list } };
}

/**
 * The board with each named switch's `part` and `socket`, cap size, and cap style (`keycapProfile`)
 * written in; every other field as it was. A part and socket of `null` remove the two (the key takes the board's). A
 * cap size of 1 is the default and the file never carries it (absent, not empty): it removes the field the switch had.
 */
export function withParts(board: Json, parts: Json): Json {
  if (Object.keys(parts).length === 0) return board;
  return {
    ...board,
    switches: (Array.isArray(board.switches) ? board.switches : []).map((sw) => {
      const s = sw as Json;
      const p = parts[s.id as string];
      if (!isObject(p)) return s;
      const next: Json = { ...s };
      if (p.part === null) { delete next.part; delete next.socket; } else if (p.part !== undefined) { next.part = p.part; next.socket = p.socket; }
      if (p.keycapProfile !== undefined) next.keycapProfile = p.keycapProfile;
      for (const field of ['unitWidth', 'unitHeight'] as const) {
        if (p[field] === undefined) continue;
        if (p[field] === 1) delete next[field]; else next[field] = p[field];
      }
      return next;
    }),
  };
}

const prettify = (id: string): string =>
  id.split('-').map((part) => (/^\d/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1))).join(' ');

/** The board's switches with the placed ones' `x`, `y` and `rotationDeg` written in; every other field as it was. */
export function switchesWithPlacements(board: Json, placements: Json): unknown[] {
  return (Array.isArray(board.switches) ? board.switches : []).map((sw) => {
    const s = sw as Json;
    const p = placements[s.id as string];
    return isObject(p) ? { ...s, x: p.x, y: p.y, rotationDeg: p.rotationDeg } : s;
  });
}

/**
 * The `welled` block a save writes, the board's hand-free welled data: the request's seats, else the first build's
 * (each of `switches`, the switches as written, at its flat `x`, `y`, `rotationDeg`), and the thumb shape when there
 * is one. What is posed under a hand is the file's `handSets` (`boardBuild.handSets.ts`).
 */
export function welledBlock(input: WelledInput, switches: readonly unknown[]): Json {
  const seats = input.seats ?? Object.fromEntries(switches.map((sw) => {
    const s = sw as Json;
    return [s.id as string, { x: s.x, y: s.y, rotationDeg: s.rotationDeg }];
  }));
  return { seats, ...(input.thumbShape ? { thumbShape: input.thumbShape } : {}) };
}

/** The board's `handSets` laid after its `welled` block, as a file holds them; the board itself when it has none. */
export function withHandSetsLast(board: Json): Json {
  if (board.handSets === undefined) return board;
  return { ...without(board, ['handSets']), handSets: board.handSets };
}

/** The fields of a board's `catalog` that credit its designer. */
const CREDIT_FIELDS = ['author', 'repoUrl', 'license', 'commitSha', 'pcbRevision', 'description'];

/**
 * The credit follows the name. A board saved from `sourceId` under `name` keeps the source's credit while its name
 * still carries the source's (`lily58-pro-handwired`, `lily58-pro-wide` from `lily58-pro`; a `-handwired` ending on
 * the source is not part of its name). Under any other name it is a board of its own and carries no credit.
 */
function withCreditByName(board: Json, sourceId: string, name: string): Json {
  if (name.includes(sourceId.replace(/-handwired$/, '')) || !isObject(board.catalog)) return board;
  return { ...board, catalog: without(board.catalog, CREDIT_FIELDS) };
}

const isEncoderPeripheral = (p: unknown): p is Json => isObject(p) && p.type === 'encoder';

/**
 * A PCB board's encoder peripheral as the key record a hand-wired board holds, in the file's switch shape: `id`,
 * `side`, `x`, `y`, `z`, `rotationDeg` as the peripheral has them, a `col` and `row` of its own (the PCB's encoder has
 * no matrix position: the column after the side's last, row 0), `kind: "encoder"` and the peripheral's `part`. A
 * `socket` is written only where the peripheral names one; none: the part's own first fit, the socket made for a
 * hand-wired build.
 */
function encoderKeyOf(peripheral: Json, switches: readonly unknown[]): Json {
  const columns = switches.map((sw) => sw as Json).filter((sw) => sw.side === peripheral.side).map((sw) => sw.col);
  const col = columns.filter((c): c is number => typeof c === 'number').reduce((last, c) => Math.max(last, c), -1) + 1;
  return {
    id: peripheral.id, side: peripheral.side, x: peripheral.x, y: peripheral.y, z: peripheral.z,
    rotationDeg: peripheral.rotationDeg, col, row: 0, thumbGroupId: null, thumbGroupModular: false, unitWidth: 1,
    kind: 'encoder',
    ...(typeof peripheral.part === 'string' ? { part: peripheral.part } : {}),
    ...(typeof peripheral.socket === 'string' ? { socket: peripheral.socket } : {}),
  };
}

/** `welled` with a seat for each of `keys` the block has none for, at the key's flat `x`, `y`, `rotationDeg`. */
function welledSeating(welled: Json, keys: readonly Json[]): Json {
  const seats: Json = { ...(isObject(welled.seats) ? welled.seats : {}) };
  for (const key of keys) seats[key.id as string] ??= { x: key.x, y: key.y, rotationDeg: key.rotationDeg };
  return { ...welled, seats };
}

/** A hand-wired copy and the lines that name the PCB parts it does not carry (empty: every part came over). */
interface HandWiredCopy {
  board: Json;
  notCarried: string[];
}

/**
 * The hand-wired layout board derived from a PCB board: the identity fields renewed (`id`, `name`,
 * `sourceFormat: "manual"`, `generatedAt`), every switch's position and rotation kept exactly (a placed
 * switch takes its placed `x`, `y`, `rotationDeg`; no rotation is folded: a rotation that needs it is flipped by hand), and the
 * PCB-only fields left out (`assets` and `geometry` are emptied: the GLB paths, the njosn, the PCB's outline, extents,
 * mounting holes and controllers; the user is not building with the PCB). The board is its own from here: nothing in
 * it names the PCB board it was made from but the credit in `catalog`, kept while the name carries the PCB board's
 * (`withCreditByName`). `posedBy` is `ergonomics` (a hand-wired copy
 * is posed by the hand model). Each encoder peripheral becomes a switch record of kind `encoder` (`encoderKeyOf`), seated
 * in `welled` like any switch, and leaves `peripherals`: an encoder in a key position is a key of the copy.
 * `welled` is the save's own (`welledBlock`: the seats and the thumb shape; undefined on a flat-only board: none written), never the PCB's; every hand set the save writes (`handSets`, the PCB's kept and the save's own merged) is carried, after it. `topology` less `pcbNativeHalf` (the half a PCB draws: a PCB fact, refused on a layout board), the other `peripherals`,
 * `hardware`, `catalog`, `keymap` and the rest are carried as they are. The `parts` come over
 * by `carriedParts` (an MCU as itself, a PCB-mounted part as its category's hand-wired lead with no seat, a part with no
 * such lead left out and named in `notCarried`), and the `peripherals` less the records that seated a PCB-only part
 * (`withoutPcbSeats`).
 */
export function deriveHandWired(
  pcb: Json, name: string, pcbId: string, placements: Json, welled: Json | undefined, counterparts: CounterpartTable,
): HandWiredCopy {
  const carried = withCreditByName(without(pcb, ['assets', 'welled', 'geometry']), pcbId, name);
  const displayName = name === `${pcbId}-handwired` && typeof pcb.name === 'string'
    ? `${pcb.name} (Hand-Wired)`
    : prettify(name);
  const pcbSwitches = switchesWithPlacements(pcb, placements);
  const peripherals = Array.isArray(carried.peripherals) ? carried.peripherals : undefined;
  const encoderKeys = (peripherals ?? []).filter(isEncoderPeripheral).map((p) => encoderKeyOf(p, pcbSwitches));
  const switches = [...pcbSwitches, ...encoderKeys];
  const seated = welled && encoderKeys.length > 0 ? welledSeating(welled, encoderKeys) : welled;
  const counterpart = Array.isArray(carried.parts) ? carriedParts(carried.parts, counterparts) : undefined;
  const parts = counterpart?.parts;
  const board: Json = {
    ...carried,
    id: name,
    name: displayName,
    sourceFormat: 'manual',
    posedBy: 'ergonomics',
    generatedAt: new Date().toISOString(),
    ...(isObject(carried.topology) ? { topology: without(carried.topology, ['pcbNativeHalf']) } : {}),
    geometry: {},
    switches,
    assets: {},
    ...(peripherals ? { peripherals: withoutPcbSeats(peripherals.filter((p) => !isEncoderPeripheral(p)), counterparts) } : {}),
    ...(parts ? { parts } : {}),
    ...(seated ? { welled: seated } : {}),
  };
  return { board: withHandSetsLast(board), notCarried: counterpart?.notCarried ?? [] };
}

/**
 * A layout board saved under another name: the whole source board with `id` and `name` renewed, `generatedAt`
 * now, the placed switches' `x`, `y`, `rotationDeg`, the `assignment` (none: the key is left out), and the `welled` block as the save has it
 * (`welledBlock`, the source's own replaced), and every hand set the save writes (`handSets`, after the welled block). Every
 * other field, `posedBy` and `geometrySource` among them, is carried as it is; the credit in `catalog` is kept while
 * the new name carries the source's (`withCreditByName`).
 */
export function deriveCopy(
  source: Json, name: string, placements: Json, welled: Json | undefined, assignment: Json | undefined,
): Json {
  const carried = withCreditByName(without(source, ['welled']), String(source.id), name);
  return withHandSetsLast({
    ...carried,
    id: name,
    name: prettify(name),
    generatedAt: new Date().toISOString(),
    switches: switchesWithPlacements(source, placements),
    assignment,
    ...(welled ? { welled } : {}),
  });
}
