/**
 * vite.lykillApi -- bake: a board file whose stored pose is another board's keys as the app drew them
 * (`POST /api/lykill/bake`). The app's `bake` command reads every shown key, inverts the Prebuilt draw rule to each
 * switch's plate-bottom seat and three angles, and posts them here with the source board's id; this writes
 * `layouts/<category>/<id>/lykill-board.json`: the source file with `posedBy: "file"`, `geometrySource: "baked"`, every
 * switch's `x`, `y`, `z`, `rotationDeg`, `tiltXDeg` and `tiltYDeg` replaced, and every hand set's moves (the welled key
 * moves, the thumb moves and the flat Hand Pose moves) taken out (they are in the pose now). Everything else is the source's. A switch of
 * the source the app did not draw, or a drawn key the source does not hold (an unsaved add), refuses the bake by name.
 * Only a board this route wrote before (`geometrySource: "baked"`) may be written over.
 */

import { findSource, readBoardFile, requireName, scanBoards } from '../vite.boardWrite/vite.boardWrite.boards';
import path from 'path';
import { saveAsTarget, writeBoardFile } from '../vite.boardWrite/vite.boardWrite.write';
import { assertWritable } from '../src/data/boardBuild/boardBuild.content';
import { makeCatalog } from '../vite.peripheralCatalog/vite.peripheralCatalog.entry';
import { boardIndexRecordOfFile } from '../vite.boardIndex';
import { LykillApiError, isObject, type Json } from './vite.lykillApi.types';

/** One switch's stored pose as the bake posts it. */
interface BakedSeat {
  id: string;
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  tiltXDeg: number;
  tiltYDeg: number;
}

const SEAT_FIELDS = ['x', 'y', 'z', 'rotationDeg', 'tiltXDeg', 'tiltYDeg'] as const;

function seatsOf(value: unknown): BakedSeat[] {
  if (!Array.isArray(value)) throw new LykillApiError('`seats` must be an array.');
  return value.map((v: unknown, i: number): BakedSeat => {
    if (!isObject(v) || typeof v.id !== 'string') throw new LykillApiError(`seats[${i}]: an id is required.`);
    for (const f of SEAT_FIELDS) {
      if (typeof v[f] !== 'number' || !Number.isFinite(v[f])) throw new LykillApiError(`seats[${i}] (${v.id}).${f} must be a finite number.`);
    }
    return { id: v.id, x: v.x as number, y: v.y as number, z: v.z as number, rotationDeg: v.rotationDeg as number, tiltXDeg: v.tiltXDeg as number, tiltYDeg: v.tiltYDeg as number };
  });
}

const r6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/** The fields of a hand set the bake lays into the pose (`LykillHandSet`): the moves. */
const MOVE_FIELDS = ['adjustments', 'thumb', 'handPoseMoves'];

/** The bake written; the reply says the file and how many switches it posed. */
export function handleBake(root: string, body: Json): Json {
  const sourceId = requireName(body.sourceId, '`sourceId`');
  const id = requireName(body.id, '`id`');
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : id;
  const seats = seatsOf(body.seats);
  if (id === sourceId) throw new LykillApiError('The bake needs an id of its own; it never writes over its source.');
  const source = findSource(root, sourceId);
  if (source.tier !== 'layouts') throw new LykillApiError(`${sourceId} is a PCB board; a bake takes a layout board.`);
  const { board } = readBoardFile(source.file);
  const switches = board.switches;
  if (!Array.isArray(switches)) throw new LykillApiError(`${sourceId} has no switches array.`);
  const byId = new Map(seats.map((s) => [s.id, s]));
  const undrawn = switches.filter((sw: unknown) => isObject(sw) && !byId.has(String(sw.id))).map((sw: unknown) => String((sw as Json).id));
  if (undrawn.length) throw new LykillApiError(`The app drew none of: ${undrawn.join(', ')}. A bake poses every switch of the file.`);
  const fileIds = new Set(switches.map((sw: unknown) => (isObject(sw) ? String(sw.id) : '')));
  const unsaved = seats.filter((s) => !fileIds.has(s.id)).map((s) => s.id);
  if (unsaved.length) throw new LykillApiError(`Drawn but not in ${sourceId}'s file: ${unsaved.join(', ')}. Save the board first.`);
  const posed = switches.map((sw: unknown): unknown => {
    if (!isObject(sw)) return sw;
    const s = byId.get(String(sw.id)) as BakedSeat;
    return { ...sw, x: r6(s.x), y: r6(s.y), z: r6(s.z), rotationDeg: r6(s.rotationDeg), tiltXDeg: r6(s.tiltXDeg), tiltYDeg: r6(s.tiltYDeg) };
  });
  // The moves are in the pose now: every hand set loses its finger, thumb and Hand Pose moves, and a set left with
  // nothing but its stamp goes.
  const sets = isObject(board.handSets) ? Object.fromEntries(Object.entries(board.handSets).flatMap(([setId, raw]): [string, Json][] => {
    const set = Object.fromEntries(Object.entries(raw as Json).filter(([field]) => !MOVE_FIELDS.includes(field)));
    return Object.keys(set).some((field) => field !== 'stamp') ? [[setId, set]] : [];
  })) : {};
  const { handSets: _handSets, ...rest } = board;
  void _handSets;
  const content: Json = {
    ...rest, id, name, posedBy: 'file', geometrySource: 'baked', switches: posed,
    ...(Object.keys(sets).length > 0 ? { handSets: sets } : {}),
  };
  const existing = scanBoards(root).find((b) => b.id === id);
  if (existing) {
    const prior = readBoardFile(existing.file).board;
    if (prior.geometrySource !== 'baked') throw new LykillApiError(`${id} exists and is not a bake; it is not written over.`);
  }
  // The bake builds its file here, not in the page: the loader's own check runs on it before anything is written.
  assertWritable(Object.values(makeCatalog(path.resolve(root, '..', 'peripherals'))), content);
  const target = saveAsTarget(root, id, source.category, true);
  writeBoardFile(root, target, content);
  // The written board's list record, so the open page lists it at once (as a save's reply does, `listSavedBoard`).
  return { ok: true, boardId: id, name, file: target.file, sourceId, switches: posed.length, overwritten: target.overwrite, listed: boardIndexRecordOfFile(root, target.file) };
}
