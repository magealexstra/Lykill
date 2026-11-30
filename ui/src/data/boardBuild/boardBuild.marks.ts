/**
 * boardBuild.marks -- the marks a Save of a PCB board lays on its file. A PCB board's own file is built by the same
 * save as a layout board's (keys, assignment, welled layout, parts, keymap, textures); on top of that this adds what
 * only a PCB board has: the used mounting holes (`geometry.mountingHoles`, each hole of a mark assigned a mount use
 * listed with that use), the names given its marks and what they are assigned as (`marks`), the marks the user made
 * from pads and holes (`userMarks`) and the names given pads (`padNames`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { njosnItemsOf } from '../njosnMarks';
import { LYKILL_MARK_USES } from '../../types/lykillBoard.marks';
import type { LykillNjosn } from '../../types/lykillNjosn';
import { BoardBuildError, isObject, type Json } from './boardBuild.types';

const NJOSN_FILE = 'lykill-njosn.json';

/** A hole named by the half it is on and its njosn id. */
interface HoleRef {
  side: string;
  njosn: string;
}

/** The holes a save changes over the file's list: the listed ones set not built, and the unlisted ones set built. */
interface HoleMarks {
  unbuilt: HoleRef[];
  added: HoleRef[];
}

/** The board's used holes, as the file lists them. */
function listedHolesOf(board: Json): Json[] {
  const holes = isObject(board.geometry) ? board.geometry.mountingHoles : undefined;
  return Array.isArray(holes) ? holes.filter(isObject) : [];
}

function holeRefsOf(list: unknown, what: string, bodies: readonly string[]): HoleRef[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new BoardBuildError(`The ${what} holes must be a list.`);
  return list.map((ref) => {
    if (!isObject(ref) || typeof ref.side !== 'string' || typeof ref.njosn !== 'string') {
      throw new BoardBuildError(`Each ${what} hole needs a side and an njosn id.`);
    }
    if (!bodies.includes(ref.side)) throw new BoardBuildError(`The ${what} hole ${ref.njosn} names the ${ref.side} half, which the board does not have.`);
    return { side: ref.side, njosn: ref.njosn };
  });
}

/**
 * A save's hole marks (absent: none). Each hole set not built must be one the file lists on that half; each hole added
 * must be one it does not list, and one the njosn has as a round hole (the file holds no slot).
 */
function checkHoleMarks(holes: unknown, board: Json): HoleMarks {
  if (holes !== undefined && !isObject(holes)) throw new BoardBuildError('The holes must be an object.');
  const topology = isObject(board.topology) ? board.topology : {};
  const bodies = Array.isArray(topology.bodies) ? topology.bodies.filter((b): b is string => typeof b === 'string') : [];
  const unbuilt = holeRefsOf(holes?.unbuilt, 'unbuilt', bodies);
  const added = holeRefsOf(holes?.added, 'added', bodies);
  const listed = listedHolesOf(board);
  const isListed = (ref: HoleRef): boolean => listed.some((h) => h.side === ref.side && h.njosn === ref.njosn);
  for (const ref of unbuilt) {
    if (!isListed(ref)) throw new BoardBuildError(`Hole ${ref.njosn} of the ${ref.side} half is set not built but the file does not list it.`);
  }
  for (const ref of added) {
    if (isListed(ref)) throw new BoardBuildError(`Hole ${ref.njosn} of the ${ref.side} half is set built but the file lists it already.`);
  }
  return { unbuilt, added };
}

/** The board's njosn (`heldNjosn`, the one beside its file; null: none), read for the holes a save adds and the marks it
 * names: refused by name where there is none. */
function readNjosn(heldNjosn: Json | null): Json {
  if (heldNjosn === null) throw new BoardBuildError(`A hole is added or a mark named but ${NJOSN_FILE} is not beside the board file.`);
  return heldNjosn;
}

/**
 * The file's record of the njosn hole `ref` names, as a hole the user decided: its place in the half's own frame (the
 * njosn holds the half the KiCad file draws; every other half is its mirror, x negated), its size and whether it is
 * plated, used as the import took it to be (a cover mount stays one) and otherwise as a board mount.
 */
function addedHoleRecord(njosn: Json, ref: HoleRef): Json {
  const hole = (Array.isArray(njosn.holes) ? njosn.holes : []).find((h) => isObject(h) && h.id === ref.njosn);
  if (!isObject(hole)) throw new BoardBuildError(`The njosn has no hole ${ref.njosn}.`);
  if (hole.slot !== undefined) throw new BoardBuildError(`Hole ${ref.njosn} is a slot, which the board file cannot hold.`);
  const concluded = isObject(njosn.concluded) && isObject(njosn.concluded.holes) ? njosn.concluded.holes[ref.njosn] : undefined;
  const x = hole.x as number;
  return {
    side: ref.side, x: ref.side === njosn.side ? x : -x || 0, y: hole.y, diameterMm: hole.diameterMm, plated: hole.plated,
    use: isObject(concluded) && concluded.category === 'cover-mount' ? 'cover-mount' : 'board-mount',
    njosn: ref.njosn, decidedBy: 'user', confirmed: true,
  };
}

/**
 * The board with its used holes as the user left them: each hole set not built out of the list, each hole added in it
 * as the user's. Every half the user changed has its whole list confirmed: the list is what the user looked at and
 * agreed, which is what a redraft of the file keeps. A half the user left alone is as it was.
 */
function withHoleMarks(board: Json, marks: HoleMarks, heldNjosn: Json | null): Json {
  if (marks.unbuilt.length === 0 && marks.added.length === 0) return board;
  const njosn = marks.added.length > 0 ? readNjosn(heldNjosn) : {};
  const touched = new Set([...marks.unbuilt, ...marks.added].map((ref) => ref.side));
  const kept = listedHolesOf(board).filter((h) => !marks.unbuilt.some((ref) => ref.side === h.side && ref.njosn === h.njosn));
  const holes = [...kept, ...marks.added.map((ref) => addedHoleRecord(njosn, ref))]
    .map((h) => (touched.has(h.side as string) ? { ...h, confirmed: true } : h));
  return { ...board, geometry: { ...(isObject(board.geometry) ? board.geometry : {}), mountingHoles: holes } };
}

/** A mark's name a save sends: the half, the mark's njosn id, and the name (empty: the file's taken off). */
interface MarkName {
  side: string;
  njosn: string;
  name: string;
}

/** The longest name a mark takes, characters (the app's field holds no more). */
const MARK_NAME_MAX = 48;

/**
 * A save's mark names (absent: none). Each names a half the board has and a footprint or a hole of its njosn, and a
 * name of at most `MARK_NAME_MAX` characters with no space at either end.
 */
function checkMarkNames(list: unknown, board: Json, heldNjosn: Json | null): MarkName[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new BoardBuildError('The mark names must be a list.');
  const topology = isObject(board.topology) ? board.topology : {};
  const bodies = Array.isArray(topology.bodies) ? topology.bodies.filter((b): b is string => typeof b === 'string') : [];
  const njosn: Json = list.length > 0 ? readNjosn(heldNjosn) : {};
  const ids = new Set([...(Array.isArray(njosn.footprints) ? njosn.footprints : []), ...(Array.isArray(njosn.holes) ? njosn.holes : [])]
    .flatMap((item) => (isObject(item) && typeof item.id === 'string' ? [item.id] : [])));
  return list.map((entry) => {
    if (!isObject(entry) || typeof entry.side !== 'string' || typeof entry.njosn !== 'string' || typeof entry.name !== 'string') {
      throw new BoardBuildError('Each mark name needs a side, an njosn id and a name.');
    }
    if (!bodies.includes(entry.side)) throw new BoardBuildError(`The mark ${entry.njosn} names the ${entry.side} half, which the board does not have.`);
    if (!ids.has(entry.njosn)) throw new BoardBuildError(`The njosn has no footprint or hole ${entry.njosn} to name.`);
    if (entry.name !== entry.name.trim() || entry.name.length > MARK_NAME_MAX) {
      throw new BoardBuildError(`The name of mark ${entry.njosn} must be at most ${MARK_NAME_MAX} characters with no space at either end.`);
    }
    return { side: entry.side, njosn: entry.njosn, name: entry.name };
  });
}

/** The board with `key` set to `list` (where the file has it, in its place), or taken out where `list` is empty. */
function withList(board: Json, key: string, list: Json[]): Json {
  if (list.length > 0) return { ...board, [key]: list };
  const rest: Json = { ...board };
  delete rest[key];
  return rest;
}

/** The board with its marks' names as the user left them: each name sent set on its record, an empty one taken off;
 * a record left with no name and no use goes, and a board left with none has no `marks`. */
function withMarkNames(board: Json, names: MarkName[]): Json {
  if (names.length === 0) return board;
  const marks = (Array.isArray(board.marks) ? board.marks.filter(isObject) : []).map((m) => ({ ...m }));
  for (const sent of names) {
    const at = marks.findIndex((m) => m.side === sent.side && m.njosn === sent.njosn);
    const record: Json = at >= 0 ? marks[at] : { side: sent.side, njosn: sent.njosn };
    if (sent.name !== '') record.name = sent.name;
    else delete record.name;
    if (at < 0) marks.push(record);
  }
  return withList(board, 'marks', marks.filter((m) => m.name !== undefined || m.use !== undefined));
}

/** The ids of `njosn`'s footprints, and of its pads and holes (`njosnItemsOf`). */
function njosnIdsOf(njosn: Json): { footprints: Set<string>; members: Set<string>; pads: Set<string> } {
  const footprints = new Set((Array.isArray(njosn.footprints) ? njosn.footprints : [])
    .flatMap((fp) => (isObject(fp) && typeof fp.id === 'string' ? [fp.id] : [])));
  const items = isObject(njosn.pads) && Array.isArray(njosn.holes) ? njosnItemsOf(njosn as unknown as LykillNjosn) : new Map();
  return { footprints, members: new Set(items.keys()), pads: new Set([...items.values()].filter((item) => item.kind === 'pad').map((item) => item.id)) };
}

/** The ids no list holds: what a save's check reads where the list it checks is empty and the njosn need not be read. */
const NO_IDS = { footprints: new Set<string>(), members: new Set<string>(), pads: new Set<string>() };

/** A mark's `use` as a save sends it (absent: none): one of `LYKILL_MARK_USES`. */
function checkUse(use: unknown, what: string): (typeof LYKILL_MARK_USES)[number] | undefined {
  if (use === undefined) return undefined;
  const known: readonly unknown[] = LYKILL_MARK_USES;
  if (!known.includes(use)) throw new BoardBuildError(`The use of ${what} must be one of ${LYKILL_MARK_USES.join(', ')}; got ${JSON.stringify(use)}.`);
  return use as (typeof LYKILL_MARK_USES)[number];
}

/** A mark's name as a save sends it: a string of at most `MARK_NAME_MAX` characters with no space at either end. */
function checkName(name: unknown, what: string): string {
  if (typeof name !== 'string' || name !== name.trim() || name.length > MARK_NAME_MAX) {
    throw new BoardBuildError(`The name of ${what} must be at most ${MARK_NAME_MAX} characters with no space at either end.`);
  }
  return name;
}

/**
 * A save's records of the import's marks (`marks`, the open board's as edited; absent: the file's stand). Each names a
 * half the board has and a footprint or a hole of its njosn, at most once; its name, where it has one, is a mark's
 * name; its `use`, where it has one, one of `LYKILL_MARK_USES`. A record with neither is not kept.
 */
function checkMarks(list: unknown, board: Json, heldNjosn: Json | null): Json[] | null {
  if (list === undefined) return null;
  if (!Array.isArray(list)) throw new BoardBuildError('The marks must be a list.');
  const topology = isObject(board.topology) ? board.topology : {};
  const bodies = Array.isArray(topology.bodies) ? topology.bodies.filter((b): b is string => typeof b === 'string') : [];
  const ids = list.length > 0 ? njosnIdsOf(readNjosn(heldNjosn)) : NO_IDS;
  const seen = new Set<string>();
  return list.flatMap((entry): Json[] => {
    if (!isObject(entry) || typeof entry.side !== 'string' || typeof entry.njosn !== 'string') {
      throw new BoardBuildError('Each mark needs a side and an njosn id.');
    }
    if (Object.keys(entry).some((key) => !['side', 'njosn', 'name', 'use'].includes(key))) {
      throw new BoardBuildError(`The mark ${entry.njosn} holds a field a mark does not have.`);
    }
    if (!bodies.includes(entry.side)) throw new BoardBuildError(`The mark ${entry.njosn} names the ${entry.side} half, which the board does not have.`);
    if (!ids.footprints.has(entry.njosn) && !ids.members.has(entry.njosn)) throw new BoardBuildError(`The njosn has no footprint or hole ${entry.njosn} to mark.`);
    const key = `${entry.side} ${entry.njosn}`;
    if (seen.has(key)) throw new BoardBuildError(`The mark ${entry.njosn} of the ${entry.side} half is listed twice.`);
    seen.add(key);
    const name = entry.name === undefined ? undefined : checkName(entry.name, `mark ${entry.njosn}`);
    const use = checkUse(entry.use, `mark ${entry.njosn}`);
    if (!name && use === undefined) return [];
    return [{ side: entry.side, njosn: entry.njosn, ...(name ? { name } : {}), ...(use ? { use } : {}) }];
  });
}

/**
 * A save's marks the user made (`userMarks`, the open board's as edited; absent: the file's stand). Each has an id no
 * footprint, pad or hole of the njosn has, once; a half the board has; a name of at most `MARK_NAME_MAX` characters, not empty; members, at
 * least one, each a pad or a hole of the njosn, once; `face`, where it is set, front or back; `use`, where it is set,
 * one of `LYKILL_MARK_USES`; and `flip`, where it is set, true.
 */
function checkUserMarks(list: unknown, board: Json, heldNjosn: Json | null): Json[] | null {
  if (list === undefined) return null;
  if (!Array.isArray(list)) throw new BoardBuildError('The marks made must be a list.');
  const topology = isObject(board.topology) ? board.topology : {};
  const bodies = Array.isArray(topology.bodies) ? topology.bodies.filter((b): b is string => typeof b === 'string') : [];
  const ids = list.length > 0 ? njosnIdsOf(readNjosn(heldNjosn)) : NO_IDS;
  const seen = new Set<string>();
  return list.map((entry): Json => {
    if (!isObject(entry) || typeof entry.id !== 'string' || entry.id === '' || !Array.isArray(entry.members)) {
      throw new BoardBuildError('Each mark made needs an id and its members.');
    }
    if (typeof entry.side !== 'string' || !bodies.includes(entry.side)) throw new BoardBuildError(`The mark ${entry.id} names a half the board does not have.`);
    if (Object.keys(entry).some((key) => !['id', 'side', 'name', 'members', 'face', 'use', 'flip'].includes(key))) {
      throw new BoardBuildError(`The mark ${entry.id} holds a field a mark made does not have.`);
    }
    if (ids.footprints.has(entry.id) || ids.members.has(entry.id) || seen.has(entry.id)) {
      throw new BoardBuildError(`The mark ${entry.id} takes an id the njosn or another mark has.`);
    }
    seen.add(entry.id);
    const name = checkName(entry.name, `mark ${entry.id}`);
    if (name === '') throw new BoardBuildError(`The mark ${entry.id} needs a name.`);
    const members = entry.members;
    if (members.length === 0) throw new BoardBuildError(`The mark ${entry.id} is made of nothing.`);
    for (const member of members) {
      if (typeof member !== 'string' || !ids.members.has(member)) throw new BoardBuildError(`The mark ${entry.id} names ${String(member)}, which is no pad or hole of the njosn.`);
    }
    if (new Set(members).size !== members.length) throw new BoardBuildError(`The mark ${entry.id} names a member twice.`);
    if (entry.flip !== undefined && entry.flip !== true) throw new BoardBuildError(`The flip of mark ${entry.id} must be true where it is set.`);
    if (entry.face !== undefined && entry.face !== 'front' && entry.face !== 'back') throw new BoardBuildError(`The face of mark ${entry.id} must be front or back where it is set.`);
    const use = checkUse(entry.use, `mark ${entry.id}`);
    return {
      id: entry.id, side: entry.side, name, members: [...members] as string[], ...(entry.face !== undefined ? { face: entry.face } : {}),
      ...(use ? { use } : {}), ...(entry.flip === true ? { flip: true } : {}),
    };
  });
}

/**
 * A save's pad names (`padNames`, the open board's as edited; absent: the file's stand). Each names a half the board
 * has and a pad of the njosn (a hole is no pad), once per half, with a name of at most `MARK_NAME_MAX` characters, not
 * empty, with no space at either end. The list is the named pads only, so an empty name is refused rather than kept.
 */
function checkPadNames(list: unknown, board: Json, heldNjosn: Json | null): Json[] | null {
  if (list === undefined) return null;
  if (!Array.isArray(list)) throw new BoardBuildError('The pad names must be a list.');
  const topology = isObject(board.topology) ? board.topology : {};
  const bodies = Array.isArray(topology.bodies) ? topology.bodies.filter((b): b is string => typeof b === 'string') : [];
  const ids = list.length > 0 ? njosnIdsOf(readNjosn(heldNjosn)) : NO_IDS;
  const seen = new Set<string>();
  return list.map((entry): Json => {
    if (!isObject(entry) || typeof entry.side !== 'string' || typeof entry.padId !== 'string' || typeof entry.name !== 'string') {
      throw new BoardBuildError('Each pad name needs a side, a pad id and a name.');
    }
    if (Object.keys(entry).some((key) => !['side', 'padId', 'name'].includes(key))) {
      throw new BoardBuildError(`The pad name of ${entry.padId} holds a field a pad name does not have.`);
    }
    if (!bodies.includes(entry.side)) throw new BoardBuildError(`The pad name of ${entry.padId} names the ${entry.side} half, which the board does not have.`);
    if (!ids.pads.has(entry.padId)) throw new BoardBuildError(`The njosn has no pad ${entry.padId} to name.`);
    const key = `${entry.side} ${entry.padId}`;
    if (seen.has(key)) throw new BoardBuildError(`The pad ${entry.padId} of the ${entry.side} half is named twice.`);
    seen.add(key);
    const name = checkName(entry.name, `pad ${entry.padId}`);
    if (name === '') throw new BoardBuildError(`The pad ${entry.padId} needs a name; a pad with none is left out of the list.`);
    return { side: entry.side, padId: entry.padId, name };
  });
}

/** The mount uses a mark takes: what the engines build as a mounting hole, written on the hole list. */
const MOUNT_USES: readonly unknown[] = ['board-mount', 'cover-mount'];

/**
 * The board with each hole of a mark assigned a mount use (`board-mount`, `cover-mount`) listed with that use: an
 * import's mark (`marks`) by its footprint's holes (or the hole it names), a mark made (`userMarks`) by the holes among
 * its members. A mark assigned a mount use none of whose holes the list holds is refused by name: the use says the
 * mark is a mount, and nothing would be built from it.
 */
function withMarkHoleUses(board: Json, heldNjosn: Json | null): Json {
  const marked = [
    ...(Array.isArray(board.marks) ? board.marks.filter(isObject) : []).filter((m) => MOUNT_USES.includes(m.use))
      .map((m) => ({ id: m.njosn as string, side: m.side as string, use: m.use as string, footprint: m.njosn as string, members: null as string[] | null })),
    ...(Array.isArray(board.userMarks) ? board.userMarks.filter(isObject) : []).filter((m) => MOUNT_USES.includes(m.use))
      .map((m) => ({ id: m.id as string, side: m.side as string, use: m.use as string, footprint: null as string | null, members: m.members as string[] })),
  ];
  if (marked.length === 0) return board;
  const njosn = readNjosn(heldNjosn);
  const njosnHoles = (Array.isArray(njosn.holes) ? njosn.holes : []).filter(isObject);
  const holes = listedHolesOf(board).map((h) => ({ ...h }));
  for (const mark of marked) {
    const ids = new Set(njosnHoles.flatMap((h) => {
      const id = h.id as string;
      const own = mark.members ? mark.members.includes(id) : h.footprint === mark.footprint || id === mark.footprint;
      return own ? [id] : [];
    }));
    const listed = holes.filter((h) => h.side === mark.side && typeof h.njosn === 'string' && ids.has(h.njosn));
    if (listed.length === 0) {
      throw new BoardBuildError(`The mark ${mark.id} of the ${mark.side} half is assigned ${mark.use}, but none of its holes is built: nothing would be built from it.`);
    }
    for (const hole of listed) hole.use = mark.use;
  }
  return { ...board, geometry: { ...(isObject(board.geometry) ? board.geometry : {}), mountingHoles: holes } };
}

/**
 * The PCB board's own file with the marks of a save laid on `board` (the file as the rest of the save has it: keys,
 * assignment, parts, keymap, textures and the layout blocks already in): the `holes` set not built or built, the
 * `marks`, `userMarks` and `padNames` of the board as edited and the `markNames` over them. The request is checked
 * against `board` and `njosn` (the board's njosn, the one beside its file; null: none); a mark the njosn does not have is
 * refused by name and nothing is built.
 */
export function withPcbMarks(board: Json, body: Json, njosn: Json | null): Json {
  const marks = checkHoleMarks(body.holes, board);
  const names = checkMarkNames(body.markNames, board, njosn);
  const records = checkMarks(body.marks, board, njosn);
  const made = checkUserMarks(body.userMarks, board, njosn);
  const padded = checkPadNames(body.padNames, board, njosn);
  const holed = withHoleMarks(board, marks, njosn);
  const recorded = records ? withList(holed, 'marks', records) : holed;
  const marked = withMarkNames(made ? withList(recorded, 'userMarks', made) : recorded, names);
  return withMarkHoleUses(padded ? withList(marked, 'padNames', padded) : marked, njosn);
}
