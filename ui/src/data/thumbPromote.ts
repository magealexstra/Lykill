/**
 * thumbPromote -- THE PROMOTE'S PURE CORE: one hand's welled thumb cluster as the welled pose places it, and the fold of
 * the cluster's orientation, held as a hand's moves, into the board's thumb shape, so the cluster lands where it was.
 * The one-time conversion (`scripts/handSets/handSets.promote.ts`) and the app's Save As (`boardSave.promote.ts`) both
 * run it.
 *
 * THE PLACEMENT (`placeCluster`), as the welled pose places a hand's cluster: each shape key (in the primary's frame,
 * its per-key move laid on) put on the anchor (the primary's pose with no move of its own, on the thumb home, the tilt
 * and the push in it), the rows stepped in the half's z, then the whole turn about the anchor's point, then the
 * cluster move's offsets. THE WHOLE TURN is the cluster move's turn laid after the shape's lean (`Rmove * Rlean`): the
 * lean is the board's, the move a hand's on top of it.
 *
 * THE HALF TURN: a key whose seat is turned past a quarter turn is placed by the pose as the key a whole number of half
 * turns less, and drawn with those half turns laid on last about its own normal (`DumpKey.halfTurnDeg`). The model is the
 * shape's placement, so every read of a posed key against it takes that turn off first (`shapedPose`); the shape keys
 * the promote writes are the shape's, and the pose lays the same turn on them again.
 *
 * THE ANCHOR is read back from a posed primary (`readHand`): its pose, its own per-key move and the cluster move known.
 * The drop and the push in it are solved on the cluster with no lean and no move, so a turn carried from the move into
 * the lean leaves them, and the anchor, as they were.
 *
 * THE PROMOTE (`promoteHand`), per hand:
 * - THE PRIMARY'S OWN MOVE folds into the cluster's turn and offsets: every key is re-based on the moved primary, so
 *   the primary stands at the identity pose.
 * - THE WHOLE TURN (the move's, the shape's lean, the primary's own turn folded in) becomes the shape's lean;
 *   `primaryRotationDeg` stays the seeded heading.
 * - EACH PER-KEY THUMB MOVE folds into its key's pose in the shape.
 * - THE OFFSETS stay as the hand's cluster delta (the primary's own offset folded in), its turns zero.
 * - Where the rows' step, laid in the half's z before the turn, lands a key off once the turn changes, the key is
 *   solved in the shape so it lands where it was.
 *
 * THE REFERENCE (`takeReferenceHand`, the conversion's kappleikr): a hand put on another board's shape outright, the
 * turn held at that shape's lean alone: the cluster offsets that put the primary where it was, and a per-key move on
 * each key the shape does not put where it was.
 *
 * Every other hand of the board takes the promoted shape as it is, placed by its own pose: the promote writes no move
 * for it.
 *
 * Every result is read against the posed cluster it came from (`hold`): a key off by more than 0.1 mm or 0.1 degree
 * throws, naming the board, the hand and the key. The moves the promote writes carry no stamp: their defaults change
 * with the shape, and a move read with no stamp stands over its default (the next Save stamps it).
 *
 * Pure (three.js math alone). Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { THUMB_SHAPE_LEAN_RANGE_DEG, THUMB_SHAPE_LEAN_Z_RANGE_DEG } from '../types/thumbCluster.shape';

export type Json = Record<string, unknown>;

export const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

const DEG = 180 / Math.PI;

/** The printer's reading: a place to 0.1 mm, a turn to 0.1 degree. */
export const READ_MM = 0.1;

export const READ_DEG = 0.1;

/** The row step where the board's case sets none (`THUMB_ROW_STEP_MM_DEFAULT`). */
export const DEFAULT_ROW_STEP_MM = 7;

/** A thumb move (a per-key move or a cluster move): mm and radians, in the half's flat frame. */
export interface Move { offsetX: number; offsetY: number; offsetZ: number; rotX: number; rotY: number; rotZ: number; stamp?: unknown }

/** A thumb shape's key, as the file holds it (`ThumbClusterShapeKey`). */
interface ShapeKey { keyId: string; position: [number, number, number]; rotationDeg: number; tiltXDeg: number; tiltYDeg: number }

/** One hand's thumb shape, as the file holds it (`ThumbClusterShape`, its seeded heading on it). */
export interface Shape { primaryKeyId: string; primaryRotationDeg: number; keys: ShapeKey[]; leanXDeg?: number; leanYDeg?: number; leanZDeg?: number }

/** One hand set's thumb moves (`LykillThumbMoves`). */
export interface Thumb { switches: Record<string, Move>; clusterBySide: Record<string, Move>; clusterTiltDeg?: number }

/**
 * One posed key: its place (mm) and its turn (the node's XYZ Euler, degrees), untented, at no board height.
 * `halfTurnDeg` is the turn the pose lays on the key last, about its own normal: the whole half turns of its seat's
 * turn, which the pose does not read (`flipTurnRad`). The shape places the key without it (`shapedPose`). Absent: none.
 */
export interface DumpKey { side: string; position: [number, number, number]; rotationDeg: [number, number, number]; halfTurnDeg?: number }

/** The posed keys of a board under one hand, by key id. */
export interface Dump { board: string; keys: Record<string, DumpKey> }

const round = (v: number, places = 6): number => { const r = Math.round(v * 10 ** places) / 10 ** places; return r === 0 ? 0 : r; };

const isZero = (m: Move | undefined): boolean => !m || [m.offsetX, m.offsetY, m.offsetZ, m.rotX, m.rotY, m.rotZ].every((v) => v === 0);

export const turnXYZ = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'XYZ'));

const pose = (turn: THREE.Matrix4, at: THREE.Vector3): THREE.Matrix4 => turn.clone().setPosition(at);

export const rotOf = (m: THREE.Matrix4): THREE.Matrix4 => new THREE.Matrix4().extractRotation(m);

export const posOf = (m: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(m);

/** A shape's lean as a turn (`Rx * Ry * Rz`, each 0 where absent). */
const leanTurnOf = (shape: Shape): THREE.Matrix4 => turnXYZ((shape.leanXDeg ?? 0) / DEG, (shape.leanYDeg ?? 0) / DEG, (shape.leanZDeg ?? 0) / DEG);

/** A move's turn. */
const moveTurnOf = (m: Move): THREE.Matrix4 => turnXYZ(m.rotX, m.rotY, m.rotZ);

/** The whole turn a hand's cluster takes about its anchor: the cluster move's laid after the shape's lean. */
const wholeTurnOf = (move: Move, shape: Shape): THREE.Matrix4 => moveTurnOf(move).multiply(leanTurnOf(shape));

/** No move. */
const NO_MOVE: Move = { offsetX: 0, offsetY: 0, offsetZ: 0, rotX: 0, rotY: 0, rotZ: 0 };

/** A shape key's pose in the primary's frame: `T(position) * Rz(rotationDeg) * Ry(tiltYDeg) * Rx(tiltXDeg)`. */
const keyPose = (k: ShapeKey): THREE.Matrix4 => pose(
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k.tiltXDeg / DEG, k.tiltYDeg / DEG, k.rotationDeg / DEG, 'ZYX')),
  new THREE.Vector3(...k.position));

/** A pose in the primary's frame as a shape key. */
function shapeKeyOf(keyId: string, m: THREE.Matrix4): ShapeKey {
  const e = new THREE.Euler().setFromRotationMatrix(rotOf(m), 'ZYX');
  const p = posOf(m);
  return { keyId, position: [round(p.x), round(p.y), round(p.z)], rotationDeg: round(e.z * DEG), tiltXDeg: round(e.x * DEG), tiltYDeg: round(e.y * DEG) };
}

/**
 * A shape key's pose with its per-key move laid on, in the primary's frame: the move is laid in the half's flat frame
 * about the key's own centre, turned into the primary's frame by the shape's heading (`headingDeg`).
 */
export function movedKeyPose(k: ShapeKey, move: Move | undefined, headingDeg: number): THREE.Matrix4 {
  const base = keyPose(k);
  if (isZero(move)) return base;
  const m = move as Move;
  const toPrimary = new THREE.Matrix4().makeRotationZ(-headingDeg / DEG);
  const fromPrimary = new THREE.Matrix4().makeRotationZ(headingDeg / DEG);
  const offset = new THREE.Vector3(m.offsetX, m.offsetY, m.offsetZ).applyMatrix4(toPrimary);
  const turn = toPrimary.clone().multiply(turnXYZ(m.rotX, m.rotY, m.rotZ)).multiply(fromPrimary);
  return pose(turn.multiply(rotOf(base)), posOf(base).add(offset));
}

/** The per-key move (half's flat frame, about the key's centre) that takes shape key `from` to the pose `to`. */
function moveBetween(from: ShapeKey, to: THREE.Matrix4, headingDeg: number): Move {
  const toFlat = new THREE.Matrix4().makeRotationZ(headingDeg / DEG);
  const fromFlat = new THREE.Matrix4().makeRotationZ(-headingDeg / DEG);
  const offset = posOf(to).sub(new THREE.Vector3(...from.position)).applyMatrix4(toFlat);
  const turn = toFlat.clone().multiply(rotOf(to)).multiply(rotOf(keyPose(from)).invert()).multiply(fromFlat);
  const e = new THREE.Euler().setFromRotationMatrix(turn, 'XYZ');
  return { offsetX: round(offset.x), offsetY: round(offset.y), offsetZ: round(offset.z), rotX: round(e.x, 9), rotY: round(e.y, 9), rotZ: round(e.z, 9) };
}

/** True when a per-key move does nothing past the figures it is rounded to (1e-5 mm, 1e-8 rad). */
const movesNothing = (m: Move): boolean => isZero({
  ...m, offsetX: round(m.offsetX, 5), offsetY: round(m.offsetY, 5), offsetZ: round(m.offsetZ, 5), rotX: round(m.rotX, 8), rotY: round(m.rotY, 8), rotZ: round(m.rotZ, 8),
});

/** The anchor: the primary's pose with no move of its own, on the thumb home, the tilt in it (the half's frame). */
interface Anchor { turn: THREE.Matrix4; at: THREE.Vector3 }

/** What places one hand's cluster (`placeCluster`): the shape's keys (in the primary's frame, moves laid on), the
 * rows and their step, the whole turn about the primary and the offsets. */
interface Placing {
  keys: Map<string, THREE.Matrix4>;
  /** The keys with no per-key move: what the rows are ordered by. */
  baseKeys: Map<string, THREE.Matrix4>;
  primaryKeyId: string;
  rows: string[][];
  stepMm: number;
  turn: THREE.Matrix4;
  offset: THREE.Vector3;
}

/** The rise of each key: its row's place in the rows ordered by the unmoved keys' y, from the primary's row, times the step. */
function risesOf(anchor: Anchor, p: Placing): Map<string, number> {
  const rise = new Map<string, number>();
  const rows = p.rows.map((r) => r.filter((id) => p.baseKeys.has(id))).filter((r) => r.length > 0);
  if (p.stepMm === 0 || rows.length < 2) return rise;
  const frame = pose(anchor.turn, anchor.at);
  const yOf = (id: string): number => posOf(frame.clone().multiply(p.baseKeys.get(id)!)).y;
  const meanY = (r: string[]): number => r.reduce((s, id) => s + yOf(id), 0) / r.length;
  const ordered = [...rows].sort((a, b) => meanY(a) - meanY(b));
  const primaryIndex = ordered.findIndex((r) => r.includes(p.primaryKeyId));
  ordered.forEach((r, i) => r.forEach((id) => rise.set(id, (i - primaryIndex) * p.stepMm)));
  return rise;
}

/** The turn about the anchor's point and the offsets after it, as one transform. */
const aboutAnchor = (anchor: Anchor, turn: THREE.Matrix4, offset: THREE.Vector3): THREE.Matrix4 =>
  new THREE.Matrix4().makeTranslation(anchor.at.x + offset.x, anchor.at.y + offset.y, anchor.at.z + offset.z)
    .multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-anchor.at.x, -anchor.at.y, -anchor.at.z));

/**
 * THE PLACEMENT, as the welled pose places a hand's cluster: each key at `anchor * key`, its row's rise added in the
 * half's z, then the whole turn about the primary's posed centre (the anchor's point: the primary's row does not rise),
 * then the offsets.
 */
function placeCluster(anchor: Anchor, p: Placing): Map<string, THREE.Matrix4> {
  const frame = pose(anchor.turn, anchor.at);
  const rise = risesOf(anchor, p);
  const about = aboutAnchor(anchor, p.turn, p.offset);
  const out = new Map<string, THREE.Matrix4>();
  for (const [id, key] of p.keys) {
    const placed = frame.clone().multiply(key);
    placed.elements[14] += rise.get(id) ?? 0;
    out.set(id, about.clone().multiply(placed));
  }
  return out;
}

/** A dumped key's pose as drawn (its place, and its turn as the node's XYZ Euler). */
export const dumpPose = (k: DumpKey): THREE.Matrix4 => pose(turnXYZ(k.rotationDeg[0] / DEG, k.rotationDeg[1] / DEG, k.rotationDeg[2] / DEG), new THREE.Vector3(...k.position));

/** A dumped key's pose as the shape places it: the drawn pose with its half turn about its own normal taken off. Every
 * read of a dump against the model goes through it; the drawn keys are read against each other by `dumpPose`. */
const shapedPose = (k: DumpKey): THREE.Matrix4 => dumpPose(k).multiply(new THREE.Matrix4().makeRotationZ(-(k.halfTurnDeg ?? 0) / DEG));

/** How far two poses stand apart: the largest of the place's three figures and the turn between them, each figure
 * read to 0.1 first. */
function apartOf(a: THREE.Matrix4, b: THREE.Matrix4): { mm: number; deg: number } {
  const read = (v: number, step: number): number => Math.round(v / step) * step;
  const pa = posOf(a);
  const pb = posOf(b);
  const mm = Math.max(...[[pa.x, pb.x], [pa.y, pb.y], [pa.z, pb.z]].map(([u, v]) => Math.abs(read(u, READ_MM) - read(v, READ_MM))));
  const deg = new THREE.Quaternion().setFromRotationMatrix(rotOf(a)).angleTo(new THREE.Quaternion().setFromRotationMatrix(rotOf(b))) * DEG;
  return { mm, deg };
}

/** The largest place and turn difference, and the keys they are on. */
export interface Worst { mm: number; deg: number; mmKey: string; degKey: string }

/** The largest place and turn difference of the placed keys against the dump, each read to 0.1 first, and the key. */
function worstAgainst(placed: Map<string, THREE.Matrix4>, dump: Dump): Worst {
  let worst: Worst = { mm: 0, deg: 0, mmKey: '', degKey: '' };
  for (const [id, m] of placed) {
    const d = dump.keys[id];
    if (!d) throw new Error(`the dump has no key ${id}`);
    const { mm, deg } = apartOf(m, shapedPose(d));
    if (mm > worst.mm) worst = { ...worst, mm, mmKey: id };
    if (deg > worst.deg) worst = { ...worst, deg, degKey: id };
  }
  return worst;
}

/**
 * The largest difference between the keys `ids` of two dumps (each figure read to 0.1 first): the check of a pose
 * against the pose it must keep. A key either dump lacks is named in `missing`.
 */
export function dumpsApart(before: Dump, after: Dump, ids: readonly string[]): Worst & { missing: string[] } {
  let worst: Worst = { mm: 0, deg: 0, mmKey: '', degKey: '' };
  const missing: string[] = [];
  for (const id of ids) {
    const a = before.keys[id];
    const b = after.keys[id];
    if (!a || !b) { missing.push(id); continue; }
    const { mm, deg } = apartOf(dumpPose(a), dumpPose(b));
    if (mm > worst.mm) worst = { ...worst, mm, mmKey: id };
    if (deg > worst.deg) worst = { ...worst, deg, degKey: id };
  }
  return { ...worst, missing };
}

/** True when a reading is within the printer's: 0.1 mm and 0.1 degree. */
export const withinReading = (w: { mm: number; deg: number }): boolean => w.mm <= READ_MM + 1e-9 && w.deg <= READ_DEG + 1e-9;

/** One hand of one board as the promote reads it. */
export interface HandRead {
  side: string;
  shape: Shape;
  move: Move;
  anchor: Anchor;
  rows: string[][];
  stepMm: number;
  /** The keys with their moves laid on, the primary's own included (the hand as it is). */
  moved: Map<string, THREE.Matrix4>;
}

/**
 * One hand read off its posed cluster: `shape` (as the pose read it, its lean in it), `thumb` (the hand's thumb moves
 * as the pose laid them), the rows of the hand's thumb keys and their step, and `dump` (the posed keys). The anchor is
 * read back from the posed primary: it stands at `T(at + offset) * Rmove * Rlean * anchor * primaryMove`. Throws,
 * naming the hand, where the dump has no primary.
 */
export function readHand(label: string, side: string, shape: Shape, thumb: Pick<Thumb, 'switches' | 'clusterBySide'>, rows: string[][], stepMm: number, dump: Dump): HandRead {
  const move = thumb.clusterBySide[side] ?? NO_MOVE;
  const moved = new Map(shape.keys.map((k) => [k.keyId, movedKeyPose(k, thumb.switches[k.keyId], shape.primaryRotationDeg)]));
  const primary = dump.keys[shape.primaryKeyId];
  if (!primary) throw new Error(`${label}: the ${side} hand's primary ${shape.primaryKeyId} is not posed`);
  const rc = wholeTurnOf(move, shape);
  const pm = moved.get(shape.primaryKeyId)!;
  const turn = rc.clone().invert().multiply(rotOf(shapedPose(primary))).multiply(rotOf(pm).invert());
  const at = posOf(shapedPose(primary)).sub(new THREE.Vector3(move.offsetX, move.offsetY, move.offsetZ))
    .sub(posOf(pm).applyMatrix4(rc.clone().multiply(turn)));
  return { side, shape, move, anchor: { turn, at }, rows, stepMm, moved };
}

/** The proof's reading of one hand: the hand as it is against the dump, the promoted numbers against it, the step's share. */
export interface HandProof {
  side: string;
  asIs: { mm: number; deg: number };
  promoted: Worst;
  /** How far the rows' step moved a key's shape pose past the bare re-base, mm. */
  stepShareMm: number;
  lean: [number, number, number];
}

/** One hand promoted or put on the reference: the shape, the cluster move, the per-key moves left, and its proof. */
export interface HandPromoted { shape: Shape; move: Move; switches: Record<string, Move>; proof: HandProof }

/** The anchor-frame poses the keys `ids` must take so the placement lands each where the dump has it. */
function solvedKeys(hand: HandRead, dump: Dump, ids: readonly string[], turn: THREE.Matrix4, offset: THREE.Vector3, order: Placing): Map<string, THREE.Matrix4> {
  const rise = risesOf(hand.anchor, order);
  const frame = pose(hand.anchor.turn, hand.anchor.at);
  const about = aboutAnchor(hand.anchor, turn, offset);
  return new Map(ids.map((id) => {
    const placed = about.clone().invert().multiply(shapedPose(dump.keys[id]));
    placed.elements[14] -= rise.get(id) ?? 0;
    return [id, frame.clone().invert().multiply(placed)];
  }));
}

/** The lean triple of a turn, degrees, each in its range, or throws naming the board. */
function leanOf(boardId: string, side: string, turn: THREE.Matrix4): [number, number, number] {
  const e = new THREE.Euler().setFromRotationMatrix(turn, 'XYZ');
  const lean: [number, number, number] = [round(e.x * DEG), round(e.y * DEG), round(e.z * DEG)];
  const ranges = [THUMB_SHAPE_LEAN_RANGE_DEG, THUMB_SHAPE_LEAN_RANGE_DEG, THUMB_SHAPE_LEAN_Z_RANGE_DEG];
  lean.forEach((v, i) => {
    if (v < ranges[i].min || v > ranges[i].max) throw new Error(`${boardId}: the ${side} lean's ${'xyz'[i]} turn ${v} is out of its range`);
  });
  return lean;
}

/** A pass of the 0.1 reading, or throws naming the board, the hand and the figure. */
function hold(boardId: string, side: string, what: string, w: { mm: number; deg: number; mmKey?: string; degKey?: string }): void {
  if (!withinReading(w)) {
    throw new Error(`${boardId}: the ${side} cluster ${what} lands off by ${w.mm.toFixed(2)} mm (${w.mmKey ?? ''}) and ${w.deg.toFixed(2)} degrees (${w.degKey ?? ''})`);
  }
}

/** The hand as it is, placed by the model, read against its dump: the model must be the engine's before anything is
 * folded. Throws naming the hand where it is not. */
function asIsOf(boardId: string, hand: HandRead, dump: Dump): { placing: Placing; worst: Worst } {
  const { shape, move, anchor } = hand;
  const placing: Placing = {
    keys: hand.moved, baseKeys: new Map(shape.keys.map((k) => [k.keyId, keyPose(k)])), primaryKeyId: shape.primaryKeyId,
    rows: hand.rows, stepMm: hand.stepMm, turn: wholeTurnOf(move, shape), offset: new THREE.Vector3(move.offsetX, move.offsetY, move.offsetZ),
  };
  const worst = worstAgainst(placeCluster(anchor, placing), dump);
  hold(boardId, hand.side, 'as the hand holds it, placed by the model,', worst);
  return { placing, worst };
}

/** One hand promoted on its own numbers (see the file's head). */
export function promoteHand(boardId: string, hand: HandRead, dump: Dump): HandPromoted {
  const { shape, move, anchor } = hand;
  const asIs = asIsOf(boardId, hand, dump);
  // The primary's own move folds into the turn and the offsets; the keys re-based on the moved primary.
  const pm = hand.moved.get(shape.primaryKeyId)!;
  const rc = wholeTurnOf(move, shape);
  const turn = rc.clone().multiply(anchor.turn).multiply(rotOf(pm)).multiply(anchor.turn.clone().invert());
  const lean = leanOf(boardId, hand.side, turn);
  const leanTurn = turnXYZ(lean[0] / DEG, lean[1] / DEG, lean[2] / DEG);
  const offset = new THREE.Vector3(move.offsetX, move.offsetY, move.offsetZ).add(posOf(pm).applyMatrix4(rc.clone().multiply(anchor.turn)));
  const rebased = new Map([...hand.moved].map(([id, m]) => [id, pm.clone().invert().multiply(m)]));
  const order: Placing = { ...asIs.placing, keys: rebased, baseKeys: rebased, turn: leanTurn, offset };
  // The rows' step stands in the half's z before the turn: a key the turn now carries differently is solved in the
  // shape so it lands where it was.
  const solved = solvedKeys(hand, dump, shape.keys.map((k) => k.keyId), leanTurn, offset, order);
  const stepShareMm = Math.max(0, ...[...solved].map(([id, m]) => posOf(m).distanceTo(posOf(rebased.get(id)!))));
  const keys = shape.keys.map((k) => shapeKeyOf(k.keyId, solved.get(k.keyId)!));
  const nextShape: Shape = { ...shape, keys, leanXDeg: lean[0], leanYDeg: lean[1], leanZDeg: lean[2] };
  const nextMove: Move = { offsetX: round(offset.x), offsetY: round(offset.y), offsetZ: round(offset.z), rotX: 0, rotY: 0, rotZ: 0 };
  const worst = worstAgainst(placeShape(hand, nextShape, nextMove, {}), dump);
  hold(boardId, hand.side, 'promoted', worst);
  return { shape: nextShape, move: nextMove, switches: {}, proof: { side: hand.side, asIs: asIs.worst, promoted: worst, stepShareMm, lean } };
}

/** The placement of a hand on `shape` (its lean in it), with `move` as its cluster move and its per-key moves, on its anchor. */
function placeShape(hand: HandRead, shape: Shape, move: Move, switches: Record<string, Move>): Map<string, THREE.Matrix4> {
  const keys = new Map(shape.keys.map((k) => [k.keyId, movedKeyPose(k, switches[k.keyId], shape.primaryRotationDeg)]));
  return placeCluster(hand.anchor, {
    keys, baseKeys: new Map(shape.keys.map((k) => [k.keyId, keyPose(k)])), primaryKeyId: shape.primaryKeyId, rows: hand.rows, stepMm: hand.stepMm,
    turn: wholeTurnOf(move, shape), offset: new THREE.Vector3(move.offsetX, move.offsetY, move.offsetZ),
  });
}

/**
 * One hand that takes the reference's shape and lean outright: the cluster delta puts the primary where the board had
 * it; each other key the shape does not put where the board had it, past 1e-6, takes a per-key move that does. The
 * primary's turn must already hold (it takes no move of its own): the turn is the reference's lean alone.
 */
export function takeReferenceHand(boardId: string, hand: HandRead, dump: Dump, reference: Shape): HandPromoted {
  const { shape, anchor } = hand;
  const next: Shape = { ...reference };
  const ids = shape.keys.map((k) => k.keyId);
  if (next.primaryKeyId !== shape.primaryKeyId || next.keys.length !== ids.length || !next.keys.every((k) => ids.includes(k.keyId))) {
    throw new Error(`${boardId}: the ${hand.side} shape is not the same keys (${next.primaryKeyId}, ${next.keys.length} keys)`);
  }
  const asIs = asIsOf(boardId, hand, dump);
  const whole = leanTurnOf(next);
  const primaryKey = keyPose(next.keys.find((k) => k.keyId === next.primaryKeyId)!);
  const target = shapedPose(dump.keys[shape.primaryKeyId]);
  const offset = posOf(target).sub(anchor.at).sub(posOf(primaryKey).applyMatrix4(whole.clone().multiply(anchor.turn)));
  const nextMove: Move = { offsetX: round(offset.x), offsetY: round(offset.y), offsetZ: round(offset.z), rotX: 0, rotY: 0, rotZ: 0 };
  const nextKeys = new Map(next.keys.map((k) => [k.keyId, keyPose(k)]));
  const order: Placing = { ...asIs.placing, keys: nextKeys, baseKeys: nextKeys, turn: whole, offset };
  const solved = solvedKeys(hand, dump, ids, whole, offset, order);
  const switches: Record<string, Move> = {};
  for (const k of next.keys) {
    if (k.keyId === next.primaryKeyId) continue;
    const m = moveBetween(k, solved.get(k.keyId)!, next.primaryRotationDeg);
    if (!movesNothing(m)) switches[k.keyId] = m;
  }
  const worst = worstAgainst(placeShape(hand, next, nextMove, switches), dump);
  hold(boardId, hand.side, 'on the reference\'s shape', worst);
  return {
    shape: next, move: nextMove, switches,
    proof: { side: hand.side, asIs: asIs.worst, promoted: worst, stepShareMm: 0, lean: [next.leanXDeg ?? 0, next.leanYDeg ?? 0, next.leanZDeg ?? 0] },
  };
}
